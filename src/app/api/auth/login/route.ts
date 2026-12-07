import { NextResponse } from "next/server";
import { attachSessionCookies } from "@/lib/auth";
import { generateRandomToken } from "@/lib/crypto";
import { parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { loginUser } from "@/services/auth.service";

export const POST = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`login:${ip}`, 30, 15 * 60 * 1000);
  const body = await parseJson(req);
  const result = await loginUser(body, ip);

  const csrfToken = generateRandomToken(16);
  const res = NextResponse.json({ data: { user: result.user, csrfToken } });
  return attachSessionCookies(res, req, result.sessionToken, csrfToken);
});
