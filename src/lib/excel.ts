import ExcelJS from "exceljs";

/**
 * Mencegah formula injection pada Excel/CSV untuk sel yang diawali = + - @ tab CR (8.2).
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  const str = String(value);
  if (/^[\s\n\r\t]*[=+\-@]|^[\t\r\n]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export async function buildExcelBuffer(options: {
  sheetName: string;
  headers: string[];
  rows: Array<Array<unknown>>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(options.sheetName);
  ws.addRow(options.headers.map((h) => sanitizeSpreadsheetCell(h)));
  ws.getRow(1).font = { bold: true };
  for (const row of options.rows) {
    ws.addRow(row.map((cell) => sanitizeSpreadsheetCell(cell)));
  }
  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export function buildCsvString(
  headers: string[],
  rows: Array<Array<unknown>>
): string {
  const escapeCsv = (val: unknown): string => {
    const safe = String(sanitizeSpreadsheetCell(val) ?? "");
    if (/[",\r\n]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) => r.map(escapeCsv).join(",")),
  ];
  return lines.join("\r\n");
}
