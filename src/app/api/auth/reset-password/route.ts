import bcrypt from "bcryptjs";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { hashToken } from "@/lib/crypto";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { ok, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

export const POST = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`reset-password:${ip}`, 10, 15 * 60 * 1000);
  const { token, newPassword } = schema.parse(await parseJson(req));
  const tokenHash = hashToken(token);

  await withTx({ role: "SYSTEM" }, async (client) => {
    const consumed = await client.query<{ user_id: string }>(
      `UPDATE auth_tokens
       SET used_at = NOW()
       WHERE token_hash = $1
         AND jenis = 'RESET_PASSWORD'
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash]
    );
    if (consumed.rowCount === 0) {
      throw new ValidationError("Token reset tidak valid, sudah dipakai, atau kedaluwarsa");
    }
    const userId = consumed.rows[0].user_id;
    const userRow = await client.query<{ role: "ADMIN_DINAS" | "PUBLIK" }>(
      "SELECT role FROM users WHERE id = $1 AND deleted_at IS NULL AND status_akun <> 'NONAKTIF'",
      [userId]
    );
    if (userRow.rowCount === 0) {
      throw new NotFoundError("Akun pengguna tidak ditemukan atau sudah dinonaktifkan");
    }
    const userRole = userRow.rows[0].role;
    if (userRole === "ADMIN_DINAS" && newPassword.length < 10) {
      throw new ValidationError("Kata sandi baru Admin Dinas minimal 10 karakter");
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await client.query(
      `UPDATE auth_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND jenis = 'RESET_PASSWORD' AND used_at IS NULL`,
      [userId]
    );

    await client.query(
      `UPDATE users
       SET password_hash = $1,
           failed_attempts = 0,
           locked_until = NULL,
           session_version = session_version + 1,
           updated_at = NOW()
       WHERE id = $2`,
      [passwordHash, userId]
    );
    await writeAuditLog(client, {
      aktorTipe: userRole === "ADMIN_DINAS" ? "SYSTEM" : "PUBLIK",
      userId,
      aksi: "RESET_PASSWORD",
      entitas: "users",
      entitasId: userId,
      ip,
    });
  });

  return ok({ reset: true });
});
