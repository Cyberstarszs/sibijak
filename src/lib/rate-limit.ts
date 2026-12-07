import { env } from "./env";
import { TooManyRequestsError } from "./errors";

interface RateBucket {
  timestamps: number[];
}

declare global {
  // eslint-disable-next-line no-var
  var __sipjakiRateBuckets: Map<string, RateBucket> | undefined;
}

function getBuckets(): Map<string, RateBucket> {
  if (!globalThis.__sipjakiRateBuckets) {
    globalThis.__sipjakiRateBuckets = new Map();
  }
  return globalThis.__sipjakiRateBuckets;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): void {
  const now = Date.now();
  const buckets = getBuckets();
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
  if (bucket.timestamps.length >= maxRequests) {
    throw new TooManyRequestsError(
      `Batas ${maxRequests} permintaan per jendela waktu terlampaui`
    );
  }
  bucket.timestamps.push(now);
  buckets.set(key, bucket);

  // Hapus bucket kedaluwarsa saat ukuran map membesar agar memori tetap terkendali
  if (buckets.size > 5000) {
    for (const [bKey, bVal] of buckets) {
      if (bVal.timestamps.every((ts) => now - ts >= windowMs)) {
        buckets.delete(bKey);
      }
    }
    if (buckets.size > 5000) {
      let pruned = 0;
      for (const bKey of buckets.keys()) {
        buckets.delete(bKey);
        if (++pruned >= 1000) break;
      }
    }
  }
}

export function resetRateLimitsForTest(): void {
  getBuckets().clear();
}

/**
 * Mengambil IP klien secara aman. Header X-Forwarded-For / X-Real-IP hanya dipercaya
 * bila TRUST_PROXY=true (mencegah bypass rate-limit lewat rotasi header, hunt-brute-force).
 */
import crypto from "node:crypto";

export function getClientIp(req: Request): string {
  if (env.trustProxy) {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) {
      const parts = forwarded
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        return parts[parts.length - 1];
      }
    }
    const realIp = req.headers.get("x-real-ip");
    if (realIp) return realIp.trim();
  }
  const ua = req.headers.get("user-agent")?.trim() ?? "unknown";
  const uaHash = crypto.createHash("sha256").update(ua).digest("hex").slice(0, 16);
  return `direct:${uaHash}`;
}
