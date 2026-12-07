import { z } from "zod";
import { withTx } from "@/db/pool";
import { requireAdmin, requireAdminOrVerifiedPublik } from "@/lib/auth";
import { evaluateDeadlinesIdempotent } from "@/lib/deadline";
import { ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { paginationSchema, parseOptionalYearParam, uuidSchema } from "@/lib/validation";
import { createPermintaanSimak } from "@/services/supervision.service";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdminOrVerifiedPublik(req);
  const url = new URL(req.url);
  const { page, pageSize, search } = paginationSchema.parse(
    Object.fromEntries(url.searchParams)
  );
  const jenisTertib = url.searchParams.get("jenis_tertib");
  const kodeSimak = url.searchParams.get("kode_simak");
  const status = url.searchParams.get("status");
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));

  // Jalankan evaluasi tenggat pada konteks SYSTEM sebelum kueri pengguna agar role PUBLIK tidak terkena RLS 42501
  await withTx({ role: "SYSTEM", userId: session.userId }, async (sysClient) => {
    await evaluateDeadlinesIdempotent(sysClient);
  });

  const data = await withTx(
    { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
    async (client) => {
      const offset = (page - 1) * pageSize;

      // FR-SIM-06: kartu menghitung SEMUA tab sesuai filter tahun/jenis_tertib
      const summaryRes = await client.query<{
        total: number;
        antrean_verifikasi: number;
        terverifikasi: number;
        ditolak: number;
      }>(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (
             WHERE ps.status NOT IN ('TIDAK_MENYAMPAIKAN', 'LEWAT_TENGGAT_PERBAIKAN')
               AND si.status_verifikasi = 'MENUNGGU_VERIFIKASI'
           )::int AS antrean_verifikasi,
           COUNT(*) FILTER (
             WHERE ps.status NOT IN ('TIDAK_MENYAMPAIKAN', 'LEWAT_TENGGAT_PERBAIKAN')
               AND si.status_verifikasi = 'TERVERIFIKASI'
           )::int AS terverifikasi,
           COUNT(*) FILTER (
             WHERE ps.status NOT IN ('TIDAK_MENYAMPAIKAN', 'LEWAT_TENGGAT_PERBAIKAN')
               AND si.status_verifikasi = 'DITOLAK'
           )::int AS ditolak
         FROM permintaan_simak ps
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
         LEFT JOIN rencana r ON r.id = ps.rencana_id
         LEFT JOIN simak_isian si ON si.permintaan_id = ps.id AND si.deleted_at IS NULL AND si.is_versi_aktif = TRUE
         WHERE ps.deleted_at IS NULL
           AND ($1::text IS NULL OR sd.jenis_tertib = $1)
           AND ($2::int IS NULL OR COALESCE(r.tahun, EXTRACT(YEAR FROM ps.tanggal_kirim AT TIME ZONE 'Asia/Jakarta')::int) = $2)`,
        [jenisTertib, tahunNum]
      );

      const rows = await client.query(
        `SELECT ps.id, ps.jenis_pengawasan, ps.sasaran_peran, ps.tanggal_kirim,
                ps.tenggat, ps.status AS status_permintaan,
                sd.kode AS kode_simak, sd.judul AS judul_simak, sd.jenis_tertib,
                o.id AS objek_id, o.nama AS objek_nama, o.tipe AS objek_tipe,
                si.id AS isian_id, si.versi, si.status_verifikasi, si.tenggat_perbaikan,
                si.alasan_tolak, si.skor_total, si.kesimpulan, si.tanggal_pengawasan, si.jawaban
         FROM permintaan_simak ps
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
         LEFT JOIN rencana r ON r.id = ps.rencana_id
         LEFT JOIN simak_isian si ON si.permintaan_id = ps.id AND si.deleted_at IS NULL AND si.is_versi_aktif = TRUE
         WHERE ps.deleted_at IS NULL
           AND ($1::text IS NULL OR sd.jenis_tertib = $1)
           AND ($2::text IS NULL OR sd.kode = $2)
           AND (
             $3::text IS NULL
             OR CASE
                  WHEN ps.status IN ('TIDAK_MENYAMPAIKAN', 'LEWAT_TENGGAT_PERBAIKAN') THEN ps.status
                  ELSE COALESCE(si.status_verifikasi, ps.status)
                END = $3
           )
           AND ($4::int IS NULL OR COALESCE(r.tahun, EXTRACT(YEAR FROM ps.tanggal_kirim AT TIME ZONE 'Asia/Jakarta')::int) = $4)
           AND ($5::text IS NULL OR o.nama ILIKE '%' || $5 || '%' OR sd.kode ILIKE '%' || $5 || '%')
         ORDER BY ps.created_at DESC
         LIMIT $6 OFFSET $7`,
        [jenisTertib, kodeSimak, status, tahunNum, search ?? null, pageSize, offset]
      );

      const countRes = await client.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM permintaan_simak ps
         JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
         JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
         LEFT JOIN rencana r ON r.id = ps.rencana_id
         LEFT JOIN simak_isian si ON si.permintaan_id = ps.id AND si.deleted_at IS NULL AND si.is_versi_aktif = TRUE
         WHERE ps.deleted_at IS NULL
           AND ($1::text IS NULL OR sd.jenis_tertib = $1)
           AND ($2::text IS NULL OR sd.kode = $2)
           AND (
             $3::text IS NULL
             OR CASE
                  WHEN ps.status IN ('TIDAK_MENYAMPAIKAN', 'LEWAT_TENGGAT_PERBAIKAN') THEN ps.status
                  ELSE COALESCE(si.status_verifikasi, ps.status)
                END = $3
           )
           AND ($4::int IS NULL OR COALESCE(r.tahun, EXTRACT(YEAR FROM ps.tanggal_kirim AT TIME ZONE 'Asia/Jakarta')::int) = $4)
           AND ($5::text IS NULL OR o.nama ILIKE '%' || $5 || '%' OR sd.kode ILIKE '%' || $5 || '%')`,
        [jenisTertib, kodeSimak, status, tahunNum, search ?? null]
      );

      return {
        kartu: summaryRes.rows[0],
        items: rows.rows,
        total: countRes.rows[0]?.total ?? 0,
        page,
        pageSize,
      };
    }
  );

  return ok(data);
});

const createSchema = z.object({
  rencana_id: uuidSchema.optional().nullable(),
  insidental_id: uuidSchema.optional().nullable(),
  jenis_pengawasan: z.enum(["RUTIN", "INSIDENTAL"]).default("RUTIN"),
  pemicu_insidental: z
    .enum([
      "KECELAKAAN",
      "KEGAGALAN_BANGUNAN",
      "SOSIAL_LINGKUNGAN",
      "PENGADUAN",
      "REKOMENDASI_RUTIN",
    ])
    .optional(),
  judul_insidental: z.string().trim().min(3).max(200).optional(),
  objek_id: uuidSchema.optional().nullable(),
  nama_objek: z.string().trim().min(1).max(300).optional(),
  simak_definisi_id: uuidSchema,
  sasaran_peran: z.enum(["PEMILIK", "PPK", "PENYEDIA_BUJK"]).default("PEMILIK"),
  kirim_ke_portal: z.boolean().optional().default(false),
  petugas_id: uuidSchema.optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);
  if (!petugasId) {
    throw new ValidationError("Petugas penanggung jawab wajib dipilih (INV-16)");
  }

  const created = await createPermintaanSimak({
    adminUserId: session.userId,
    petugasId,
    rencanaId: body.rencana_id,
    insidentalId: body.insidental_id,
    jenisPengawasan: body.jenis_pengawasan,
    pemicuInsidental: body.pemicu_insidental,
    judulInsidental: body.judul_insidental,
    objekId: body.objek_id,
    namaObjek: body.nama_objek,
    simakDefinisiId: body.simak_definisi_id,
    sasaranPeran: body.sasaran_peran,
    kirimKePortal: body.kirim_ke_portal,
    ip,
  });

  return ok(created, 201);
});
