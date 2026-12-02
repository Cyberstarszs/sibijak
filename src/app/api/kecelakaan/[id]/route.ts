import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { assertNotFutureDateWib, uuidSchema } from "@/lib/validation";

const patchSchema = z.object({
  paket_id: uuidSchema.optional(),
  pemohon_id: uuidSchema.optional().nullable(),
  lokasi: z.string().trim().min(2).optional(),
  waktu: z.string().min(10).optional(),
  deskripsi: z.string().trim().min(5).optional(),
  korban_meninggal: z.coerce.number().int().min(0).optional(),
  korban_luka: z.coerce.number().int().min(0).optional(),
  kerugian_rupiah: z.coerce.number().min(0).optional(),
  masalah: z.string().optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    if (body.waktu) {
      assertNotFutureDateWib(body.waktu, "Waktu kecelakaan");
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const updated = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ id: string }>(
          `SELECT id FROM kecelakaan WHERE id = $1 AND deleted_at IS NULL`,
          [params.id]
        );
        if (cur.rowCount === 0) {
          throw new NotFoundError("Data kecelakaan tidak ditemukan");
        }

        await client.query(
          `UPDATE kecelakaan
           SET paket_id = COALESCE($1::uuid, paket_id),
               lokasi = COALESCE($2, lokasi),
               waktu = COALESCE($3::timestamptz, waktu),
               deskripsi = COALESCE($4, deskripsi),
               korban_meninggal = COALESCE($5, korban_meninggal),
               korban_luka = COALESCE($6, korban_luka),
               kerugian_rupiah = COALESCE($7, kerugian_rupiah),
               masalah = CASE WHEN $8::boolean THEN $9 ELSE masalah END,
               updated_at = NOW(),
               updated_by = $10,
               version = version + 1
           WHERE id = $11`,
          [
            body.paket_id ?? null,
            body.lokasi ?? null,
            body.waktu ?? null,
            body.deskripsi ?? null,
            body.korban_meninggal ?? null,
            body.korban_luka ?? null,
            body.kerugian_rupiah ?? null,
            body.masalah !== undefined,
            body.masalah ?? null,
            session.userId,
            params.id,
          ]
        );

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_KECELAKAAN",
          entitas: "kecelakaan",
          entitasId: params.id,
          nilaiBaru: body,
          ip,
        });

        return { id: params.id };
      }
    );

    return ok(updated);
  }
);

export const DELETE = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const petugasId = getPetugasIdFromReq(req);

    const deleted = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const res = await client.query<{ id: string }>(
          `UPDATE kecelakaan
           SET deleted_at = NOW(), updated_at = NOW(), updated_by = $1
           WHERE id = $2 AND deleted_at IS NULL
           RETURNING id`,
          [session.userId, params.id]
        );
        if (res.rowCount === 0) {
          throw new NotFoundError("Data kecelakaan tidak ditemukan");
        }

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "DELETE_KECELAKAAN",
          entitas: "kecelakaan",
          entitasId: params.id,
          ip,
        });

        return { id: params.id };
      }
    );

    return ok(deleted);
  }
);
