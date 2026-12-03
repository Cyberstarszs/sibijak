import { describe, expect, it } from "vitest";
import { addWorkingDaysWib, toWibDateString } from "@/lib/deadline";
import { blindIndex, decryptSensitive, encryptSensitive } from "@/lib/crypto";
import { detectMimeFromMagicBytes } from "@/lib/storage";
import { sanitizeSpreadsheetCell } from "@/lib/excel";
import { safeVideoUrl } from "@/lib/public-defaults";
import {
  validateAddress,
  validateCompanyName,
  validateNib,
  validateNpwp,
  validatePersonName,
  validatePhone,
  validateRekananPayload,
} from "@/lib/registration-validation";

describe("Unit Tests - Tenggat, Kripto, MIME, Excel (T-03, T-04, T-21, T-22)", () => {
  it("T-03 / S-01: Selasa 1 Des 2026 + 14 hari kerja = Senin 21 Des 2026 23:59:59 WIB", () => {
    const start = new Date("2026-12-01T10:00:00+07:00");
    const deadline = addWorkingDaysWib(start, 14, new Set());
    expect(toWibDateString(deadline)).toBe("2026-12-21");
    expect(deadline.toISOString()).toBe(
      new Date("2026-12-21T23:59:59.999+07:00").toISOString()
    );
  });

  it("T-04: Libur nasional di rentang menggeser tenggat", () => {
    const start = new Date("2026-12-01T10:00:00+07:00");
    const holidays = new Set(["2026-12-10"]);
    const deadline = addWorkingDaysWib(start, 14, holidays);
    expect(toWibDateString(deadline)).toBe("2026-12-22");
  });

  it("T-21: Menolak file .exe (MZ header) yang menyamar sebagai PDF", () => {
    const fakePdf = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]); // MZ executable
    expect(detectMimeFromMagicBytes(fakePdf)).toBeNull();

    const validPdf = Buffer.from("%PDF-1.7\n%...");
    expect(detectMimeFromMagicBytes(validPdf)).toBe("application/pdf");

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectMimeFromMagicBytes(validPng)).toBe("image/png");
  });

  it("T-22: Enkripsi AES-256-GCM dan blind index HMAC-SHA256 untuk NIK", () => {
    const nik = "3528011234560001";
    const enc1 = encryptSensitive(nik);
    const enc2 = encryptSensitive(nik);
    expect(enc1).not.toBe(nik);
    expect(enc1).not.toBe(enc2); // IV acak
    expect(decryptSensitive(enc1)).toBe(nik);
    expect(blindIndex(nik)).toBe(blindIndex("3528-0112-3456-0001"));
  });

  it("8.2: Formula injection prevention pada Excel/CSV", () => {
    expect(sanitizeSpreadsheetCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeSpreadsheetCell("+1+1")).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell("-100")).toBe("'-100");
    expect(sanitizeSpreadsheetCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell("Normal Text")).toBe("Normal Text");
    expect(sanitizeSpreadsheetCell("  =CMD()")).toBe("'  =CMD()");
    expect(sanitizeSpreadsheetCell("\n+1")).toBe("'\n+1");
    expect(safeVideoUrl("//evil.example/video.mp4", "/videos/VIDEO_1.mp4")).toBe(
      "/videos/VIDEO_1.mp4"
    );
    expect(safeVideoUrl("/videos/VIDEO_2.mp4", "/videos/VIDEO_1.mp4")).toBe(
      "/videos/VIDEO_2.mp4"
    );
  });

  it("Filter cerdas registrasi menolak isian asal-asalan namun meloloskan data valid", () => {
    expect(validateCompanyName("PT ganja David perkasa")).not.toBeNull();
    expect(validateCompanyName("PT xkcdpqrst Karya")).not.toBeNull();
    expect(validateCompanyName("PT Maju Jaya Konstruksi")).toBeNull();

    expect(validateNib("Jajajwjaja")).not.toBeNull();
    expect(validateNib("0000000000000")).not.toBeNull();
    expect(validateNib("1234567890123")).not.toBeNull();
    expect(validateNib("9120101234567")).toBeNull();

    expect(validateNpwp("00.000.000.0-000.000")).not.toBeNull();
    expect(validateNpwp("01.234.567.8-609.000")).toBeNull();

    expect(validatePersonName("Budi123")).not.toBeNull();
    expect(validatePersonName("Budi Santoso, S.T.")).toBeNull();

    expect(validatePhone("081234567890")).not.toBeNull();
    expect(validatePhone("081111111111")).not.toBeNull();
    expect(validatePhone("081234112233")).toBeNull();

    expect(validateAddress("asdfghjkl")).not.toBeNull();
    expect(validateAddress("Jl. Kabupaten No. 12 Pamekasan")).toBeNull();

    expect(
      validateRekananPayload({
        nama_perusahaan: "CV Sinar Madura",
        npwp: "01.234.567.8-609.000",
        nib: "9120101234567",
        alamat: "Jl. Kabupaten No. 12 Pamekasan",
        nama_pemilik: "Achmad Fauzi",
        email: "admin@sinarmadura.co.id",
        telepon: "085231445566",
      })
    ).toBeNull();
  });
});
