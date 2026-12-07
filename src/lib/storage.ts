import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { env } from "./env";
import { NotFoundError, ValidationError } from "./errors";
import { decryptBufferAtRest, encryptBufferAtRest } from "./crypto";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (8.3, A-07)

export type AllowedMime = "application/pdf" | "image/jpeg" | "image/png";

/**
 * Pemeriksaan magic-byte MIME sebenarnya (8.3, T-21) - tidak percaya ekstensi nama file.
 */
export function detectMimeFromMagicBytes(buf: Buffer): AllowedMime | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  if (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
}

export interface StoredFileMeta {
  namaAsli: string;
  storageRelativePath: string;
  mime: AllowedMime;
  ukuran: number;
  checksum: string;
  encryptedAtRest: boolean;
}

export async function saveUploadedBuffer(options: {
  buffer: Buffer;
  originalName: string;
  encryptAtRest?: boolean;
}): Promise<StoredFileMeta> {
  if (options.buffer.length === 0) {
    throw new ValidationError("Berkas kosong tidak diizinkan");
  }
  if (options.buffer.length > MAX_FILE_BYTES) {
    throw new ValidationError("Ukuran berkas melebihi batas maksimal 10 MB");
  }

  const detectedMime = detectMimeFromMagicBytes(options.buffer);
  if (!detectedMime) {
    throw new ValidationError(
      "Jenis berkas tidak diizinkan (hanya PDF, JPG, atau PNG valid sesuai isi file)"
    );
  }

  const checksum = crypto
    .createHash("sha256")
    .update(options.buffer)
    .digest("hex");

  const ext =
    detectedMime === "application/pdf"
      ? ".pdf"
      : detectedMime === "image/jpeg"
        ? ".jpg"
        : ".png";

  const now = new Date();
  const subdir = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const randomName = `${crypto.randomUUID()}${ext}${options.encryptAtRest ? ".enc" : ""}`;
  const relativePath = path.posix.join(subdir, randomName);
  const fullPath = path.join(env.uploadStorageDir, subdir, randomName);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  const payload = options.encryptAtRest
    ? encryptBufferAtRest(options.buffer)
    : options.buffer;
  await fs.writeFile(fullPath, payload);

  const safeOriginal = path.basename(options.originalName).replace(/[^\w.\- ]+/g, "_");

  return {
    namaAsli: safeOriginal || `dokumen${ext}`,
    storageRelativePath: relativePath,
    mime: detectedMime,
    ukuran: options.buffer.length,
    checksum,
    encryptedAtRest: Boolean(options.encryptAtRest),
  };
}

export async function readStoredFileBuffer(
  relativePath: string,
  encryptedAtRest: boolean
): Promise<Buffer> {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.resolve(env.uploadStorageDir, normalized);
  const baseDir = env.uploadStorageDir.endsWith(path.sep)
    ? env.uploadStorageDir
    : `${env.uploadStorageDir}${path.sep}`;
  if (!fullPath.startsWith(baseDir)) {
    throw new ValidationError("Path berkas tidak valid");
  }
  try {
    const raw = await fs.readFile(fullPath);
    return encryptedAtRest ? decryptBufferAtRest(raw) : raw;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      throw new NotFoundError("Berkas fisik tidak ditemukan di penyimpanan");
    }
    throw err;
  }
}
