import { generateCaptchaChallenge } from "@/lib/captcha";
import { ok, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export const GET = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`captcha:${ip}`, 60, 15 * 60 * 1000);
  const modeParam = new URL(req.url).searchParams.get("mode");
  const mode = modeParam === "image" ? "image" : "math";
  return ok(generateCaptchaChallenge(mode));
});
