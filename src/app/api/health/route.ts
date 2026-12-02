import { getPool } from "@/db/pool";
import { ok, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async () => {
  await getPool().query("SELECT 1");
  return ok({ status: "ok", timezone: "Asia/Jakarta" });
});
