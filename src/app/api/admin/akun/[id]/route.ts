import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withParamApiHandler } from "@/lib/http";
import { normalizeDigitsId } from "@/lib/registration-validation";
import { computeAutomaticKewenangan } from "@/lib/validation";
import { deletePemohonAkunByAdmin } from "@/services/auth.service";

const patchSchema = z.object({
  nama: z.string().trim().min(2).max(200).optional(),
  nib: z.string().trim().max(30).optional().nullable(),
  kualifikasi_usaha: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(["KECIL", "MENENGAH", "BESAR"]))
    .optional()
    .nullable(),
  klasifikasi_usaha: z.string().trim().max(200).optional().nullable(),
  asosiasi: z.string().trim().max(150).optional().nullable(),
  kontak: z.string().trim().max(30).optional().nullable(),
  alamat: z.string().trim().max(500).optional().nullable(),
  petugas_id: z.string().uuid().optional(),
});

export const PATCH = withParamApiHandler<{ id: string }>(
  async (req, { ip, params }) => {
    const session = await requireAdmin(req);
    const body = patchSchema.parse(await parseJson(req));
    const petugasId = getPetugasIdFromReq(req, body);

    const normalizedNib =
      body.nib === undefined
        ? undefined
        : body.nib === null || body.nib.trim() === ""
          ? null
          : normalizeDigitsId(body.nib);
    if (typeof body.nib === "string" && body.nib.trim() !== "" && !normalizedNib) {
      throw new ValidationError("Format NIB harus berisi digit angka yang valid");
    }

    const res = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const upd = await client.query<{
          id: string;
          jenis_pemohon: string;
          kualifikasi_usaha: string | null;
        }>(
          `UPDATE pemohon
           SET nama = COALESCE($1, nama),
               nib = CASE WHEN $2::boolean THEN $3 ELSE nib END,
               kualifikasi_usaha = CASE WHEN $4::boolean THEN $5 ELSE kualifikasi_usaha END,
               klasifikasi_usaha = CASE WHEN $6::boolean THEN $7 ELSE klasifikasi_usaha END,
               asosiasi = CASE WHEN $8::boolean THEN $9 ELSE asosiasi END,
               kontak = CASE WHEN $10::boolean THEN $11 ELSE kontak END,
               alamat = CASE WHEN $12::boolean THEN $13 ELSE alamat END,
               updated_at = NOW(),
               updated_by = $14,
               version = version + 1
           WHERE id = $15 AND deleted_at IS NULL
           RETURNING id, jenis_pemohon, kualifikasi_usaha`,
          [
            body.nama ?? null,
            body.nib !== undefined,
            normalizedNib ?? null,
            body.kualifikasi_usaha !== undefined,
            body.kualifikasi_usaha ?? null,
            body.klasifikasi_usaha !== undefined,
            body.klasifikasi_usaha ?? null,
            body.asosiasi !== undefined,
            body.asosiasi ?? null,
            body.kontak !== undefined,
            body.kontak ?? null,
            body.alamat !== undefined,
            body.alamat ?? null,
            session.userId,
            params.id,
          ]
        );
        if (upd.rowCount === 0) throw new NotFoundError("Rekanan tidak ditemukan");

        if (body.kualifikasi_usaha !== undefined) {
          const nextKewenangan = computeAutomaticKewenangan({
            tipeObjek: "USAHA",
            jenisPemohon: upd.rows[0].jenis_pemohon,
            kualifikasiUsaha: upd.rows[0].kualifikasi_usaha,
          });
          await client.query(
            `UPDATE objek
             SET dalam_kewenangan = $1, updated_at = NOW(), updated_by = $2
             WHERE pemohon_id = $3 AND tipe = 'USAHA' AND is_kewenangan_override = FALSE AND deleted_at IS NULL`,
            [nextKewenangan, session.userId, params.id]
          );
        }
        if (body.nama !== undefined || body.alamat !== undefined) {
          await client.query(
            `UPDATE objek
             SET nama = COALESCE($1, nama),
                 lokasi = COALESCE($2, lokasi),
                 updated_at = NOW(),
                 updated_by = $3
             WHERE pemohon_id = $4 AND tipe = 'USAHA' AND deleted_at IS NULL`,
            [body.nama ?? null, body.alamat ?? null, session.userId, params.id]
          );
        }

        await writeAuditLog(client, {
          aktorTipe: "ADMIN_DINAS",
          userId: session.userId,
          petugasId,
          aksi: "UPDATE_PEMOHON_ADMIN",
          entitas: "pemohon",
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
    const petugasId = getPetugasIdFromReq(req) ?? "";

    const res = await deletePemohonAkunByAdmin({
      adminUserId: session.userId,
      petugasId,
      pemohonId: params.id,
      ip,
    });
    return ok(res);
  }
);
