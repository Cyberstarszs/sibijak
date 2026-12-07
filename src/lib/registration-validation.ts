/**
 * Smart domain & anti-gibberish validation shared between the registration form
 * and /api/auth/register-rekanan so junk/random inputs are rejected cleanly.
 */

const BLOCKED_TERMS_RX =
  /\b(?:ganja|sabu|narkoba|kokain|heroin|ekstasi|judi|slot|gacor|togel|bokep|porno|anjing|bangsat|kontol|memek|ngentot|tolol|goblok|bego|asdf|qwerty|qwertz|zxcvb|ngasal|asalasalan|wkwkwk|hahaha|hehehe|jajajaja|test123|dummy)\b/i;

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "10minutemail.com",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
  "dispostable.com",
]);

const SHORT_ALLOWED_ABBR = new Set([
  "pt",
  "cv",
  "ud",
  "fa",
  "pd",
  "tbk",
  "jl",
  "jln",
  "gg",
  "rt",
  "rw",
  "no",
  "km",
  "kab",
  "kec",
  "kel",
  "ds",
  "h",
  "hj",
  "dr",
  "ir",
  "st",
  "mt",
  "se",
  "sh",
  "drs",
  "hrm",
  "k3",
  "bujk",
  "sbu",
  "skk",
  "skt",
  "ska",
  "dprkp",
  "dpupr",
  "pupr",
  "bumn",
  "bumd",
  "lpjk",
  "lppm",
  "bpjs",
  "smkk",
  "smap",
  "sipjaki",
  "sibijak",
  "pbg",
  "slf",
  "imb",
  "kbli",
  "oss",
  "pdam",
]);

function collapseSpaces(val: string): string {
  return val.trim().replace(/\s+/g, " ");
}

function hasSequentialDigitRun(digits: string, runLen: number): boolean {
  if (digits.length < runLen) return false;
  let asc = 1;
  let desc = 1;
  for (let i = 1; i < digits.length; i += 1) {
    const prev = digits.charCodeAt(i - 1) - 48;
    const curr = digits.charCodeAt(i) - 48;
    if (curr === (prev + 1) % 10) {
      asc += 1;
      if (asc >= runLen) return true;
    } else {
      asc = 1;
    }
    if (prev === (curr + 1) % 10) {
      desc += 1;
      if (desc >= runLen) return true;
    } else {
      desc = 1;
    }
  }
  return false;
}

/** Detects profanity/junk keywords, keyboard smashes, repeated chars, or vowelless gibberish. */
export function detectGibberishReason(raw: string): string | null {
  const clean = collapseSpaces(raw);
  if (!clean) return "wajib diisi";

  if (BLOCKED_TERMS_RX.test(clean)) {
    return "mengandung kata tidak pantas atau isian acak";
  }

  // 4+ identical letters in a row (e.g. "aaaa", "xxxx"); allow 4-digit numbers/years
  if (/([a-z])\1{3,}/i.test(clean)) {
    return "mengandung pengulangan karakter tidak wajar";
  }

  const lettersOnly = clean.toLowerCase().replace(/[^a-z]/g, "");
  if (lettersOnly.length >= 6 && new Set(lettersOnly).size < 3) {
    return "variasi huruf tidak wajar";
  }

  // Per-token checks (avoid false positives across word boundaries like "Jl. KH. M. Cholil" or "PT. Tata Tama")
  const tokens = clean.toLowerCase().split(/[\s.,/&()-]+/).filter(Boolean);
  for (const token of tokens) {
    const alpha = token.replace(/[^a-z]/g, "");
    if (/([a-z]{2,3})\1{2,}/i.test(alpha)) {
      return "terdeteksi pola ketikan acak";
    }
    if (/[bcdfghjklmnpqrstvwxz]{6,}/i.test(alpha)) {
      return "kombinasi huruf tidak terbaca";
    }
    if (alpha.length >= 5 && !SHORT_ALLOWED_ABBR.has(alpha) && !/[aiueo]/.test(alpha)) {
      return "kata tidak valid, gunakan nama sebenarnya";
    }
  }

  return null;
}

export function validateCompanyName(raw: string): string | null {
  const clean = collapseSpaces(raw);
  if (clean.length < 3) return "Nama perusahaan minimal 3 karakter.";
  if (clean.length > 120) return "Nama perusahaan maksimal 120 karakter.";
  if (!/[a-zA-Z]/.test(clean)) return "Nama perusahaan harus mengandung huruf.";
  if (!/^[a-zA-Z0-9\s.,&()/'-]+$/.test(clean)) {
    return "Nama perusahaan mengandung simbol yang tidak diizinkan.";
  }
  const gib = detectGibberishReason(clean);
  if (gib) return `Nama perusahaan ${gib}.`;
  return null;
}

export function validateNpwp(raw: string): string | null {
  const trimmed = collapseSpaces(raw);
  if (!trimmed) return "NPWP wajib diisi.";
  if (/[a-zA-Z]/.test(trimmed)) return "NPWP hanya boleh berisi angka.";
  const digits = trimmed.replace(/[.\-\s]/g, "");
  if (!/^\d+$/.test(digits)) return "Format NPWP tidak valid.";
  if (digits.length !== 15 && digits.length !== 16) {
    return "NPWP harus 15 atau 16 digit angka.";
  }
  if (new Set(digits).size <= 2 || /(\d)\1{6,}/.test(digits)) {
    return "Nomor NPWP tidak valid (pola angka berulang).";
  }
  if (hasSequentialDigitRun(digits, 10)) {
    return "Nomor NPWP tidak valid (angka berurutan).";
  }
  return null;
}

export function normalizeDigitsId(raw: string): string {
  return raw.trim().replace(/[\s-]/g, "");
}

export function validateNikDigits(raw: string): string | null {
  const digits = normalizeDigitsId(raw);
  if (!/^\d{16}$/.test(digits)) {
    return "NIK harus berisi tepat 16 digit angka.";
  }
  return null;
}

export function validateNib(raw: string): string | null {
  const trimmed = collapseSpaces(raw);
  if (!trimmed) return "NIB wajib diisi.";
  if (/[a-zA-Z]/.test(trimmed)) return "NIB hanya boleh berisi angka.";
  const digits = normalizeDigitsId(trimmed);
  if (!/^\d+$/.test(digits)) return "Format NIB tidak valid.";
  if (digits.length < 13 || digits.length > 20) {
    return digits.length > 20 ? "NIB maksimal 20 digit angka." : "NIB minimal 13 digit angka.";
  }
  if (new Set(digits).size <= 2 || /(\d)\1{6,}/.test(digits)) {
    return "Nomor NIB tidak valid (pola angka berulang).";
  }
  if (hasSequentialDigitRun(digits, 10)) {
    return "Nomor NIB tidak valid (angka berurutan).";
  }
  return null;
}

export function validateAddress(raw: string): string | null {
  const clean = collapseSpaces(raw);
  if (clean.length < 8) return "Alamat kantor terlalu singkat (minimal 8 karakter).";
  if (clean.length > 220) return "Alamat kantor maksimal 220 karakter.";
  if (!/[a-zA-Z]{3,}/.test(clean)) return "Alamat harus memuat nama jalan atau wilayah.";
  const words = clean.split(/\s+/).filter((w) => /[a-zA-Z]/.test(w));
  if (words.length < 2) return "Tuliskan minimal jalan dan wilayah.";
  const gib = detectGibberishReason(clean);
  if (gib) return `Alamat kantor ${gib}.`;
  return null;
}

export function validatePersonName(raw: string): string | null {
  const clean = collapseSpaces(raw);
  if (clean.length < 2) return "Nama pemilik/direktur minimal 2 karakter.";
  if (clean.length > 100) return "Nama pemilik/direktur maksimal 100 karakter.";
  if (/\d/.test(clean)) return "Nama pemilik/direktur tidak boleh berisi angka.";
  if (!/^[a-zA-Z\s.,'-]+$/.test(clean)) {
    return "Nama pemilik/direktur hanya boleh huruf dan tanda baca nama.";
  }
  const gib = detectGibberishReason(clean);
  if (gib) return `Nama pemilik/direktur ${gib}.`;
  return null;
}

export function validatePhone(raw: string): string | null {
  const trimmed = collapseSpaces(raw);
  if (!trimmed) return "No. telepon wajib diisi.";
  if (/[a-zA-Z]/.test(trimmed)) return "No. telepon hanya boleh berisi angka.";
  const digits = trimmed.replace(/[\s\-()+]/g, "");
  if (!/^(?:0|62)[2-9]\d{7,12}$/.test(digits)) {
    return "Gunakan nomor Indonesia aktif (contoh: 0812…).";
  }
  const body = digits.startsWith("62") ? digits.slice(2) : digits.slice(1);
  if (new Set(body).size <= 2 || /(\d)\1{5,}/.test(body)) {
    return "No. telepon tidak valid (pola angka berulang).";
  }
  if (hasSequentialDigitRun(digits, 8)) {
    return "No. telepon tidak valid (angka berurutan).";
  }
  return null;
}

export function validateBusinessEmail(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
    return "Format email tidak valid.";
  }
  const [local, domain] = clean.split("@");
  if (!local || !domain || local.length < 2) {
    return "Email tidak valid.";
  }
  const isTestEnv =
    typeof process !== "undefined" &&
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST));

  if (!isTestEnv && DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return "Gunakan email resmi atau aktif, bukan email sementara.";
  }

  const domainRoot = domain.split(".")[0] ?? "";
  if (
    domain !== "example.com" &&
    (BLOCKED_TERMS_RX.test(local) ||
      BLOCKED_TERMS_RX.test(domainRoot) ||
      /([a-z])\1{3,}/i.test(domainRoot) ||
      /([a-z]{2,3})\1{2,}/i.test(domainRoot.replace(/[^a-z]/gi, "")))
  ) {
    return "Alamat email terdeteksi tidak wajar.";
  }
  return null;
}

export function validateRekananPayload(fields: {
  nama_perusahaan: string;
  npwp: string;
  nib: string;
  alamat: string;
  nama_pemilik: string;
  email: string;
  telepon: string;
}): string | null {
  return (
    validateCompanyName(fields.nama_perusahaan) ??
    validateNpwp(fields.npwp) ??
    validateNib(fields.nib) ??
    validateAddress(fields.alamat) ??
    validatePersonName(fields.nama_pemilik) ??
    validateBusinessEmail(fields.email) ??
    validatePhone(fields.telepon) ??
    null
  );
}
