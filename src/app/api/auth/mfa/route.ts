import bcrypt from "bcryptjs";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { generateTotpSecret, requireAdmin, verifyTotpCode } from "@/lib/auth";
import { UnauthorizedError, ValidationError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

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

  if (body.action === "SETUP") {
    const generated = generateTotpSecret(session.email);
    return ok(generated);
  }

  const petugasId = getPetugasIdFromReq(req, body);

  if (body.action === "ENABLE") {
    if (!body.secret || !body.code || !verifyTotpCode(body.secret, body.code)) {
      throw new ValidationError("Kode TOTP tidak cocok dengan secret");
    }
    await withTx({ role: "ADMIN_DINAS", userId: session.userId }, async (client) => {
      await client.query(
        "UPDATE users SET mfa_secret = $1, updated_at = NOW(), updated_by = $2 WHERE id = $2",
        [body.secret, session.userId]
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
    });
    return ok({ mfaEnabled: true });
  }

  if (!body.current_password) {
    throw new UnauthorizedError("Kata sandi saat ini wajib diisi untuk menonaktifkan MFA");
  }

  await withTx({ role: "ADMIN_DINAS", userId: session.userId }, async (client) => {
    const cur = await client.query<{ password_hash: string; mfa_secret: string | null }>(
      "SELECT password_hash, mfa_secret FROM users WHERE id = $1 AND deleted_at IS NULL",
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
      if (!body.code || !verifyTotpCode(cur.rows[0].mfa_secret, body.code)) {
        throw new ValidationError("Kode TOTP aktif wajib diisi dengan benar untuk menonaktifkan MFA");
      }
    }

    await client.query(
      "UPDATE users SET mfa_secret = NULL, session_version = session_version + 1, updated_at = NOW(), updated_by = $1 WHERE id = $1",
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
  });
  return ok({ mfaEnabled: false });
});
