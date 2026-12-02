import { ok, parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { registerRekanan } from "@/services/auth.service";

export const POST = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  const body = await parseJson(req);
  const res = await registerRekanan(body, ip);
  return ok(res, 201);
});
