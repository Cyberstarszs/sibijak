import crypto from "node:crypto";
import { env } from "./env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export function encryptSensitive(plaintext: string): string {
  const key = Buffer.from(env.encryptionKeyHex, "hex");
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSensitive(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Format data terenkripsi tidak valid");
  }
  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || dataHex === undefined) {
    throw new Error("Format data terenkripsi tidak valid");
  }
  const key = Buffer.from(env.encryptionKeyHex, "hex");
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(dataHex, "hex");
  if (iv.length !== IV_LENGTH || tag.length !== 16) {
    throw new Error("Format data terenkripsi tidak valid");
  }
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function encryptBufferAtRest(data: Buffer): Buffer {
  const key = Buffer.from(env.encryptionKeyHex, "hex");
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptBufferAtRest(payload: Buffer): Buffer {
  if (payload.length < IV_LENGTH + 16) {
    throw new Error("Format berkas terenkripsi tidak valid");
  }
  const iv = payload.subarray(0, IV_LENGTH);
  const tag = payload.subarray(IV_LENGTH, IV_LENGTH + 16);
  const encrypted = payload.subarray(IV_LENGTH + 16);
  const key = Buffer.from(env.encryptionKeyHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}

/**
 * Blind index HMAC-SHA256 untuk pencarian & anti-duplikat NIK/NPWP tanpa membuka plaintext (9.2).
 */
export function blindIndex(rawValue: string): string {
  const normalized = rawValue.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const key = Buffer.from(env.blindIndexKeyHex, "hex");
  return crypto.createHmac("sha256", key).update(normalized).digest("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}
