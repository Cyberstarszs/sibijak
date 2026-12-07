import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import {
  attachSessionCookies,
  decodeStoredMfaSecret,
  requireAdmin,
  signSessionToken,
  verifyTotpCodeWithStep,
} from "@/lib/auth";
import { generateRandomToken } from "@/lib/crypto";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(10, "Kata sandi baru admin minimal 10 karakter").max(128).optional(),
  new_email: z.string().email().optional(),
  reset_mfa: z.boolean().default(false),
  totp_code: z.string().optional(),
  petugas_id: z.string().uuid().optional(),
}).refine(
  (b) => Boolean(b.new_password || b.new_email || b.reset_mfa),
  "Minimal satu perubahan kredensial (kata sandi, email, atau reset MFA) wajib diisi"
);

/**
 * FR-AUT-06: Serah terima jabatan akun ADMIN_DINAS (ganti kredensial & email pemulihan).
 */
export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  checkRateLimit(`cred:${session.userId}`, 5, 15 * 60 * 1000);
  const body = schema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const result = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query<{
        email: string;
        password_hash: string;
        mfa_secret: string | null;
        last_totp_step: string | null;
      }>(
        "SELECT email, password_hash, mfa_secret, last_totp_step FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [session.userId]
      );
      if (cur.rowCount === 0) throw new UnauthorizedError("Akun tidak ditemukan");

      const valid = await bcrypt.compare(
        body.current_password,
        cur.rows[0].password_hash
      );
      if (!valid) throw new UnauthorizedError("Kata sandi saat ini salah");

      if (body.reset_mfa && cur.rows[0].mfa_secret) {
        const secretBase32 = decodeStoredMfaSecret(cur.rows[0].mfa_secret);
        const totpCheck = body.totp_code ? verifyTotpCodeWithStep(secretBase32, body.totp_code) : { valid: false as const, step: 0 };
        if (!totpCheck.valid || totpCheck.step === null) {
          throw new ValidationError(
            "Kode TOTP aktif wajib diisi dengan benar untuk mereset MFA"
          );
        }
        if (cur.rows[0].last_totp_step !== null && totpCheck.step <= Number(cur.rows[0].last_totp_step)) {
          throw new ValidationError("Kode TOTP sudah pernah digunakan. Tunggu kode berikutnya.");
        }
      }

      const nextHash = body.new_password
        ? await bcrypt.hash(body.new_password, 10)
        : cur.rows[0].password_hash;

      const updRes = await client.query<{ session_version: number }>(
        `UPDATE users
         SET email = COALESCE($1, email),
             password_hash = $2,
             mfa_secret = CASE WHEN $3 THEN NULL ELSE mfa_secret END,
             pending_mfa_secret_encrypted = CASE WHEN $3 THEN NULL ELSE pending_mfa_secret_encrypted END,
             pending_mfa_expires_at = CASE WHEN $3 THEN NULL ELSE pending_mfa_expires_at END,
             last_totp_step = CASE WHEN $3 THEN NULL ELSE last_totp_step END,
             session_version = session_version + 1,
             updated_at = NOW(),
             updated_by = $4,
             version = version + 1
         WHERE id = $4
         RETURNING session_version`,
        [body.new_email?.toLowerCase() ?? null, nextHash, body.reset_mfa, session.userId]
      );

      await client.query(
        `UPDATE auth_tokens
         SET used_at = NOW()
         WHERE user_id = $1 AND jenis = 'RESET_PASSWORD' AND used_at IS NULL`,
        [session.userId]
      );

      await writeAuditLog(client, {
        aktorTipe: "ADMIN_DINAS",
        userId: session.userId,
        petugasId,
        aksi: "SERAH_TERIMA_KREDENSIAL_ADMIN",
        entitas: "users",
        entitasId: session.userId,
        nilaiLama: { email: cur.rows[0].email },
        nilaiBaru: {
          email: body.new_email?.toLowerCase() ?? cur.rows[0].email,
          mfa_reset: body.reset_mfa,
        },
        ip,
      });

      return {
        email: body.new_email?.toLowerCase() ?? cur.rows[0].email,
        sessionVersion: updRes.rows[0].session_version,
      };
    }
  );

  const sessionToken = await signSessionToken({
    userId: session.userId,
    role: "ADMIN_DINAS",
    sessionVersion: result.sessionVersion,
  });
  const csrfToken = generateRandomToken(16);
  const res = NextResponse.json({ data: { email: result.email } });
  return attachSessionCookies(res, req, sessionToken, csrfToken);
});
