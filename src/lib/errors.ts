import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Autentikasi diperlukan") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Anda tidak memiliki izin untuk aksi ini") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Data tidak ditemukan") {
    super(404, "NOT_FOUND", message);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(400, "VALIDATION_ERROR", message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, "CONFLICT", message);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = "Terlalu banyak permintaan, coba lagi nanti") {
    super(429, "TOO_MANY_REQUESTS", message);
  }
}

export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Input tidak valid",
          details: err.flatten(),
        },
      },
      { status: 400 }
    );
  }

  const pgErr = err as { code?: string; message?: string; detail?: string };
  if (pgErr?.code === "23505") {
    return NextResponse.json(
      {
        error: {
          code: "DUPLICATE_ENTRY",
          message: "Data duplikat melanggar aturan keunikan sistem",
        },
      },
      { status: 409 }
    );
  }
  if (pgErr?.code === "23503") {
    return NextResponse.json(
      {
        error: {
          code: "FOREIGN_KEY_ERROR",
          message: "Referensi data tidak ditemukan atau masih digunakan",
        },
      },
      { status: 400 }
    );
  }
  if (pgErr?.code === "23514") {
    return NextResponse.json(
      {
        error: {
          code: "INVARIANT_VIOLATION",
          message: "Data melanggar aturan bisnis/invarian database",
        },
      },
      { status: 400 }
    );
  }
  if (pgErr?.code === "22007" || pgErr?.code === "22008" || pgErr?.code === "22001" || pgErr?.code === "22P02") {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Format atau panjang nilai input tidak valid",
        },
      },
      { status: 400 }
    );
  }
  if (pgErr?.code === "42501") {
    return NextResponse.json(
      {
        error: {
          code: "RLS_FORBIDDEN",
          message: "Akses ditolak oleh kebijakan isolasi data",
        },
      },
      { status: 403 }
    );
  }

  console.error("[API ERROR]", err);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Terjadi kesalahan internal server",
      },
    },
    { status: 500 }
  );
}
