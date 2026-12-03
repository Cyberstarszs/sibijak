import fs from "node:fs/promises";
import path from "node:path";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return "-";
  const cleaned = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "-";
}

function wrapPdfLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = sanitizePdfText(text).split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : ["-"];
}

function drawRightAligned(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>
) {
  const safe = sanitizePdfText(text);
  const w = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, { x: rightX - w, y, size, font, color });
}

function drawCentered(
  page: PDFPage,
  text: string,
  pageWidth: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>
) {
  const safe = sanitizePdfText(text);
  const w = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, { x: (pageWidth - w) / 2, y, size, font, color });
}

export interface AccountApprovalPdfInput {
  referensiId: string;
  namaPerusahaan: string;
  namaPemilik?: string | null;
  nib?: string | null;
  npwpMasked?: string | null;
  kualifikasi?: string | null;
  klasifikasi?: string | null;
  asosiasi?: string | null;
  kontak?: string | null;
  alamat?: string | null;
  emailLogin: string;
  passwordSementara?: string | null;
  loginUrl: string;
  tanggalTerbit: string;
  opdAlamat?: string | null;
  opdTelepon?: string | null;
  opdEmail?: string | null;
}

export async function generateAccountApprovalPdf(
  input: AccountApprovalPdfInput
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Surat Keterangan Aktivasi Akun - ${sanitizePdfText(input.namaPerusahaan)}`);
  pdfDoc.setAuthor("DPRKP Kabupaten Pamekasan - SIBIJAK");
  pdfDoc.setSubject("Informasi Perusahaan dan Akses Login Portal SIBIJAK");

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 46;
  const contentWidth = pageWidth - marginX * 2;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const navy = rgb(0.06, 0.15, 0.27); // #0F2744
  const gold = rgb(0.75, 0.56, 0.16); // #BF8F29
  const ink = rgb(0.08, 0.11, 0.16);
  const muted = rgb(0.36, 0.42, 0.49);
  const border = rgb(0.81, 0.85, 0.89);
  const tintBg = rgb(0.97, 0.98, 0.99);
  const emeraldBg = rgb(0.93, 0.99, 0.96);
  const emeraldBorder = rgb(0.65, 0.91, 0.78);
  const emeraldText = rgb(0.04, 0.38, 0.27);

  // Garis aksen atas halaman
  page.drawRectangle({ x: 0, y: pageHeight - 5, width: pageWidth * 0.76, height: 5, color: navy });
  page.drawRectangle({ x: pageWidth * 0.76, y: pageHeight - 5, width: pageWidth * 0.24, height: 5, color: gold });

  // Kop Surat Resmi
  const kopTopY = pageHeight - 44;
  let textStartX = marginX;
  try {
    const markBytes = await fs.readFile(path.join(process.cwd(), "public", "images", "sibijak-mark.png"));
    const markImg = await pdfDoc.embedPng(markBytes);
    const imgDim = markImg.scaleToFit(42, 42);
    page.drawImage(markImg, {
      x: marginX,
      y: kopTopY - 18 - imgDim.height / 2,
      width: imgDim.width,
      height: imgDim.height,
    });
    textStartX = marginX + imgDim.width + 14;
  } catch {
    // Gunakan layout teks saja bila file gambar tidak tersedia
  }

  page.drawText("PEMERINTAH KABUPATEN PAMEKASAN", {
    x: textStartX,
    y: kopTopY - 2,
    size: 9.5,
    font: bold,
    color: muted,
  });
  page.drawText("DINAS PERUMAHAN RAKYAT DAN KAWASAN PERMUKIMAN", {
    x: textStartX,
    y: kopTopY - 16,
    size: 11.5,
    font: bold,
    color: navy,
  });
  page.drawText("SISTEM INFORMASI PEMBINAAN JASA KONSTRUKSI (SIBIJAK)", {
    x: textStartX,
    y: kopTopY - 29,
    size: 8.5,
    font: bold,
    color: gold,
  });
  const opdLine = `${sanitizePdfText(input.opdAlamat || "Jl. Kabupaten Pamekasan")}  |  Telp. ${sanitizePdfText(input.opdTelepon || "0324-321000")}  |  ${sanitizePdfText(input.opdEmail || "dprkp@pamekasankab.go.id")}`;
  page.drawText(opdLine.slice(0, 96), {
    x: textStartX,
    y: kopTopY - 41,
    size: 8,
    font,
    color: muted,
  });

  const kopRuleY = kopTopY - 52;
  page.drawLine({ start: { x: marginX, y: kopRuleY }, end: { x: pageWidth - marginX, y: kopRuleY }, thickness: 1.8, color: navy });
  page.drawLine({ start: { x: marginX, y: kopRuleY - 3 }, end: { x: pageWidth - marginX, y: kopRuleY - 3 }, thickness: 0.6, color: border });

  // Judul Dokumen
  let y = kopRuleY - 28;
  drawCentered(page, "SURAT KETERANGAN AKTIVASI AKUN REKANAN", pageWidth, y, bold, 12.5, navy);
  y -= 14;
  drawCentered(page, "Dokumen Resmi Identitas Badan Usaha dan Informasi Akses Portal", pageWidth, y, font, 8.8, muted);

  // Bar Metadata Dokumen
  y -= 24;
  const metaH = 30;
  const metaBottom = y - metaH + 10;
  page.drawRectangle({
    x: marginX,
    y: metaBottom,
    width: contentWidth,
    height: metaH,
    color: tintBg,
    borderColor: border,
    borderWidth: 0.75,
  });
  const refCode = `SIBIJAK-${input.referensiId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  page.drawText(`No. Referensi: ${refCode}`, {
    x: marginX + 12,
    y: metaBottom + 12,
    size: 8.5,
    font: bold,
    color: ink,
  });
  page.drawText(`Tanggal Terbit: ${sanitizePdfText(input.tanggalTerbit)}`, {
    x: marginX + 190,
    y: metaBottom + 12,
    size: 8.5,
    font,
    color: muted,
  });

  // Badge status terverifikasi di kanan meta bar
  const badgeText = "TERVERIFIKASI & AKTIF";
  const badgeTextW = bold.widthOfTextAtSize(badgeText, 7.5);
  const badgeW = badgeTextW + 18;
  const badgeX = pageWidth - marginX - badgeW - 8;
  const badgeY = metaBottom + 6;
  page.drawRectangle({
    x: badgeX,
    y: badgeY,
    width: badgeW,
    height: 18,
    color: emeraldBg,
    borderColor: emeraldBorder,
    borderWidth: 0.75,
  });
  page.drawText(badgeText, {
    x: badgeX + (badgeW - badgeTextW) / 2,
    y: badgeY + 6.5,
    size: 7.5,
    font: bold,
    color: emeraldText,
  });

  // Pengantar singkat
  y -= 42;
  const sapaan = sanitizePdfText(input.namaPemilik || input.namaPerusahaan);
  page.drawText(`Kepada Yth. ${sapaan} (${sanitizePdfText(input.namaPerusahaan)}),`, {
    x: marginX,
    y,
    size: 9.5,
    font: bold,
    color: ink,
  });
  y -= 15;
  const openingLines = wrapPdfLines(
    "Permohonan akun penyedia jasa Anda pada Portal SIBIJAK DPRKP Kabupaten Pamekasan telah diverifikasi dan disetujui. Berikut rincian identitas perusahaan serta informasi akses masuk yang dapat digunakan.",
    font,
    9.2,
    contentWidth,
    3
  );
  for (const line of openingLines) {
    page.drawText(line, { x: marginX, y, size: 9.2, font, color: muted });
    y -= 13;
  }

  // Bagian I: Identitas Badan Usaha / Perusahaan
  y -= 10;
  page.drawText("I. INFORMASI PERUSAHAAN / PENYEDIA JASA", {
    x: marginX,
    y,
    size: 9.5,
    font: bold,
    color: navy,
  });
  y -= 8;

  const kwalGabung = `${sanitizePdfText(input.kualifikasi)}  |  ${sanitizePdfText(input.klasifikasi)}`;
  const companyRows: Array<{ label: string; value: string; monoVal?: boolean }> = [
    { label: "Nama Perusahaan", value: sanitizePdfText(input.namaPerusahaan) },
    { label: "Pimpinan / Direktur", value: sanitizePdfText(input.namaPemilik) },
    { label: "Nomor Induk Berusaha (NIB)", value: sanitizePdfText(input.nib), monoVal: true },
    { label: "NPWP Perusahaan", value: sanitizePdfText(input.npwpMasked), monoVal: true },
    { label: "Kualifikasi & Klasifikasi", value: kwalGabung },
    { label: "Asosiasi", value: sanitizePdfText(input.asosiasi) },
    { label: "Nomor Telepon", value: sanitizePdfText(input.kontak), monoVal: true },
    { label: "Alamat Perusahaan", value: sanitizePdfText(input.alamat) },
  ];

  const labelColW = 165;
  const valueColW = contentWidth - labelColW - 22;

  for (let idx = 0; idx < companyRows.length; idx += 1) {
    const row = companyRows[idx];
    const valFont = row.monoVal ? mono : font;
    const wrappedVal = wrapPdfLines(row.value, valFont, 9, valueColW, 3);
    const rowH = Math.max(21, wrappedVal.length * 12 + 9);

    page.drawRectangle({
      x: marginX,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      color: idx % 2 === 0 ? rgb(1, 1, 1) : tintBg,
      borderColor: border,
      borderWidth: 0.6,
    });
    page.drawLine({
      start: { x: marginX + labelColW, y },
      end: { x: marginX + labelColW, y: y - rowH },
      thickness: 0.6,
      color: border,
    });

    page.drawText(row.label, {
      x: marginX + 10,
      y: y - 14,
      size: 8.5,
      font: bold,
      color: muted,
    });

    let valY = y - 14;
    for (const vLine of wrappedVal) {
      page.drawText(vLine, {
        x: marginX + labelColW + 10,
        y: valY,
        size: 9,
        font: valFont,
        color: ink,
      });
      valY -= 12;
    }

    y -= rowH;
  }

  // Bagian II: Informasi Akses Login + QR Code
  y -= 20;
  page.drawText("II. INFORMASI AKSES LOGIN PORTAL", {
    x: marginX,
    y,
    size: 9.5,
    font: bold,
    color: navy,
  });
  y -= 8;

  const accessBoxH = 112;
  const accessBoxBottom = y - accessBoxH;
  page.drawRectangle({
    x: marginX,
    y: accessBoxBottom,
    width: contentWidth,
    height: accessBoxH,
    color: tintBg,
    borderColor: border,
    borderWidth: 0.9,
  });
  page.drawRectangle({
    x: marginX,
    y: accessBoxBottom,
    width: 4,
    height: accessBoxH,
    color: navy,
  });

  // QR Code Portal di sisi kanan kotak akses
  const qrBoxSize = 78;
  const qrX = pageWidth - marginX - qrBoxSize - 16;
  const qrY = accessBoxBottom + 22;
  try {
    const qrPng = await QRCode.toBuffer(input.loginUrl, {
      width: 240,
      margin: 1,
      color: { dark: "#0F2744", light: "#FFFFFF" },
    });
    const qrImg = await pdfDoc.embedPng(qrPng);
    page.drawRectangle({
      x: qrX - 4,
      y: qrY - 4,
      width: qrBoxSize + 8,
      height: qrBoxSize + 8,
      color: rgb(1, 1, 1),
      borderColor: border,
      borderWidth: 0.6,
    });
    page.drawImage(qrImg, { x: qrX, y: qrY, width: qrBoxSize, height: qrBoxSize });
    const qrCap = "Pindai untuk masuk";
    const qrCapW = font.widthOfTextAtSize(qrCap, 7);
    page.drawText(qrCap, {
      x: qrX + (qrBoxSize - qrCapW) / 2,
      y: qrY - 14,
      size: 7,
      font,
      color: muted,
    });
  } catch {
    // Abaikan QR bila gagal generate
  }

  const credX = marginX + 16;
  const credValX = marginX + 132;
  let cy = y - 22;

  page.drawText("Alamat Portal", { x: credX, y: cy, size: 8.5, font: bold, color: muted });
  page.drawText(sanitizePdfText(input.loginUrl).slice(0, 48), {
    x: credValX,
    y: cy,
    size: 9,
    font: bold,
    color: navy,
  });

  cy -= 22;
  page.drawText("Email Login", { x: credX, y: cy, size: 8.5, font: bold, color: muted });
  page.drawText(sanitizePdfText(input.emailLogin).slice(0, 42), {
    x: credValX,
    y: cy,
    size: 9.5,
    font: mono,
    color: ink,
  });

  cy -= 25;
  page.drawText("Kata Sandi", { x: credX, y: cy, size: 8.5, font: bold, color: muted });
  if (input.passwordSementara) {
    const passText = sanitizePdfText(input.passwordSementara);
    const pillW = Math.max(130, mono.widthOfTextAtSize(passText, 10.5) + 18);
    page.drawRectangle({
      x: credValX,
      y: cy - 6,
      width: pillW,
      height: 20,
      color: rgb(1, 1, 1),
      borderColor: navy,
      borderWidth: 0.8,
    });
    page.drawText(passText, {
      x: credValX + 9,
      y: cy - 1,
      size: 10.5,
      font: mono,
      color: navy,
    });
    page.drawText("(Kata sandi sementara — wajib segera diganti)", {
      x: credValX,
      y: cy - 18,
      size: 7.5,
      font,
      color: muted,
    });
  } else {
    page.drawText("Gunakan kata sandi yang telah Anda daftarkan.", {
      x: credValX,
      y: cy,
      size: 9,
      font,
      color: ink,
    });
  }

  // Bagian III: Ketentuan Keamanan Singkat
  y = accessBoxBottom - 20;
  page.drawText("III. KETENTUAN KEAMANAN AKUN", {
    x: marginX,
    y,
    size: 9.5,
    font: bold,
    color: navy,
  });
  y -= 14;
  const notes = [
    "1. Segera ganti kata sandi sementara melalui menu Profil Akun setelah berhasil masuk ke portal.",
    "2. Simpan dokumen ini dengan aman dan jangan bagikan kredensial login kepada pihak lain.",
  ];
  for (const n of notes) {
    const nLines = wrapPdfLines(n, font, 8.6, contentWidth, 2);
    for (const nl of nLines) {
      page.drawText(nl, { x: marginX, y, size: 8.6, font, color: muted });
      y -= 12;
    }
  }

  // Blok Pengesahan Elektronik di Kanan Bawah
  y -= 14;
  const rightEdge = pageWidth - marginX;
  drawRightAligned(page, `Pamekasan, ${sanitizePdfText(input.tanggalTerbit)}`, rightEdge, y, font, 8.8, ink);
  y -= 13;
  drawRightAligned(page, "Admin Pembina Jasa Konstruksi", rightEdge, y, bold, 8.8, navy);
  y -= 12;
  drawRightAligned(page, "DPRKP Kabupaten Pamekasan", rightEdge, y, font, 8.5, muted);
  y -= 20;
  const stampText = "Dokumen diterbitkan secara elektronik oleh sistem";
  const stampTextW = font.widthOfTextAtSize(stampText, 7.5);
  const stampW = stampTextW + 20;
  const stampX = rightEdge - stampW;
  const stampY = y - 4;
  page.drawRectangle({
    x: stampX,
    y: stampY,
    width: stampW,
    height: 16,
    color: tintBg,
    borderColor: border,
    borderWidth: 0.6,
  });
  page.drawText(stampText, {
    x: stampX + (stampW - stampTextW) / 2,
    y: stampY + 5,
    size: 7.5,
    font,
    color: muted,
  });

  // Footer Bawah Halaman
  page.drawLine({
    start: { x: marginX, y: 46 },
    end: { x: pageWidth - marginX, y: 46 },
    thickness: 0.6,
    color: border,
  });
  page.drawText(
    `SIBIJAK DPRKP Kabupaten Pamekasan  |  Ref: ${refCode}`,
    { x: marginX, y: 33, size: 7.5, font, color: muted }
  );
  drawRightAligned(page, sanitizePdfText(input.loginUrl), rightEdge, 33, font, 7.5, muted);

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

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
