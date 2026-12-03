import { NextResponse } from "next/server";
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { generateRandomToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { parseJson, withApiHandler } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { loginUser } from "@/services/auth.service";

export const POST = withApiHandler(async (req, { ip }) => {
  checkRateLimit(`login:${ip}`, 30, 15 * 60 * 1000);
  const body = await parseJson(req);
  const result = await loginUser(body, ip);

  const csrfToken = generateRandomToken(16);
  const protoHeader = env.trustProxy
    ? req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase()
    : null;
  const isHttps =
    process.env.NODE_ENV === "production" ||
    protoHeader === "https" ||
    new URL(req.url).protocol === "https:";

  const res = NextResponse.json({ data: { user: result.user, csrfToken } });
  res.cookies.set(SESSION_COOKIE_NAME, result.sessionToken, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  res.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
});
