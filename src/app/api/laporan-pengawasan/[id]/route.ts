import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdmin(req);
    const item = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const res = await client.query(
          "SELECT * FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (res.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        return res.rows[0];
      }
    );
    return ok(item);
  }
);

const patchSchema = z.object({
  judul: z.string().trim().min(5).optional(),
  jenis: z.enum(["RUTIN", "INSIDENTAL", "TAHUNAN"]).optional(),
  periode_awal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  periode_akhir: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ringkasan_json: z.record(z.unknown()).optional(),
  file_id: uuidSchema.optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status: string }>(
          "SELECT status FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        if (cur.rows[0].status === "TERVERIFIKASI") {
          throw new ConflictError("Laporan TERVERIFIKASI tidak dapat diubah langsung");
        }

        await client.query(
          `UPDATE laporan_pengawasan
           SET judul = COALESCE($1, judul),
               jenis = COALESCE($2, jenis),
               periode_awal = COALESCE($3::date, periode_awal),
               periode_akhir = COALESCE($4::date, periode_akhir),
               ringkasan_json = COALESCE($5::jsonb, ringkasan_json),
               file_id = CASE WHEN $6::boolean THEN $7::uuid ELSE file_id END,
               status = CASE WHEN status = 'DITOLAK' THEN 'DRAFT' ELSE status END,
               alasan_tolak = CASE WHEN status = 'DITOLAK' THEN NULL ELSE alasan_tolak END,
               updated_at = NOW(),
               updated_by = $8,
               version = version + 1
           WHERE id = $9`,
          [
            body.judul ?? null,
            body.jenis ?? null,
            body.periode_awal ?? null,
            body.periode_akhir ?? null,
            body.ringkasan_json ? JSON.stringify(body.ringkasan_json) : null,
            body.file_id !== undefined,
            body.file_id ?? null,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_LAPORAN_PENGAWASAN",
          entitas: "laporan_pengawasan",
          entitasId: params.id,
          nilaiBaru: body,
          ip,
        });
        return { id: params.id };
      }
    );
    return ok(res);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ status: string }>(
          "SELECT status FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        await client.query(
          "UPDATE laporan_pengawasan SET deleted_at = NOW(), updated_by = $1 WHERE id = $2",
          [session.userId, params.id]
        );
        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "SOFT_DELETE_LAPORAN_PENGAWASAN",
          entitas: "laporan_pengawasan",
          entitasId: params.id,
          nilaiLama: { status: cur.rows[0].status },
          ip,
        });
        return { deleted: true };
      }
    );
    return ok(res);
  }
);
