import { withTx } from "@/db/pool";
import { extractSessionFromRequest } from "@/lib/auth";
import { ok, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  const session = await extractSessionFromRequest(req);
  let mfa_enabled = false;
  if (session?.role === "ADMIN_DINAS" && session.userId) {
    mfa_enabled = await withTx(
      { role: session.role, userId: session.userId, pemohonId: session.pemohonId },
      async (client) => {
        const res = await client.query<{ mfa_enabled: boolean }>(
          "SELECT (mfa_secret IS NOT NULL) AS mfa_enabled FROM users WHERE id = $1 AND deleted_at IS NULL",
          [session.userId]
        );
        return Boolean(res.rows[0]?.mfa_enabled);
      }
    );
  }
  return ok({ session, mfa_enabled });
});
