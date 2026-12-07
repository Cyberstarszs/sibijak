import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { assertNotFutureDateWib, uuidSchema } from "@/lib/validation";

const patchSchema = z.object({
  paket_id: uuidSchema.optional(),
  pemohon_id: uuidSchema.optional().nullable(),
  lokasi: z.string().trim().min(2).optional(),
  waktu: z
    .string()
    .min(10)
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Format waktu kecelakaan tidak valid")
    .optional(),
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
    let normalizedWaktu: string | null = null;
    if (body.waktu) {
      assertNotFutureDateWib(body.waktu, "Waktu kecelakaan");
      const raw = body.waktu.trim();
      normalizedWaktu = /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(raw)
        ? `${raw.replace(" ", "T")}${raw.length === 10 ? "T00:00:00" : ""}+07:00`
        : raw;
      const parsed = new Date(normalizedWaktu);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() > Date.now()) {
        throw new ValidationError("Waktu kecelakaan tidak valid atau berada di masa depan (INV-17)");
      }
    }
    const petugasId = getPetugasIdFromReq(req, body);

    const updated = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const cur = await client.query<{ id: string }>(
          `SELECT id FROM kecelakaan WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
          [params.id]
        );
        if (cur.rowCount === 0) {
          throw new NotFoundError("Data kecelakaan tidak ditemukan");
        }
        if (body.paket_id) {
          const pkCheck = await client.query<{ id: string }>(
            "SELECT id FROM paket_pekerjaan WHERE id = $1 AND deleted_at IS NULL",
            [body.paket_id]
          );
          if (pkCheck.rowCount === 0) {
            throw new NotFoundError("Paket pekerjaan tidak ditemukan atau sudah dihapus");
          }
        }
        if (body.pemohon_id) {
          const pemCheck = await client.query<{ id: string }>(
            "SELECT id FROM pemohon WHERE id = $1 AND deleted_at IS NULL",
            [body.pemohon_id]
          );
          if (pemCheck.rowCount === 0) {
            throw new NotFoundError("Perusahaan (pemohon) tidak ditemukan atau sudah dihapus");
          }
        }

        await client.query(
          `UPDATE kecelakaan
           SET paket_id = COALESCE($1::uuid, paket_id),
               pemohon_id = CASE WHEN $2::boolean THEN $3::uuid ELSE pemohon_id END,
               lokasi = COALESCE($4, lokasi),
               waktu = COALESCE($5::timestamptz, waktu),
               deskripsi = COALESCE($6, deskripsi),
               korban_meninggal = COALESCE($7, korban_meninggal),
               korban_luka = COALESCE($8, korban_luka),
               kerugian_rupiah = COALESCE($9, kerugian_rupiah),
               masalah = CASE WHEN $10::boolean THEN $11 ELSE masalah END,
               updated_at = NOW(),
               updated_by = $12,
               version = version + 1
           WHERE id = $13`,
          [
            body.paket_id ?? null,
            body.pemohon_id !== undefined,
            body.pemohon_id ?? null,
            body.lokasi ?? null,
            normalizedWaktu,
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
