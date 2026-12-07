import { NextResponse } from "next/server";
import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { buildCsvString, buildExcelBuffer } from "@/lib/excel";
import { withApiHandler } from "@/lib/http";
import { parseOptionalYearParam } from "@/lib/validation";

const TABLE_QUERIES: Record<
  string,
  { sheet: string; headers: string[]; sql: string; filterTahunSql?: string; mapRow: (r: Record<string, unknown>) => unknown[] }
> = {
  objek: {
    sheet: "Registri Objek",
    headers: ["ID", "Tipe", "Nama", "Lokasi", "Dalam Kewenangan", "Status Verifikasi"],
    sql: "SELECT id, tipe, nama, lokasi, dalam_kewenangan, status_verifikasi FROM objek WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 5000",
    mapRow: (r) => [r.id, r.tipe, r.nama, r.lokasi ?? "-", r.dalam_kewenangan ? "Ya" : "Tidak", r.status_verifikasi],
  },
  paket: {
    sheet: "Paket Pekerjaan",
    headers: ["Tahun", "Nomor Kontrak", "Nama Paket", "SKPD", "Nilai Kontrak", "Progres Fisik", "Progres Keuangan"],
    sql: "SELECT tahun, nomor_kontrak, nama, skpd, nilai_kontrak, progres_fisik, progres_keuangan FROM paket_pekerjaan WHERE deleted_at IS NULL ORDER BY tahun DESC LIMIT 5000",
    filterTahunSql:
      "SELECT tahun, nomor_kontrak, nama, skpd, nilai_kontrak, progres_fisik, progres_keuangan FROM paket_pekerjaan WHERE deleted_at IS NULL AND tahun = $1 ORDER BY tahun DESC LIMIT 5000",
    mapRow: (r) => [r.tahun, r.nomor_kontrak, r.nama, r.skpd, r.nilai_kontrak, r.progres_fisik, r.progres_keuangan],
  },
  kecelakaan: {
    sheet: "Kecelakaan Konstruksi",
    headers: ["Waktu", "Lokasi", "Deskripsi", "Meninggal", "Luka", "Kerugian (Rp)"],
    sql: "SELECT waktu, lokasi, deskripsi, korban_meninggal, korban_luka, kerugian_rupiah FROM kecelakaan WHERE deleted_at IS NULL ORDER BY waktu DESC LIMIT 5000",
    mapRow: (r) => [String(r.waktu), r.lokasi, r.deskripsi, r.korban_meninggal, r.korban_luka, r.kerugian_rupiah],
  },
  pelatihan: {
    sheet: "Pelatihan TKK",
    headers: ["Tahun", "Nama Kegiatan", "Metode", "Lokasi", "Mulai", "Selesai"],
    sql: "SELECT tahun, nama, metode, lokasi, tanggal_mulai, tanggal_selesai FROM pelatihan WHERE deleted_at IS NULL ORDER BY tahun DESC LIMIT 5000",
    filterTahunSql:
      "SELECT tahun, nama, metode, lokasi, tanggal_mulai, tanggal_selesai FROM pelatihan WHERE deleted_at IS NULL AND tahun = $1 ORDER BY tahun DESC LIMIT 5000",
    mapRow: (r) => [r.tahun, r.nama, r.metode, r.lokasi, String(r.tanggal_mulai), String(r.tanggal_selesai)],
  },
  sdm: {
    sheet: "Data SDM Konstruksi",
    headers: ["Nama", "Jenis Kelamin", "Pendidikan", "Jabatan Kerja", "Status Verifikasi"],
    sql: "SELECT nama, jenis_kelamin, pendidikan, jabatan_kerja, status_verifikasi FROM pemohon_sdm WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 5000",
    mapRow: (r) => [r.nama, r.jenis_kelamin ?? "-", r.pendidikan ?? "-", r.jabatan_kerja ?? "-", r.status_verifikasi],
  },
  perencanaan_pelatihan: {
    sheet: "Perencanaan Pelatihan",
    headers: ["Tahun", "Target Pelaksanaan", "Tautan Dokumen", "Status Verifikasi"],
    sql: "SELECT tahun, target, tautan_dokumen, status_verifikasi FROM perencanaan_pelatihan WHERE deleted_at IS NULL ORDER BY tahun DESC LIMIT 5000",
    filterTahunSql:
      "SELECT tahun, target, tautan_dokumen, status_verifikasi FROM perencanaan_pelatihan WHERE deleted_at IS NULL AND tahun = $1 ORDER BY tahun DESC LIMIT 5000",
    mapRow: (r) => [r.tahun, r.target, r.tautan_dokumen ?? "-", r.status_verifikasi],
  },
  rekap_pelatihan: {
    sheet: "Rekap Pelatihan",
    headers: ["Tahun", "Metode", "Kategori Peserta", "Jumlah Kegiatan", "Jumlah Peserta", "Laki-laki", "Perempuan"],
    sql: `SELECT p.tahun, p.metode, p.kategori_peserta,
                 COUNT(DISTINCT p.id)::int AS jumlah_kegiatan,
                 COUNT(pp.id)::int AS jumlah_peserta,
                 COUNT(pp.id) FILTER (WHERE pp.jenis_kelamin = 'L')::int AS laki_laki,
                 COUNT(pp.id) FILTER (WHERE pp.jenis_kelamin = 'P')::int AS perempuan
          FROM pelatihan p
          LEFT JOIN pelatihan_peserta pp ON pp.pelatihan_id = p.id AND pp.deleted_at IS NULL
          WHERE p.deleted_at IS NULL
          GROUP BY p.tahun, p.metode, p.kategori_peserta
          ORDER BY p.tahun DESC, p.metode`,
    filterTahunSql: `SELECT p.tahun, p.metode, p.kategori_peserta,
                 COUNT(DISTINCT p.id)::int AS jumlah_kegiatan,
                 COUNT(pp.id)::int AS jumlah_peserta,
                 COUNT(pp.id) FILTER (WHERE pp.jenis_kelamin = 'L')::int AS laki_laki,
                 COUNT(pp.id) FILTER (WHERE pp.jenis_kelamin = 'P')::int AS perempuan
          FROM pelatihan p
          LEFT JOIN pelatihan_peserta pp ON pp.pelatihan_id = p.id AND pp.deleted_at IS NULL
          WHERE p.deleted_at IS NULL AND p.tahun = $1
          GROUP BY p.tahun, p.metode, p.kategori_peserta
          ORDER BY p.tahun DESC, p.metode`,
    mapRow: (r) => [r.tahun, r.metode, r.kategori_peserta, r.jumlah_kegiatan, r.jumlah_peserta, r.laki_laki, r.perempuan],
  },
  simak: {
    sheet: "Daftar Simak",
    headers: ["Kode Simak", "Objek", "Jenis Pengawasan", "Sasaran", "Tenggat", "Status Permintaan", "Status Isian", "Skor Total"],
    sql: `SELECT sd.kode AS kode_simak, o.nama AS objek_nama, ps.jenis_pengawasan, ps.sasaran_peran,
                 ps.tenggat, ps.status AS status_permintaan, si.status_verifikasi, si.skor_total
          FROM permintaan_simak ps
          JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
          JOIN objek o ON o.id = ps.objek_id AND o.deleted_at IS NULL
          LEFT JOIN rencana r ON r.id = ps.rencana_id AND r.deleted_at IS NULL
          LEFT JOIN simak_isian si ON si.permintaan_id = ps.id AND si.deleted_at IS NULL AND si.is_versi_aktif = TRUE
          WHERE ps.deleted_at IS NULL
            AND ($1::int IS NULL OR COALESCE(r.tahun, EXTRACT(YEAR FROM ps.tanggal_kirim AT TIME ZONE 'Asia/Jakarta')::int) = $1)
            AND ($2::text IS NULL OR sd.jenis_tertib = $2)
          ORDER BY ps.created_at DESC LIMIT 5000`,
    mapRow: (r) => [r.kode_simak, r.objek_nama, r.jenis_pengawasan, r.sasaran_peran, String(r.tenggat).slice(0, 10), r.status_permintaan, r.status_verifikasi ?? "-", r.skor_total ?? "-"],
  },
  rekomendasi: {
    sheet: "Rekomendasi Pengawasan",
    headers: ["Jenis Tertib", "Objek", "Uraian", "Tindakan", "Tenggat", "Status"],
    sql: `SELECT COALESCE(sd.jenis_tertib, '-') AS jenis_tertib, o.nama AS objek_nama, r.uraian, r.tindakan, r.tenggat, r.status
          FROM rekomendasi r
          JOIN objek o ON o.id = r.objek_id AND o.deleted_at IS NULL
          LEFT JOIN simak_isian si ON si.id = r.simak_isian_id AND si.deleted_at IS NULL
          LEFT JOIN permintaan_simak ps ON ps.id = si.permintaan_id AND ps.deleted_at IS NULL
          LEFT JOIN simak_definisi sd ON sd.id = ps.simak_definisi_id
          WHERE r.deleted_at IS NULL
            AND ($1::int IS NULL OR EXTRACT(YEAR FROM COALESCE(si.tanggal_pengawasan::timestamptz, r.created_at) AT TIME ZONE 'Asia/Jakarta')::int = $1)
            AND ($2::text IS NULL OR sd.jenis_tertib = $2)
          ORDER BY r.created_at DESC LIMIT 5000`,
    mapRow: (r) => [r.jenis_tertib, r.objek_nama, r.uraian, r.tindakan, String(r.tenggat).slice(0, 10), r.status],
  },
  akun: {
    sheet: "Akun Rekanan",
    headers: ["Nama", "Jenis Pemohon", "Sub Jenis", "NIB", "Email", "Status Registrasi", "Status Verifikasi"],
    sql: `SELECT p.nama, p.jenis_pemohon, p.sub_jenis, p.nib, u.email, p.status_registrasi, p.status_verifikasi
          FROM pemohon p
          LEFT JOIN users u ON u.id = p.user_id
          WHERE p.deleted_at IS NULL
          ORDER BY p.created_at DESC LIMIT 5000`,
    mapRow: (r) => [r.nama, r.jenis_pemohon, r.sub_jenis ?? "-", r.nib ?? "-", r.email ?? "-", r.status_registrasi, r.status_verifikasi],
  },
  berita: {
    sheet: "Berita Publik",
    headers: ["Judul", "Status", "Dilihat", "Tgl Publish", "Dibuat"],
    sql: `SELECT judul, status, dilihat, tgl_publish, created_at
          FROM berita WHERE deleted_at IS NULL ORDER BY COALESCE(tgl_publish, created_at) DESC LIMIT 5000`,
    mapRow: (r) => [r.judul, r.status, r.dilihat, r.tgl_publish ? String(r.tgl_publish).slice(0, 10) : "-", String(r.created_at).slice(0, 10)],
  },
  peraturan: {
    sheet: "Data Peraturan",
    headers: ["Kategori", "Nomor", "Tahun", "Judul", "Status", "Tautan"],
    sql: `SELECT kategori, nomor, tahun, judul, status, tautan_eksternal
          FROM peraturan WHERE deleted_at IS NULL ORDER BY tahun DESC, created_at DESC LIMIT 5000`,
    filterTahunSql: `SELECT kategori, nomor, tahun, judul, status, tautan_eksternal
          FROM peraturan WHERE deleted_at IS NULL AND tahun = $1 ORDER BY tahun DESC, created_at DESC LIMIT 5000`,
    mapRow: (r) => [r.kategori, r.nomor, r.tahun, r.judul, r.status, r.tautan_eksternal ?? "-"],
  },
};

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const table = url.searchParams.get("table") ?? "";
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));
  const rawTertib = url.searchParams.get("jenis_tertib")?.toUpperCase();
  const jenisTertib =
    rawTertib && ["USAHA", "PENYELENGGARAAN", "PEMANFAATAN"].includes(rawTertib)
      ? rawTertib
      : null;

  if (!Object.hasOwn(TABLE_QUERIES, table)) {
    throw new ValidationError("Parameter 'table' tidak valid");
  }
  const cfg = TABLE_QUERIES[table];

  const rows = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res =
        table === "simak" || table === "rekomendasi"
          ? await client.query(cfg.sql, [tahunNum, jenisTertib])
          : tahunNum !== null && cfg.filterTahunSql
            ? await client.query(cfg.filterTahunSql, [tahunNum])
            : await client.query(cfg.sql);
      return res.rows.map(cfg.mapRow);
    }
  );

  if (format === "csv") {
    const csv = buildCsvString(cfg.headers, rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="export-${table}.csv"`,
      },
    });
  }

  const buf = await buildExcelBuffer({
    sheetName: cfg.sheet,
    headers: cfg.headers,
    rows,
  });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="export-${table}.xlsx"`,
    },
  });
});
