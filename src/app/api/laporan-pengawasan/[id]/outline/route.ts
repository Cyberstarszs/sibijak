import { NextResponse } from "next/server";
import { withTx } from "@/db/pool";
import { requireAdmin } from "@/lib/auth";
import { generateOutlineDocx, generateSimplePdf } from "@/lib/documents";
import { NotFoundError } from "@/lib/errors";
import { withParamApiHandler } from "@/lib/http";

export const GET = withParamApiHandler<{ id: string }>(
  async (req, { params }) => {
    const session = await requireAdmin(req);
    const url = new URL(req.url);
    const format = url.searchParams.get("format") === "pdf" ? "pdf" : "docx";

    const data = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
        const lap = await client.query<{
          judul: string;
          tahun: number;
          jenis: string;
          jenis_tertib: string | null;
        }>(
          "SELECT judul, tahun, jenis, jenis_tertib FROM laporan_pengawasan WHERE id = $1 AND deleted_at IS NULL",
          [params.id]
        );
        if (lap.rowCount === 0) throw new NotFoundError("Laporan tidak ditemukan");
        const wil = await client.query<{ provinsi: string; kabupaten: string }>(
          "SELECT provinsi, kabupaten FROM konfigurasi_wilayah WHERE id = 1"
        );
        return {
          laporan: lap.rows[0],
          wilayah: wil.rows[0] ?? {
            provinsi: "Jawa Timur",
            kabupaten: "Kabupaten Pamekasan",
          },
        };
      }
    );

    if (format === "pdf") {
      const pdfBuf = await generateSimplePdf({
        title: data.laporan.judul,
        subtitle: `${data.wilayah.kabupaten}, ${data.wilayah.provinsi} - Tahun ${data.laporan.tahun}`,
        lines: [
          "BAB I. PENDAHULUAN",
          "BAB II. PELAKSANAAN PENGAWASAN JASA KONSTRUKSI",
          "BAB III. TEMUAN, REKOMENDASI, DAN TINDAK LANJUT",
          "BAB IV. PENUTUP",
        ],
      });
      return new NextResponse(new Uint8Array(pdfBuf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="outline-laporan.pdf"',
        },
      });
    }

    const docxBuf = await generateOutlineDocx({
      judul: data.laporan.judul,
      tahun: data.laporan.tahun,
      jenis: data.laporan.jenis,
      jenisTertib: data.laporan.jenis_tertib,
      provinsi: data.wilayah.provinsi,
      kabupaten: data.wilayah.kabupaten,
      sections: [
        { heading: "BAB I. PENDAHULUAN", body: "Latar belakang dan dasar hukum Permen PUPR No. 1 Tahun 2023." },
        { heading: "BAB II. PELAKSANAAN PENGAWASAN", body: "Rekapitulasi objek dan daftar simak." },
        { heading: "BAB III. TEMUAN & TINDAK LANJUT", body: "Ringkasan rekomendasi dan kepatuhan tindak lanjut." },
        { heading: "BAB IV. PENUTUP", body: "Kesimpulan dan saran untuk pimpinan daerah." },
      ],
    });
    return new NextResponse(new Uint8Array(docxBuf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": 'attachment; filename="outline-laporan.docx"',
      },
    });
  }
);
