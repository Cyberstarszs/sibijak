import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { assertNotFutureDateWib, uuidSchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const data = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const summary = await client.query(
        `SELECT COUNT(*)::int AS total_kejadian,
                COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM k.waktu AT TIME ZONE 'Asia/Jakarta')::int = EXTRACT(YEAR FROM NOW() AT TIME ZONE 'Asia/Jakarta')::int)::int AS kejadian_tahun_berjalan
         FROM kecelakaan k
         JOIN paket_pekerjaan pk ON pk.id = k.paket_id AND pk.deleted_at IS NULL
         WHERE k.deleted_at IS NULL`
      );
      const items = await client.query(
        `SELECT k.*, pk.nama AS paket_nama, pem.nama AS perusahaan_nama
         FROM kecelakaan k
         JOIN paket_pekerjaan pk ON pk.id = k.paket_id AND pk.deleted_at IS NULL
         LEFT JOIN pemohon pem ON pem.id = k.pemohon_id AND pem.deleted_at IS NULL
         WHERE k.deleted_at IS NULL
         ORDER BY k.waktu DESC`
      );
      return { kartu: summary.rows[0], items: items.rows };
    }
  );
  return ok(data);
});

const createSchema = z.object({
  paket_id: uuidSchema,
  pemohon_id: uuidSchema.optional().nullable(),
  lokasi: z.string().trim().min(2),
  waktu: z
    .string()
    .min(10)
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Format waktu kecelakaan tidak valid"),
  deskripsi: z.string().trim().min(5),
  korban_meninggal: z.coerce.number().int().min(0).default(0),
  korban_luka: z.coerce.number().int().min(0).default(0),
  kerugian_rupiah: z.coerce.number().min(0).default(0),
  masalah: z.string().optional().nullable(),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  assertNotFutureDateWib(body.waktu, "Waktu kecelakaan");
  const rawWaktu = body.waktu.trim();
  const normalizedWaktu = /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(rawWaktu)
    ? `${rawWaktu.replace(" ", "T")}${rawWaktu.length === 10 ? "T00:00:00" : ""}+07:00`
    : rawWaktu;
  const parsedWaktu = new Date(normalizedWaktu);
  if (Number.isNaN(parsedWaktu.getTime()) || parsedWaktu.getTime() > Date.now()) {
    throw new ValidationError("Waktu kecelakaan tidak valid atau berada di masa depan (INV-17)");
  }
  const petugasId = getPetugasIdFromReq(req, body);

  const created = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const pkCheck = await client.query<{ id: string }>(
        "SELECT id FROM paket_pekerjaan WHERE id = $1 AND deleted_at IS NULL",
        [body.paket_id]
      );
      if (pkCheck.rowCount === 0) {
        throw new NotFoundError("Paket pekerjaan tidak ditemukan atau sudah dihapus");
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

      const res = await client.query<{ id: string }>(
        `INSERT INTO kecelakaan (
           paket_id, pemohon_id, lokasi, waktu, deskripsi,
           korban_meninggal, korban_luka, kerugian_rupiah, masalah, created_by
         ) VALUES ($1,$2,$3,$4::timestamptz,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
          body.paket_id,
          body.pemohon_id ?? null,
          body.lokasi,
          normalizedWaktu,
          body.deskripsi,
          body.korban_meninggal,
          body.korban_luka,
          body.kerugian_rupiah,
          body.masalah ?? null,
          session.userId,
        ]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "CREATE_KECELAKAAN",
        entitas: "kecelakaan",
        entitasId: res.rows[0].id,
        nilaiBaru: body,
        ip,
      });
      return { id: res.rows[0].id };
    }
  );
  return ok(created, 201);
});
