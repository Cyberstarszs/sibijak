import { extractSessionFromRequest } from "@/lib/auth";
import { ok, withApiHandler } from "@/lib/http";

export const GET = withApiHandler(async (req) => {
  const session = await extractSessionFromRequest(req);
  return ok({ session });
});
