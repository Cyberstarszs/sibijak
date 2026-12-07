import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { buildExcelBuffer } from "@/lib/excel";
import { withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  await requireAdmin(req);
  const buf = await buildExcelBuffer({
    sheetName: "Template Import Kecelakaan",
    headers: [
      "nomor_kontrak",
      "waktu",
      "lokasi",
      "deskripsi",
      "korban_meninggal",
      "korban_luka",
      "kerugian_rupiah",
      "masalah",
    ],
    rows: [
      [
        "027/001/DPRKP/2026",
        "2026-05-10 09:30",
        "Jl. Kabupaten Pamekasan",
        "Pekerja terpeleset saat pengecoran",
        0,
        1,
        5000000,
        "Kurangnya pengawasan penggunaan APD",
      ],
    ],
  });

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-import-kecelakaan.xlsx"',
    },
  });
});
