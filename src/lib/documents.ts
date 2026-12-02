import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function generateOutlineDocx(options: {
  judul: string;
  tahun: number;
  jenis: string;
  jenisTertib?: string | null;
  provinsi: string;
  kabupaten: string;
  sections: Array<{ heading: string; body: string }>;
}): Promise<Buffer> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            text: options.judul,
            heading: HeadingLevel.HEADING_1,
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Wilayah: ${options.kabupaten}, ${options.provinsi} | Tahun: ${options.tahun} | Jenis: ${options.jenis}${options.jenisTertib ? ` (${options.jenisTertib})` : ""}`,
                italics: true,
              }),
            ],
          }),
          ...options.sections.flatMap((sec) => [
            new Paragraph({ text: sec.heading, heading: HeadingLevel.HEADING_2 }),
            new Paragraph({ text: sec.body }),
          ]),
        ],
      },
    ],
  });

  const buf = await Packer.toBuffer(doc);
  return Buffer.from(buf);
}

export async function generateSimplePdf(options: {
  title: string;
  subtitle: string;
  lines: string[];
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595.28, 841.89]); // A4
  let y = 790;

  page.drawText(options.title.slice(0, 90), {
    x: 45,
    y,
    size: 14,
    font: bold,
    color: rgb(0.08, 0.14, 0.25),
  });
  y -= 20;

  page.drawText(options.subtitle.slice(0, 100), {
    x: 45,
    y,
    size: 10,
    font,
    color: rgb(0.3, 0.35, 0.4),
  });
  y -= 24;

  for (const rawLine of options.lines) {
    if (y < 55) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = 790;
    }
    const clean = rawLine.replace(/[^\x20-\x7E]/g, " ").slice(0, 105);
    page.drawText(clean, {
      x: 45,
      y,
      size: 9.5,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
    y -= 15;
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
