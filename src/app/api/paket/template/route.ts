import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { buildExcelBuffer } from "@/lib/excel";
import { withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  await requireAdmin(req);
  const buf = await buildExcelBuffer({
    sheetName: "Template Import Paket v1.1",
    headers: [
      "tahun",
      "nama",
      "nomor_kontrak",
      "skpd",
      "nilai_kontrak",
      "mulai",
      "selesai",
      "sumber_dana",
      "jenis_kontrak",
      "karakteristik",
      "penyedia_nib",
      "penyedia_nama",
    ],
    rows: [
      [
        2026,
        "Contoh Pembangunan Drainase",
        "027/001/DPRKP/2026",
        "Dinas PRKP Kab. Pamekasan",
        250000000,
        "2026-03-01",
        "2026-08-30",
        "DAU",
        "HARGA_SATUAN",
        "TAHUN_TUNGGAL",
        "9120001234567",
        "CV Contoh Konstruksi",
      ],
    ],
  });

  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template-impor-paket-v1.1.xlsx"',
    },
  });
});
