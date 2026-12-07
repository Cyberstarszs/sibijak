import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { stripDangerousKeys, uuidSchema } from "@/lib/validation";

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
  jenis: z.enum(["RUTIN", "INSIDENTAL"]).optional(),
  periode: z.string().trim().min(1).optional(),
  ringkasan: z.record(z.unknown()).optional(),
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
        if (body.file_id) {
          const fCheck = await client.query<{ id: string }>(
            "SELECT id FROM file WHERE id = $1 AND deleted_at IS NULL",
            [body.file_id]
          );
          if (fCheck.rowCount === 0) throw new NotFoundError("Berkas laporan tidak ditemukan");
        }

        const ringkasanObj = body.ringkasan ?? body.ringkasan_json;
        await client.query(
          `UPDATE laporan_pengawasan
           SET judul = COALESCE($1, judul),
               jenis = COALESCE($2, jenis),
               periode = COALESCE($3, periode),
               ringkasan = CASE
                 WHEN $4::jsonb IS NULL THEN ringkasan
                 ELSE COALESCE(ringkasan, '{}'::jsonb) || $4::jsonb
               END,
               file_id = CASE WHEN $5::boolean THEN $6::uuid ELSE file_id END,
               status = CASE WHEN status = 'DITOLAK' THEN 'DRAFT' ELSE status END,
               alasan_tolak = CASE WHEN status = 'DITOLAK' THEN NULL ELSE alasan_tolak END,
               updated_at = NOW(),
               updated_by = $7,
               version = version + 1
           WHERE id = $8`,
          [
            body.judul ?? null,
            body.jenis ?? null,
            body.periode ?? null,
            ringkasanObj ? JSON.stringify(stripDangerousKeys(ringkasanObj)) : null,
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
          "SELECT status FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Laporan pengawasan tidak ditemukan");
        if (cur.rows[0].status === "TERVERIFIKASI") {
          throw new ConflictError("INV-13: Laporan pengawasan TERVERIFIKASI tidak dapat dihapus");
        }
        await client.query(
          "UPDATE laporan_pengawasan SET deleted_at = NOW(), updated_by = $1 WHERE id = $2 AND deleted_at IS NULL AND status <> 'TERVERIFIKASI'",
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
