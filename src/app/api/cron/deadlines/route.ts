import crypto from "node:crypto";
import { withTx } from "@/db/pool";
import { evaluateDeadlinesIdempotent } from "@/lib/deadline";
import { env } from "@/lib/env";
import { UnauthorizedError } from "@/lib/errors";
import { ok, withApiHandler } from "@/lib/http";

function verifyCronSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const h1 = crypto.createHash("sha256").update(provided).digest();
  const h2 = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

export const POST = withApiHandler(async (req) => {
  const secret = req.headers.get("x-cron-secret");
  if (!verifyCronSecret(secret, env.cronSecret)) {
    throw new UnauthorizedError("Cron secret tidak valid");
  }
  const result = await withTx({ role: "SYSTEM" }, async (client) => {
    return evaluateDeadlinesIdempotent(client);
  });
  return ok(result);
});
