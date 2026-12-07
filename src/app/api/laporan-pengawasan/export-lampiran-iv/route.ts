import { NextResponse } from "next/server";
import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { buildExcelBuffer } from "@/lib/excel";
import { withApiHandler } from "@/lib/http";
import { parseOptionalYearParam } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const session = await requireAdmin(req);
  const url = new URL(req.url);
  const tahun = parseOptionalYearParam(url.searchParams.get("tahun")) ?? new Date().getUTCFullYear();
  const rawTertib = url.searchParams.get("jenis_tertib")?.toUpperCase();
  const jenisTertib =
    rawTertib && ["USAHA", "PENYELENGGARAAN", "PEMANFAATAN"].includes(rawTertib)
      ? rawTertib
      : null;

  const rows = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const res = await client.query<{
        jenis: string;
        jenis_tertib: string | null;
        periode: string | null;
        judul: string;
        status: string;
      }>(
        `SELECT jenis, jenis_tertib, periode, judul, status
         FROM laporan_pengawasan
         WHERE deleted_at IS NULL
           AND tahun = $1
           AND ($2::text IS NULL OR jenis_tertib IS NULL OR jenis_tertib = $2)
           AND jenis IN ('RUTIN', 'INSIDENTAL')
           AND status = 'TERVERIFIKASI'
         ORDER BY jenis, jenis_tertib, created_at`,
        [tahun, jenisTertib]
      );
      return res.rows;
    }
  );

  const buf = await buildExcelBuffer({
    sheetName: `Lampiran IV ${tahun}`,
    headers: ["No", "Jenis Pengawasan", "Jenis Tertib", "Periode", "Judul Laporan", "Status"],
    rows: rows.map((r, idx) => [
      idx + 1,
      r.jenis,
      r.jenis_tertib ?? "-",
      r.periode ?? "-",
      r.judul,
      r.status,
    ]),
  });

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="lampiran-iv-laporan-tahunan-${tahun}.xlsx"`,
    },
  });
});
