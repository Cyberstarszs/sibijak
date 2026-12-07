import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import {
  attachSessionCookies,
  decodeStoredMfaSecret,
  generateTotpSecret,
  requireAdmin,
  signSessionToken,
  verifyTotpCodeWithStep,
} from "@/lib/auth";
import { decryptSensitive, encryptSensitive, generateRandomToken } from "@/lib/crypto";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

async function buildRotatedMfaResponse(
  req: Request,
  userId: string,
  sessionVersion: number,
  mfaEnabled: boolean
): Promise<NextResponse> {
  const sessionToken = await signSessionToken({
    userId,
    role: "ADMIN_DINAS",
    sessionVersion,
  });
  const csrfToken = generateRandomToken(16);
  const res = NextResponse.json({ data: { mfaEnabled } });
  return attachSessionCookies(res, req, sessionToken, csrfToken);
}

const BASE32_RX = /^[A-Z2-7]+=*$/i;

export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  checkRateLimit(`mfa:${session.userId}`, 5, 15 * 60 * 1000);
  const body = z
    .object({
      action: z.enum(["SETUP", "ENABLE", "DISABLE"]),
      secret: z.string().optional(),
      code: z.string().optional(),
      current_password: z.string().optional(),
      petugas_id: z.string().uuid().optional(),
    })
    .parse(await parseJson(req));

  const petugasId = getPetugasIdFromReq(req, body);

  if (body.action === "SETUP") {
    const generated = generateTotpSecret(session.email);
    const pendingEncrypted = encryptSensitive(generated.secretBase32);

    await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
      const cur = await client.query<{ mfa_secret: string | null }>(
        "SELECT mfa_secret FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [session.userId]
      );
      if (cur.rowCount === 0) throw new UnauthorizedError("Akun tidak ditemukan");
      if (cur.rows[0].mfa_secret) {
        throw new ValidationError(
          "MFA sudah aktif pada akun ini; nonaktifkan terlebih dahulu sebelum membuat kunci baru"
        );
      }

      await client.query(
        `UPDATE users
         SET pending_mfa_secret_encrypted = $1,
             pending_mfa_expires_at = NOW() + INTERVAL '15 minutes',
             updated_at = NOW(),
             updated_by = $2
         WHERE id = $2 AND deleted_at IS NULL`,
        [pendingEncrypted, session.userId]
      );
    });

    return ok(generated);
  }

  if (body.action === "ENABLE") {
    if (!body.code || !/^\d{6}$/.test(body.code.trim())) {
      throw new ValidationError("Kode TOTP 6 digit wajib diisi");
    }
    if (body.secret && !BASE32_RX.test(body.secret.trim())) {
      throw new ValidationError("Format kunci MFA Base32 tidak valid");
    }
    if (!body.current_password) {
      throw new UnauthorizedError("Kata sandi saat ini wajib diisi untuk mengaktifkan MFA");
    }

    const nextSessionVersion = await withTx(
      { role: "ADMIN_DINAS", userId: session.userId },
      async (client) => {
      const cur = await client.query<{
        password_hash: string;
        mfa_secret: string | null;
        pending_mfa_secret_encrypted: string | null;
        pending_mfa_expires_at: Date | null;
      }>(
        `SELECT password_hash, mfa_secret, pending_mfa_secret_encrypted, pending_mfa_expires_at
         FROM users
         WHERE id = $1 AND deleted_at IS NULL
         FOR UPDATE`,
        [session.userId]
      );
      if (cur.rowCount === 0) throw new UnauthorizedError("Akun tidak ditemukan");
      const row = cur.rows[0];

      const validPass = await bcrypt.compare(body.current_password!, row.password_hash);
      if (!validPass) {
        throw new UnauthorizedError("Kata sandi saat ini salah");
      }
      if (row.mfa_secret) {
        throw new ValidationError("MFA sudah aktif; nonaktifkan terlebih dahulu sebelum mengganti kunci");
      }
      if (
        !row.pending_mfa_secret_encrypted ||
        !row.pending_mfa_expires_at ||
        new Date(row.pending_mfa_expires_at) <= new Date()
      ) {
        throw new ValidationError("Sesi setup MFA belum dibuat atau sudah kedaluwarsa, ulangi Buat Kunci Baru");
      }

      const pendingSecret = decryptSensitive(row.pending_mfa_secret_encrypted);
      if (body.secret && body.secret.trim() !== pendingSecret) {
        throw new ValidationError("Kunci MFA tidak cocok dengan sesi setup server");
      }

      const totpCheck = verifyTotpCodeWithStep(pendingSecret, body.code!);
      if (!totpCheck.valid || totpCheck.step === null) {
        throw new ValidationError("Kode TOTP tidak cocok dengan secret");
      }

      const encryptedSecret = encryptSensitive(pendingSecret);
      const updRes = await client.query<{ session_version: number }>(
        `UPDATE users
         SET mfa_secret = $1,
             pending_mfa_secret_encrypted = NULL,
             pending_mfa_expires_at = NULL,
             last_totp_step = $2,
             session_version = session_version + 1,
             updated_at = NOW(),
             updated_by = $3
         WHERE id = $3 AND deleted_at IS NULL
         RETURNING session_version`,
        [encryptedSecret, totpCheck.step, session.userId]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "ENABLE_ADMIN_MFA",
        entitas: "users",
        entitasId: session.userId,
        ip,
      });

      return updRes.rows[0].session_version;
    });

    return buildRotatedMfaResponse(req, session.userId, nextSessionVersion, true);
  }

  if (!body.current_password) {
    throw new UnauthorizedError("Kata sandi saat ini wajib diisi untuk menonaktifkan MFA");
  }

  const nextSessionVersion = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
    const cur = await client.query<{ password_hash: string; mfa_secret: string | null; last_totp_step: string | null }>(
      "SELECT password_hash, mfa_secret, last_totp_step FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
      [session.userId]
    );
    if (cur.rowCount === 0) {
      throw new UnauthorizedError("Akun tidak ditemukan");
    }
    const validPass = await bcrypt.compare(body.current_password!, cur.rows[0].password_hash);
    if (!validPass) {
      throw new UnauthorizedError("Kata sandi saat ini salah");
    }
    if (cur.rows[0].mfa_secret) {
      const secretBase32 = decodeStoredMfaSecret(cur.rows[0].mfa_secret);
      const totpCheck = body.code ? verifyTotpCodeWithStep(secretBase32, body.code) : { valid: false as const, step: 0 };
      if (!totpCheck.valid || totpCheck.step === null) {
        throw new ValidationError("Kode TOTP aktif wajib diisi dengan benar untuk menonaktifkan MFA");
      }
      if (cur.rows[0].last_totp_step !== null && totpCheck.step <= Number(cur.rows[0].last_totp_step)) {
        throw new ValidationError("Kode TOTP sudah pernah digunakan. Tunggu kode berikutnya.");
      }
    }

    const updRes = await client.query<{ session_version: number }>(
      `UPDATE users
       SET mfa_secret = NULL,
           pending_mfa_secret_encrypted = NULL,
           pending_mfa_expires_at = NULL,
           last_totp_step = NULL,
           session_version = session_version + 1,
           updated_at = NOW(),
           updated_by = $1
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING session_version`,
      [session.userId]
    );
    await writeAuditLog(client, {
      aktorTipe: "ADMIN_DINAS",
      userId: session.userId,
      petugasId,
      aksi: "DISABLE_ADMIN_MFA",
      entitas: "users",
      entitasId: session.userId,
      ip,
    });
    return updRes.rows[0].session_version;
  });
  return buildRotatedMfaResponse(req, session.userId, nextSessionVersion, false);
});
