import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "sipjaki_session";

function getMiddlewareSecret(): Uint8Array | null {
  const val = process.env.SESSION_SECRET;
  const isPlaceholder = Boolean(val && (val.startsWith("ganti_dengan_") || /^<.*>$/.test(val.trim())));
  if (!val || val.length < 32 || (process.env.NODE_ENV === "production" && isPlaceholder)) {
    if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
      return new TextEncoder().encode("sipjaki_pamekasan_dev_session_secret_key_2026_secure");
    }
    return null;
  }
  return new TextEncoder().encode(val);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!rawToken) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const secret = getMiddlewareSecret();
  if (!secret) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  try {
    const { payload } = await jwtVerify(rawToken, secret, {
      algorithms: ["HS256"],
    });
    const role = payload.role;
    if (pathname.startsWith("/admin") && role !== "ADMIN_DINAS") {
      return NextResponse.redirect(
        new URL(role === "PUBLIK" ? "/portal" : "/login", req.url)
      );
    }
    if (pathname.startsWith("/portal") && role !== "PUBLIK") {
      return NextResponse.redirect(
        new URL(role === "ADMIN_DINAS" ? "/admin" : "/login", req.url)
      );
    }
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/login", req.url));
  }
}

export const config = {
  matcher: ["/admin/:path*", "/portal/:path*"],
};
