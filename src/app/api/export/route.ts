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
};

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const table = url.searchParams.get("table") ?? "";
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const tahunNum = parseOptionalYearParam(url.searchParams.get("tahun"));

  if (!Object.hasOwn(TABLE_QUERIES, table)) {
    throw new ValidationError("Parameter 'table' tidak valid");
  }
  const cfg = TABLE_QUERIES[table];

  const rows = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res =
        tahunNum !== null && cfg.filterTahunSql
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
