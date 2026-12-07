import { PoolClient } from "pg";
import { z } from "zod";
import { ForbiddenError, ValidationError } from "./errors";
import { toWibDateString } from "./deadline";

export const uuidSchema = z.string().uuid("ID harus berupa UUID yang valid");

export function parseOptionalYearParam(raw: string | null | undefined): number | null {
  if (!raw || !raw.trim()) return null;
  if (!/^\d{4}$/.test(raw.trim())) {
    throw new ValidationError("Parameter tahun harus berupa 4 digit angka");
  }
  const year = Number(raw.trim());
  if (year < 1900 || year > 2100) {
    throw new ValidationError("Parameter tahun di luar rentang 1900-2100");
  }
  return year;
}

export const httpUrlSchema = z
  .string()
  .trim()
  .url("Tautan harus berupa URL valid")
  .refine((val) => {
    try {
      const u = new URL(val);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Tautan wajib menggunakan protokol http:// atau https://");

export function safeExternalHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const rejectReasonSchema = z
  .string()
  .trim()
  .min(10, "INV-03: Alasan penolakan/pembatalan wajib minimal 10 karakter");

export function assertNotFutureDateWib(dateInput: string | Date, label: string): void {
  let dateStr: string;
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || Number.isNaN(Date.parse(`${trimmed}T00:00:00Z`))) {
      throw new ValidationError(`Format ${label} harus YYYY-MM-DD yang valid`);
    }
    dateStr = trimmed;
  } else {
    dateStr = toWibDateString(dateInput);
  }
  const todayWib = toWibDateString(new Date());
  if (dateStr > todayWib) {
    throw new ValidationError(
      `INV-17: ${label} (${dateStr}) tidak boleh di masa depan (> ${todayWib} WIB)`
    );
  }
}

export function computeAutomaticKewenangan(params: {
  jenisPemohon?: string | null;
  kualifikasiUsaha?: string | null;
  sumberDanaDalamKewenangan?: boolean | null;
  tipeObjek: "USAHA" | "PAKET" | "BANGUNAN";
}): boolean {
  if (params.tipeObjek === "PAKET") {
    return params.sumberDanaDalamKewenangan ?? true;
  }
  if (params.tipeObjek === "USAHA") {
    if (params.jenisPemohon === "BUJK") {
      return params.kualifikasiUsaha !== "BESAR";
    }
    return true;
  }
  return true;
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z
    .coerce
    .number()
    .int()
    .refine((v) => [10, 20, 25, 50, 100, 500].includes(v), {
      message: "pageSize harus 10, 20, 25, 50, 100, atau 500",
    })
    .default(10),
  search: z.string().trim().max(120).optional(),
  sortBy: z.string().trim().max(50).optional(),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Membersihkan properti berbahaya (__proto__, constructor, prototype) dari payload JSONB
 * untuk mencegah prototype pollution (hunt-api-misconfig).
 */
export function stripDangerousKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item)) as unknown as T;
  }
  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (!DANGEROUS_KEYS.has(k)) {
        out[k] = stripDangerousKeys(v);
      }
    }
    return out as T;
  }
  return input;
}

/**
 * Mencegah chained IDOR file_id: memastikan user PUBLIK hanya dapat menautkan berkas miliknya.
 */
export async function assertFilesOwnedByUser(
  client: PoolClient,
  fileIds: string[],
  userId: string
): Promise<void> {
  const uniqIds = Array.from(new Set(fileIds));
  if (uniqIds.length === 0) return;
  const res = await client.query<{ id: string; pemilik_id: string | null }>(
    "SELECT id, pemilik_id FROM file WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL",
    [uniqIds]
  );
  if (res.rows.length !== uniqIds.length) {
    throw new ForbiddenError("Salah satu berkas tidak ditemukan atau akses ditolak");
  }
  for (const row of res.rows) {
    if (row.pemilik_id !== userId) {
      throw new ForbiddenError("IDOR ditolak: Anda hanya boleh menautkan berkas milik sendiri");
    }
  }
}
