import ExcelJS from "exceljs";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, withApiHandler } from "@/lib/http";

function cellToString(raw: ExcelJS.CellValue): string {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) {
    const parts = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(raw);
    return `${parts.replace(" ", "T")}+07:00`;
  }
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
  await withTx({ role: "ADMIN_DINAS", userId: session.userId }, async (client) => {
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

      const noKontrak = rec.nomor_kontrak || "";
      const waktu = rec.waktu || "";
      const lokasi = rec.lokasi || "";
      const deskripsi = rec.deskripsi || "";
      if (!noKontrak || !waktu || !lokasi || deskripsi.length < 5) {
        errors.push({ row: r, column: "nomor_kontrak/waktu/lokasi/deskripsi", reason: "Kolom wajib belum lengkap atau deskripsi < 5 karakter" });
        continue;
      }

      const pkt = await client.query<{ id: string }>(
        `SELECT id FROM paket_pekerjaan
         WHERE (nomor_kontrak = $1 OR LOWER(nama) = LOWER($1))
           AND deleted_at IS NULL
         ORDER BY tahun DESC, created_at DESC
         LIMIT 1`,
        [noKontrak]
      );
      if (pkt.rowCount === 0) {
        errors.push({ row: r, column: "nomor_kontrak", reason: `Paket "${noKontrak}" tidak ditemukan` });
        continue;
      }

      const trimmedWaktu = waktu.trim();
      const normalizedWaktu = /^\d{4}-\d{2}-\d{2}$/.test(trimmedWaktu)
        ? `${trimmedWaktu}T00:00:00+07:00`
        : /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(trimmedWaktu)
          ? `${trimmedWaktu.replace(" ", "T")}+07:00`
          : trimmedWaktu;
      const parsedDate = new Date(normalizedWaktu);
      if (Number.isNaN(parsedDate.getTime())) {
        errors.push({ row: r, column: "waktu", reason: `Format waktu "${waktu}" tidak valid` });
        continue;
      }
      if (parsedDate.getTime() > Date.now()) {
        errors.push({ row: r, column: "waktu", reason: "Waktu kejadian tidak boleh di masa depan (INV-17)" });
        continue;
      }

      const meninggal = rec.korban_meninggal ? Number(rec.korban_meninggal) : 0;
      const luka = rec.korban_luka ? Number(rec.korban_luka) : 0;
      const kerugian = rec.kerugian_rupiah ? Number(rec.kerugian_rupiah) : 0;
      if (!Number.isInteger(meninggal) || meninggal < 0 || !Number.isInteger(luka) || luka < 0 || !Number.isFinite(kerugian) || kerugian < 0) {
        errors.push({ row: r, column: "korban/kerugian", reason: "Nilai korban/kerugian harus berupa angka valid (>= 0)" });
        continue;
      }

      const ins = await client.query<{ id: string }>(
        `INSERT INTO kecelakaan (paket_id, waktu, lokasi, deskripsi, korban_meninggal, korban_luka, kerugian_rupiah, masalah, created_by)
         VALUES ($1, $2::timestamptz, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          pkt.rows[0].id,
          parsedDate.toISOString(),
          lokasi,
          deskripsi,
          meninggal,
          luka,
          kerugian,
          rec.masalah || null,
          session.userId,
        ]
      );
      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "IMPORT_KECELAKAAN",
        entitas: "kecelakaan",
        entitasId: ins.rows[0].id,
        ip,
      });
      importedCount++;
    }
  });

  return ok({ importedCount, errors });
});
