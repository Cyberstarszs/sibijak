import { z } from "zod";
import { withTx } from "@/db/pool";
import { verifyAndConsumeCaptcha } from "@/lib/captcha";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { ValidationError } from "@/lib/errors";
import { ok, parseJson, withApiHandler } from "@/lib/http";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().email(),
  captchaToken: z.string().optional(),
  hpTrap: z.string().optional(),
});

export const POST = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`forgot:${ip}`, 5, 15 * 60 * 1000);
  const { email, captchaToken, hpTrap } = schema.parse(await parseJson(req));
  if (hpTrap && hpTrap.trim().length > 0) {
    throw new ValidationError("Permintaan ditolak oleh verifikasi keamanan");
  }

  const token = await withTx({ role: "SYSTEM" }, async (client) => {
    await verifyAndConsumeCaptcha(client, captchaToken, env.captchaBypassDev, {
      requiredMode: "image",
    });
    checkRateLimit(`forgot-email:${email.toLowerCase()}`, 3, 15 * 60 * 1000);

    const res = await client.query<{ id: string; email: string }>(
      "SELECT id, email FROM users WHERE LOWER(email) = LOWER($1) AND role IN ('ADMIN_DINAS', 'PUBLIK') AND status_akun = 'AKTIF' AND deleted_at IS NULL",
      [email]
    );
    if (res.rowCount === 0) return null;
    const raw = generateRandomToken(24);
    await client.query(
      `UPDATE auth_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND jenis = 'RESET_PASSWORD' AND used_at IS NULL`,
      [res.rows[0].id]
    );
    await client.query(
      `INSERT INTO auth_tokens (user_id, jenis, token_hash, expires_at)
       VALUES ($1, 'RESET_PASSWORD', $2, NOW() + INTERVAL '1 hour')`,
      [res.rows[0].id, hashToken(raw)]
    );
    return { targetEmail: res.rows[0].email, raw };
  });

  if (token && !env.exposeDevTokens) {
    try {
      const mailRes = await sendPasswordResetEmail({
        to: token.targetEmail,
        resetToken: token.raw,
      });
      if (!mailRes.sent) {
        console.warn("[mailer] Email reset sandi tidak terkirim:", mailRes.reason);
      }
    } catch (err) {
      console.error("[mailer] Gagal mengirim email reset sandi:", err);
    }
  }

  return ok({
    message: "Jika email terdaftar, tautan reset kata sandi telah dikirim.",
    ...(token && env.exposeDevTokens ? { devResetToken: token.raw } : {}),
  });
});
