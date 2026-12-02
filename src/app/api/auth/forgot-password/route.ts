import { z } from "zod";
import { withTx } from "@/db/pool";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { ok, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({ email: z.string().email() });

export const POST = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`forgot:${ip}`, 5, 15 * 60 * 1000);
  const { email } = schema.parse(await parseJson(req));
  checkRateLimit(`forgot-email:${email.toLowerCase()}`, 3, 15 * 60 * 1000);

  const token = await withTx({ role: "SYSTEM" }, async (client) => {
    const res = await client.query<{ id: string }>(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND role IN ('ADMIN_DINAS', 'PUBLIK') AND status_akun = 'AKTIF' AND deleted_at IS NULL",
      [email]
    );
    if (res.rowCount === 0) return null;
    const raw = generateRandomToken(24);
    await client.query(
      `INSERT INTO auth_tokens (user_id, jenis, token_hash, expires_at)
       VALUES ($1, 'RESET_PASSWORD', $2, NOW() + INTERVAL '1 hour')`,
      [res.rows[0].id, hashToken(raw)]
    );
    return env.exposeDevTokens ? raw : "SENT";
  });

  return ok({
    message: "Jika email terdaftar, tautan reset kata sandi telah dikirim.",
    ...(token && token !== "SENT" ? { devResetToken: token } : {}),
  });
});
