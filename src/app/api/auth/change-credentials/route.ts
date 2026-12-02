import bcrypt from "bcryptjs";
import { z } from "zod";
import { withTx } from "@/db/pool";
import { writeAuditLog } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { UnauthorizedError } from "@/lib/errors";
import { getPetugasIdFromReq, ok, parseJson, withApiHandler } from "@/lib/http";

const schema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(10, "Kata sandi baru admin minimal 10 karakter").optional(),
  new_email: z.string().email().optional(),
  reset_mfa: z.boolean().default(false),
  petugas_id: z.string().uuid().optional(),
});

/**
 * FR-AUT-06: Serah terima jabatan akun ADMIN_DINAS (ganti kredensial & email pemulihan).
 */
export const POST = withApiHandler(async (req, { ip }) => {
  const session = await requireAdmin(req);
  const body = schema.parse(await parseJson(req));
  const petugasId = getPetugasIdFromReq(req, body);

  const result = await withTx(
    { role: "ADMIN_DINAS", userId: session.userId },
    async (client) => {
      const cur = await client.query<{ email: string; password_hash: string }>(
        "SELECT email, password_hash FROM users WHERE id = $1 AND deleted_at IS NULL",
        [session.userId]
      );
      if (cur.rowCount === 0) throw new UnauthorizedError("Akun tidak ditemukan");

      const valid = await bcrypt.compare(
        body.current_password,
        cur.rows[0].password_hash
      );
      if (!valid) throw new UnauthorizedError("Kata sandi saat ini salah");

      const nextHash = body.new_password
        ? await bcrypt.hash(body.new_password, 10)
        : cur.rows[0].password_hash;

      await client.query(
        `UPDATE users
         SET email = COALESCE($1, email),
             password_hash = $2,
             mfa_secret = CASE WHEN $3 THEN NULL ELSE mfa_secret END,
             session_version = session_version + 1,
             updated_at = NOW(),
             updated_by = $4,
             version = version + 1
         WHERE id = $4`,
        [body.new_email?.toLowerCase() ?? null, nextHash, body.reset_mfa, session.userId]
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

      return { email: body.new_email?.toLowerCase() ?? cur.rows[0].email };
    }
  );

  return ok(result);
});
