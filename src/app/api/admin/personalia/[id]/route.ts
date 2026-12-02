import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";

const patchSchema = z.object({
  nama: z.string().trim().min(2).optional(),
  jabatan: z.string().trim().min(2).optional(),
  peran: z.string().trim().min(2).optional(),
  aktif: z.boolean().optional(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const updated = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query(
          "SELECT id, nama, jabatan, peran, aktif FROM petugas WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (cur.rowCount === 0) throw new NotFoundError("Petugas tidak ditemukan");

        await client.query(
          `UPDATE petugas
           SET nama = COALESCE($1, nama),
               jabatan = COALESCE($2, jabatan),
               peran = COALESCE($3, peran),
               aktif = COALESCE($4, aktif),
               updated_at = NOW(),
               updated_by = $5,
               version = version + 1
           WHERE id = $6`,
          [
            body.nama ?? null,
            body.jabatan ?? null,
            body.peran ?? null,
            body.aktif ?? null,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PETUGAS",
          entitas: "petugas",
          entitasId: params.id,
          nilaiLama: cur.rows[0],
          nilaiBaru: body,
          ip,
        });
        return { id: params.id };
      }
    );
    return ok(updated);
  }
);
