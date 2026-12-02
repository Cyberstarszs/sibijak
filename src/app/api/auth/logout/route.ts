import { NextResponse } from "next/server";
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  revokeTokenFromRequest,
} from "@/lib/auth";
import { withApiHandler } from "@/lib/http";

export const POST = withApiHandler(async (req) => {
  await revokeTokenFromRequest(req);
  const res = NextResponse.json({ data: { loggedOut: true } });
  res.cookies.delete(SESSION_COOKIE_NAME);
  res.cookies.delete(CSRF_COOKIE_NAME);
  return res;
});
