import { describe, expect, it } from "vitest";
import { addWorkingDaysWib, toWibDateString } from "@/lib/deadline";
import { blindIndex, decryptSensitive, encryptSensitive } from "@/lib/crypto";
import { detectMimeFromMagicBytes } from "@/lib/storage";
import { sanitizeSpreadsheetCell } from "@/lib/excel";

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
  });
});
