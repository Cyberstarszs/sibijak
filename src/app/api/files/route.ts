import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { withTx } from "@/db/pool";
import { requireAdminOrVerifiedPublik } from "@/lib/auth";
import { env } from "@/lib/env";
import { ValidationError } from "@/lib/errors";
import { ok, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { saveUploadedBuffer } from "@/lib/storage";

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdminOrVerifiedPublik(req);
  checkRateLimit(`upload:${session.userId}:${ip}`, 30, 15 * 60 * 1000);
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    throw new ValidationError("Permintaan harus berupa multipart/form-data yang valid");
  }
  const fileEntry = formData.get("file");
  const sensitiveKtp = formData.get("sensitive") === "true";

  if (!(fileEntry instanceof File)) {
    throw new ValidationError("Field 'file' wajib berupa berkas unggahan");
  }
  if (fileEntry.size === 0) {
    throw new ValidationError("Berkas kosong tidak diizinkan");
  }
  if (fileEntry.size > 10 * 1024 * 1024) {
    throw new ValidationError("Ukuran berkas melebihi batas maksimal 10 MB");
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const stored = await saveUploadedBuffer({
    buffer,
    originalName: fileEntry.name,
    encryptAtRest: sensitiveKtp,
  });

  const fileId = crypto.randomUUID();
  let saved;
  try {
    saved = await withTx(
      {
        role: session.role,
        userId: session.userId,
        pemohonId: session.pemohonId,
      },
      async (client) => {
        await client.query(
          `INSERT INTO file (
             id, nama_asli, path, mime, ukuran, checksum, pemilik_id,
             encrypted_at_rest, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            fileId,
            stored.namaAsli,
            stored.storageRelativePath,
            stored.mime,
            stored.ukuran,
            stored.checksum,
            session.userId,
            stored.encryptedAtRest,
            session.userId,
          ]
        );
        return {
          id: fileId,
          nama_asli: stored.namaAsli,
          mime: stored.mime,
          ukuran: stored.ukuran,
          checksum: stored.checksum,
        };
      }
    );
  } catch (err) {
    await fs
      .unlink(path.resolve(env.uploadStorageDir, stored.storageRelativePath))
      .catch(() => {});
    throw err;
  }

  return ok(saved, 201);
});
