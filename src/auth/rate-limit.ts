import { isIP } from "node:net";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}


const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
const KEY_MAX_LENGTH = 256;
let lastCleanupAt = 0;

function bucketKey(key: string): string {
  return key.slice(0, KEY_MAX_LENGTH);
}

function cleanup(now: number): void {
  if (buckets.size <= MAX_BUCKETS && now - lastCleanupAt < 30_000) return;
  lastCleanupAt = now;

  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }

  while (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next();
    if (oldest.done) break;
    buckets.delete(oldest.value);
  }
}

export function checkRateLimit(
  key: string,
  max = 10,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const limit = Math.max(1, Math.floor(max));
  const duration = Math.max(1, Math.floor(windowMs));
  const normalizedKey = bucketKey(key);
  cleanup(now);

  let bucket = buckets.get(normalizedKey);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + duration };
    buckets.set(normalizedKey, bucket);
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

export function clearRateLimit(key: string): void {
  buckets.delete(bucketKey(key));
}

function envTruthy(value: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((value || "").trim().toLowerCase());
}

function validIp(value: string | null | undefined): string | null {
  const candidate = value?.trim() || "";
  return candidate && isIP(candidate) ? candidate : null;
}

export interface RequestIpServer {
  requestIP?: (request: Request) => { address?: string } | null;
}


export function getClientRateLimitKey(
  request: Request,
  server?: RequestIpServer | null
): string {
  if (envTruthy(process.env.RATE_LIMIT_TRUST_PROXY)) {
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0];
    const proxyIp = validIp(forwarded) || validIp(request.headers.get("x-real-ip"));
    if (proxyIp) return `ip:${proxyIp}`;
  }

  const directIp = validIp(server?.requestIP?.(request)?.address);
  return directIp ? `ip:${directIp}` : "ip:unknown";
}

export function rateLimitResponse(
  result: RateLimitResult,
  message = "Too many requests"
): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 429,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
      "Retry-After": String(result.retryAfterSeconds),
    },
  });
}
