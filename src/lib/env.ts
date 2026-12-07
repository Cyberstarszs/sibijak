import path from "node:path";

export const env = {
  get databaseUrl(): string {
    const val = process.env.DATABASE_URL;
    if (!val) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("DATABASE_URL wajib diisi di produksi");
      }
      return "postgresql://sipjaki_app:sipjaki_app_dev_pass@localhost:5432/sipjaki";
    }
    return val;
  },
  get databaseAdminUrl(): string {
    const val = process.env.DATABASE_ADMIN_URL;
    if (!val) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("DATABASE_ADMIN_URL wajib diisi di produksi");
      }
      return "postgresql://postgres@localhost:5432/sipjaki";
    }
    return val;
  },
  get sessionSecret(): string {
    const val = process.env.SESSION_SECRET;
    const isPlaceholder = Boolean(val && (val.startsWith("ganti_dengan_") || /^<.*>$/.test(val.trim())));
    if (!val || val.length < 32 || (process.env.NODE_ENV === "production" && isPlaceholder)) {
      if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
        return "sipjaki_pamekasan_dev_session_secret_key_2026_secure";
      }
      throw new Error("SESSION_SECRET minimal 32 karakter acak wajib diisi");
    }
    return val;
  },
  get encryptionKeyHex(): string {
    const val = process.env.ENCRYPTION_KEY_HEX;
    if (!val || val.length !== 64) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("ENCRYPTION_KEY_HEX (64 hex) wajib diisi di produksi");
      }
      return "3a7f9c12e4b8d051a6c39f8472e1d5b0c9a8f7e6d5c4b3a29182736455aabbcc";
    }
    return val;
  },
  get blindIndexKeyHex(): string {
    const val = process.env.BLIND_INDEX_KEY_HEX;
    if (!val || val.length !== 64) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("BLIND_INDEX_KEY_HEX (64 hex) wajib diisi di produksi");
      }
      return "8c4e2a90f1d3b5790e2468ace13579bdf0123456789abcdef0123456789abcde";
    }
    return val;
  },
  get uploadStorageDir(): string {
    return path.resolve(
      process.env.UPLOAD_STORAGE_DIR ??
        path.join(process.cwd(), "..", "sipjaki_storage", "uploads")
    );
  },
  get regionProvince(): string {
    return process.env.APP_REGION_PROVINCE ?? "Jawa Timur";
  },
  get regionKabupaten(): string {
    return process.env.APP_REGION_KABUPATEN ?? "Kabupaten Pamekasan";
  },
  get timezone(): string {
    return process.env.APP_TIMEZONE ?? "Asia/Jakarta";
  },
  get cronSecret(): string {
    const val = process.env.CRON_SECRET;
    if (
      !val ||
      val.length < 16 ||
      (process.env.NODE_ENV === "production" &&
        val.startsWith("ganti_dengan_"))
    ) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("CRON_SECRET minimal 16 karakter acak wajib diisi di produksi");
      }
      return "sipjaki_cron_dev_secret_2026";
    }
    return val;
  },
  get trustProxy(): boolean {
    return process.env.TRUST_PROXY === "true";
  },
  get exposeDevTokens(): boolean {
    return (
      process.env.NODE_ENV === "test" ||
      (process.env.NODE_ENV !== "production" &&
        process.env.EXPOSE_DEV_TOKENS === "true")
    );
  },
  get captchaBypassDev(): boolean {
    return (
      process.env.NODE_ENV !== "production" &&
      process.env.CAPTCHA_BYPASS_DEV === "true"
    );
  },
  get appBaseUrl(): string {
    return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  },
  get smtpHost(): string {
    return process.env.SMTP_HOST?.trim() ?? "";
  },
  get smtpPort(): number {
    return Number(process.env.SMTP_PORT ?? "587") || 587;
  },
  get smtpSecure(): boolean {
    return process.env.SMTP_SECURE === "true";
  },
  get smtpUser(): string {
    return process.env.SMTP_USER?.trim() ?? "";
  },
  get smtpPass(): string {
    return process.env.SMTP_PASS?.trim() ?? "";
  },
  get smtpFrom(): string {
    const custom = process.env.SMTP_FROM?.trim();
    if (custom) return custom;
    const user = this.smtpUser;
    if (user && user.includes("@")) {
      return `SIBIJAK DPRKP Pamekasan <${user}>`;
    }
    return "SIBIJAK DPRKP Pamekasan <no-reply@dprkp.pamekasankab.go.id>";
  },
};
