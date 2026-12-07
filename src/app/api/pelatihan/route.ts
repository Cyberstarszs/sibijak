import { z } from "zod";
import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { parseOptionalYearParam } from "@/lib/validation";
import { createPelatihanWithLaporan } from "@/services/sijaki.service";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));

  const items = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query(
        `SELECT p.*, lp.id AS laporan_pelatihan_id, lp.status_verifikasi,
                lp.alasan_tolak, lp.catatan AS laporan_catatan,
                lp.file_id AS laporan_file_id, f.nama_asli AS laporan_file_nama,
                COUNT(pes.id) FILTER (WHERE pes.deleted_at IS NULL)::int AS jumlah_peserta,
                COUNT(pes.id) FILTER (WHERE pes.deleted_at IS NULL AND pes.jenis_kelamin = 'L')::int AS peserta_l,
                COUNT(pes.id) FILTER (WHERE pes.deleted_at IS NULL AND pes.jenis_kelamin = 'P')::int AS peserta_p
         FROM pelatihan p
         LEFT JOIN laporan_pelatihan lp ON lp.pelatihan_id = p.id AND lp.deleted_at IS NULL
         LEFT JOIN file f ON f.id = lp.file_id AND f.deleted_at IS NULL
         LEFT JOIN pelatihan_peserta pes ON pes.pelatihan_id = p.id
         WHERE p.deleted_at IS NULL
           AND ($1::int IS NULL OR p.tahun = $1)
         GROUP BY p.id, lp.id, lp.status_verifikasi, lp.alasan_tolak, lp.catatan, lp.file_id, f.nama_asli
         ORDER BY p.tanggal_mulai DESC`,
        [tahunNum]
      );
      return res.rows;
    }
  );
  return ok({ items });
});

const createSchema = z.object({
  tahun: z.coerce.number().int().min(2000).max(2100),
  nama: z.string().trim().min(3),
  metode: z.string().trim().min(1),
  kategori_peserta: z.enum(["UMUM", "TENAGA_AHLI", "TENAGA_TERAMPIL"]).default("UMUM"),
  lokasi: z.string().trim().min(2),
  tanggal_mulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tanggal_selesai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  petugas_id: z.string().uuid().optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = createSchema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body) ?? "";

  const created = await createPelatihanWithLaporan({
    adminUserId: session.userId,
    petugasId,
    tahun: body.tahun,
    nama: body.nama,
    metode: body.metode,
    kategoriPeserta: body.kategori_peserta,
    lokasi: body.lokasi,
    tanggalMulai: body.tanggal_mulai,
    tanggalSelesai: body.tanggal_selesai,
    ip,
  });
  return ok(created, 201);
});
