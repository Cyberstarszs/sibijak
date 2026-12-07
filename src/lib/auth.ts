import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import * as OTPAuth from "otpauth";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { env } from "./env";
import { decryptSensitive, hashToken } from "./crypto";
import { withTx } from "@/db/pool";
import { ForbiddenError, UnauthorizedError } from "./errors";

export const SESSION_COOKIE_NAME = "sipjaki_session";
export const CSRF_COOKIE_NAME = "sipjaki_csrf";

export function attachSessionCookies(
  res: NextResponse,
  req: Request,
  sessionToken: string,
  csrfToken: string,
  maxAgeSeconds = 60 * 60 * 12
): NextResponse {
  const protoHeader = env.trustProxy
    ? req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase()
    : null;
  const isHttps =
    process.env.NODE_ENV === "production" ||
    protoHeader === "https" ||
    new URL(req.url).protocol === "https:";

  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
  res.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
  return res;
}

export interface SessionPayload {
  userId: string;
  role: "ADMIN_DINAS" | "PUBLIK";
  pemohonId: string | null;
  statusAkun: string;
  statusVerifikasiPemohon: string | null;
  email: string;
  jti: string;
  expMs: number;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(env.sessionSecret);
}

export async function signSessionToken(payload: {
  userId: string;
  role: "ADMIN_DINAS" | "PUBLIK";
  sessionVersion: number;
}): Promise<string> {
  const jti = crypto.randomUUID();
  return new SignJWT({
    userId: payload.userId,
    role: payload.role,
    sv: payload.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<{
  userId: string;
  role: "ADMIN_DINAS" | "PUBLIK";
  sessionVersion: number;
  jti: string;
  expMs: number;
} | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.userId === "string" &&
      (payload.role === "ADMIN_DINAS" || payload.role === "PUBLIK") &&
      typeof payload.sv === "number" &&
      typeof payload.jti === "string" &&
      typeof payload.exp === "number"
    ) {
      return {
        userId: payload.userId,
        role: payload.role,
        sessionVersion: payload.sv,
        jti: payload.jti,
        expMs: payload.exp * 1000,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function extractRawTokenFromRequest(req: Request): string | undefined {
  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`)
  );
  if (match) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return undefined;
    }
  }
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  return undefined;
}

export async function extractSessionFromRequest(
  req?: Request
): Promise<SessionPayload | null> {
  let token: string | undefined;

  if (req) {
    token = extractRawTokenFromRequest(req);
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!token) return null;
  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const jtiHash = hashToken(decoded.jti);

  return withTx(
    { role: "SYSTEM", userId: decoded.userId },
    async (client) => {
      const revoked = await client.query(
        "SELECT 1 FROM revoked_tokens WHERE jti_hash = $1",
        [jtiHash]
      );
      if (revoked.rowCount && revoked.rowCount > 0) {
        return null;
      }

      const res = await client.query<{
        id: string;
        role: "ADMIN_DINAS" | "PUBLIK";
        email: string;
        status_akun: string;
        session_version: number;
        pemohon_id: string | null;
        status_verifikasi: string | null;
      }>(
        `SELECT u.id, u.role, u.email, u.status_akun, u.session_version,
                p.id AS pemohon_id, p.status_verifikasi
         FROM users u
         LEFT JOIN pemohon p ON p.user_id = u.id AND p.deleted_at IS NULL
         WHERE u.id = $1 AND u.deleted_at IS NULL`,
        [decoded.userId]
      );
      if (res.rowCount === 0) return null;
      const row = res.rows[0];
      if (row.status_akun === "NONAKTIF") return null;
      if (row.session_version !== decoded.sessionVersion) return null;

      return {
        userId: row.id,
        role: row.role,
        pemohonId: row.pemohon_id,
        statusAkun: row.status_akun,
        statusVerifikasiPemohon: row.status_verifikasi,
        email: row.email,
        jti: decoded.jti,
        expMs: decoded.expMs,
      };
    }
  );
}

export async function revokeTokenFromRequest(req: Request): Promise<void> {
  const token = extractRawTokenFromRequest(req);
  if (!token) return;
  const decoded = await verifySessionToken(token);
  if (!decoded) return;
  const jtiHash = hashToken(decoded.jti);
  await withTx({ role: "SYSTEM" }, async (client) => {
    await client.query(
      `INSERT INTO revoked_tokens (jti_hash, expires_at)
       VALUES ($1, $2)
       ON CONFLICT (jti_hash) DO NOTHING`,
      [jtiHash, new Date(decoded.expMs)]
    );
  });
}

const CSRF_EXEMPT_PUBLIC_AUTH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register-rekanan",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
]);

export function assertCsrfIfCookieAuth(req: Request): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }
  const pathname = new URL(req.url).pathname;
  if (CSRF_EXEMPT_PUBLIC_AUTH_PATHS.has(pathname)) {
    return;
  }
  const cookieHeader = req.headers.get("cookie") ?? "";
  const hasSessionCookie = new RegExp(
    `(?:^|;\\s*)${SESSION_COOKIE_NAME}=`
  ).test(cookieHeader);
  if (!hasSessionCookie) return;

  const origin = req.headers.get("origin");
  const expectedHost = req.headers.get("host") || new URL(req.url).host;
  if (origin && origin !== "null") {
    try {
      if (new URL(origin).host !== expectedHost) {
        throw new ForbiddenError("Origin permintaan tidak sesuai");
      }
    } catch (err) {
      if (err instanceof ForbiddenError) throw err;
      throw new ForbiddenError("Origin permintaan tidak valid");
    }
  }

  const csrfHeader = req.headers.get("x-csrf-token");
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${CSRF_COOKIE_NAME}=([^;]+)`)
  );
  let csrfCookie: string | null = null;
  if (match) {
    try {
      csrfCookie = decodeURIComponent(match[1]);
    } catch {
      throw new ForbiddenError("Token CSRF tidak valid");
    }
  }
  if (!csrfCookie || !csrfHeader) {
    throw new ForbiddenError("Token CSRF tidak valid atau tidak disertakan");
  }
  const bufA = Buffer.from(csrfHeader, "utf8");
  const bufB = Buffer.from(csrfCookie, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    throw new ForbiddenError("Token CSRF tidak valid atau tidak disertakan");
  }
}

export async function requireAuth(req: Request): Promise<SessionPayload> {
  const session = await extractSessionFromRequest(req);
  if (!session) {
    throw new UnauthorizedError("Sesi tidak ditemukan atau sudah kedaluwarsa");
  }
  if (session.statusAkun === "BELUM_VERIFIKASI_KONTAK") {
    throw new ForbiddenError("Silakan verifikasi email/kontak Anda terlebih dahulu");
  }
  return session;
}

export async function requireAdmin(req: Request): Promise<SessionPayload> {
  const session = await requireAuth(req);
  if (session.role !== "ADMIN_DINAS") {
    throw new ForbiddenError("Hanya Admin Dinas yang diizinkan");
  }
  return session;
}

export async function requireVerifiedPublik(req: Request): Promise<SessionPayload> {
  const session = await requireAuth(req);
  if (session.role !== "PUBLIK" || !session.pemohonId) {
    throw new ForbiddenError("Akses khusus pengguna Publik terdaftar");
  }
  if (session.statusVerifikasiPemohon !== "TERVERIFIKASI") {
    throw new ForbiddenError(
      `Akun belum terverifikasi (status saat ini: ${session.statusVerifikasiPemohon ?? "BELUM_LENGKAP"})`
    );
  }
  return session;
}

export async function requireAdminOrVerifiedPublik(
  req: Request
): Promise<SessionPayload> {
  const session = await requireAuth(req);
  if (session.role === "ADMIN_DINAS") {
    return session;
  }
  if (session.statusVerifikasiPemohon !== "TERVERIFIKASI" || !session.pemohonId) {
    throw new ForbiddenError("Akun publik belum terverifikasi");
  }
  return session;
}

export function generateTotpSecret(email: string): {
  secretBase32: string;
  otpauthUri: string;
} {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: "SIBIJAK Pamekasan",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  return {
    secretBase32: secret.base32,
    otpauthUri: totp.toString(),
  };
}

export function decodeStoredMfaSecret(stored: string): string {
  if (stored.includes(":")) {
    return decryptSensitive(stored);
  }
  return stored;
}

export function verifyTotpCodeWithStep(
  secretBase32: string,
  code: string
): { valid: boolean; step: number | null } {
  try {
    const totp = new OTPAuth.TOTP({
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    const nowSec = Math.floor(Date.now() / 1000);
    const delta = totp.validate({ token: code.trim(), window: 1, timestamp: nowSec * 1000 });
    if (delta === null) {
      return { valid: false, step: null };
    }
    const step = Math.floor(nowSec / 30) + delta;
    return { valid: true, step };
  } catch {
    return { valid: false, step: null };
  }
}

export function verifyTotpCode(secretBase32: string, code: string): boolean {
  return verifyTotpCodeWithStep(secretBase32, code).valid;
}
