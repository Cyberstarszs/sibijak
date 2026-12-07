import ExcelJS from "exceljs";
import { requireAdmin } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, withApiHandler } from "@/lib/http";
import { createPelatihanWithLaporan } from "@/services/sijaki.service";

function cellToString(raw: ExcelJS.CellValue): string {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  if (typeof raw === "object") {
    if ("result" in raw && raw.result !== undefined) return cellToString(raw.result as ExcelJS.CellValue);
    if ("richText" in raw && Array.isArray(raw.richText)) {
      return raw.richText.map((t) => t.text).join("").trim();
    }
    if ("text" in raw && typeof raw.text === "string") return raw.text.trim();
  }
  return String(raw).trim();
}

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const formData = await req.formData();
  const file = formData.get("file");
  const petugasId = getPetugasIdFromReq(req, {
    petugas_id: formData.get("petugas_id")?.toString() ?? null,
  });
  if (!petugasId) {
    throw new ValidationError("Petugas penanggung jawab wajib dipilih (INV-16)");
  }

  if (!(file instanceof File)) {
    throw new ValidationError("Berkas Excel wajib diunggah");
  }
  if (file.size === 0 || file.size > 10 * 1024 * 1024) {
    throw new ValidationError("Ukuran berkas Excel harus antara 1 byte hingga 10 MB");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    throw new ValidationError("Berkas harus berupa file .xlsx (ZIP) yang valid");
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new ValidationError("Worksheet Excel tidak ditemukan");

  const headers: string[] = [];
  ws.getRow(1).eachCell((cell, col) => {
    headers[col] = String(cell.value ?? "").trim().toLowerCase();
  });

  const errors: Array<{ row: number; column: string; reason: string }> = [];
  let importedCount = 0;

  if (ws.rowCount > 1001) {
    throw new ValidationError("Maksimal 1000 baris data per impor Excel");
  }
  const maxRows = ws.rowCount;
  for (let r = 2; r <= maxRows; r++) {
    const row = ws.getRow(r);
    const rec: Record<string, string> = {};
    let hasData = false;
    headers.forEach((h, c) => {
      if (!h) return;
      const val = cellToString(row.getCell(c).value);
      if (val) hasData = true;
      rec[h] = val;
    });
    if (!hasData) continue;

    const tahun = Number(rec.tahun || 0);
    const nama = rec.nama || "";
    const metode = rec.metode || "REGULER";
    const katRaw = (rec.kategori_peserta || "UMUM").trim().toUpperCase();
    if (!["UMUM", "TENAGA_AHLI", "TENAGA_TERAMPIL"].includes(katRaw)) {
      errors.push({
        row: r,
        column: "kategori_peserta",
        reason: `Kategori "${rec.kategori_peserta}" tidak valid (gunakan UMUM, TENAGA_AHLI, atau TENAGA_TERAMPIL)`,
      });
      continue;
    }
    const kategoriPeserta = katRaw as "UMUM" | "TENAGA_AHLI" | "TENAGA_TERAMPIL";
    const lokasi = rec.lokasi || "";
    const mulai = (rec.tanggal_mulai || "").slice(0, 10);
    const selesai = (rec.tanggal_selesai || "").slice(0, 10);

    if (!tahun || nama.length < 3 || lokasi.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(mulai) || !/^\d{4}-\d{2}-\d{2}$/.test(selesai)) {
      errors.push({ row: r, column: "tahun/nama/lokasi/tanggal", reason: "Format atau isi kolom wajib tidak valid (tanggal YYYY-MM-DD)" });
      continue;
    }

    try {
      await createPelatihanWithLaporan({
        adminUserId: session.userId,
        petugasId,
        tahun,
        nama,
        metode,
        kategoriPeserta,
        lokasi,
        tanggalMulai: mulai,
        tanggalSelesai: selesai,
        ip,
      });
      importedCount++;
    } catch (err) {
      errors.push({ row: r, column: "baris", reason: (err as Error).message });
    }
  }

  return ok({ importedCount, errors });
});
