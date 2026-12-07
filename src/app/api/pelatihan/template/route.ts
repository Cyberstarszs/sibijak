import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { buildExcelBuffer } from "@/lib/excel";
import { withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  await requireAdmin(req);
  const buf = await buildExcelBuffer({
    sheetName: "Template Import Pelatihan",
    headers: [
      "tahun",
      "nama",
      "metode",
      "kategori_peserta",
      "lokasi",
      "tanggal_mulai",
      "tanggal_selesai",
    ],
    rows: [
      [
        2026,
        "Pelatihan & Sertifikasi Tenaga Terampil Konstruksi",
        "REGULER",
        "TENAGA_TERAMPIL",
        "Aula DPRKP Kab. Pamekasan",
        "2026-06-10",
        "2026-06-12",
      ],
    ],
  });

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-import-pelatihan.xlsx"',
    },
  });
});
