import { NextResponse } from "next/server";
import { assertCsrfIfCookieAuth } from "./auth";
import { toErrorResponse, ValidationError } from "./errors";
import { getClientIp } from "./rate-limit";
import { uuidSchema } from "./validation";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export async function parseJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    throw new ValidationError(
      "Content-Type harus application/json (mencegah JSON-CSRF via form)"
    );
  }
  try {
    return (await req.json()) as T;
  } catch {
    throw new ValidationError("Body JSON tidak valid");
  }
}

export function getPetugasIdFromReq(
  req: Request,
  body?: { petugas_id?: string | null }
): string | null {
  const raw = req.headers.get("x-petugas-id")?.trim() || body?.petugas_id?.trim() || null;
  if (!raw) return null;
  const parsed = uuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError("petugas_id harus berupa UUID yang valid");
  }
  return parsed.data;
}

export function withApiHandler(
  handler: (req: Request, ctx: { ip: string }) => Promise<NextResponse>
) {
  return async (req: Request): Promise<NextResponse> => {
    try {
      assertCsrfIfCookieAuth(req);
      const ip = getClientIp(req);
      return await handler(req, { ip });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

export function withParamApiHandler<P extends Record<string, string>>(
  handler: (
    req: Request,
    ctx: { ip: string; params: P }
  ) => Promise<NextResponse>
) {
  return async (
    req: Request,
    context: { params: Promise<P> }
  ): Promise<NextResponse> => {
    try {
      assertCsrfIfCookieAuth(req);
      const ip = getClientIp(req);
      const params = await context.params;
      for (const [key, val] of Object.entries(params)) {
        if (key === "id" || key.endsWith("Id")) {
          uuidSchema.parse(val);
        }
      }
      return await handler(req, { ip, params });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}
