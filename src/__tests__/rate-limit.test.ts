import { afterEach, describe, expect, test } from "bun:test";
import {
  checkRateLimit,
  clearRateLimit,
  getClientRateLimitKey,
} from "../auth/rate-limit";

describe("fixed-window rate limiter", () => {
  const keys: string[] = [];

  afterEach(() => {
    for (const key of keys) clearRateLimit(key);
    keys.length = 0;
  });

  test("allows max requests, then returns a retry delay", () => {
    const key = `test:${crypto.randomUUID()}`;
    keys.push(key);

    expect(checkRateLimit(key, 2, 60_000)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(checkRateLimit(key, 2, 60_000)).toMatchObject({
      allowed: true,
      remaining: 0,
    });

    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  test("clear resets a client bucket", () => {
    const key = `test:${crypto.randomUUID()}`;
    expect(checkRateLimit(key, 1, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 1, 60_000).allowed).toBe(false);

    clearRateLimit(key);
    expect(checkRateLimit(key, 1, 60_000).allowed).toBe(true);
  });

  test("only trusts forwarded IPs when proxy trust is enabled", () => {
    const request = new Request("http://localhost/", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    const original = process.env.RATE_LIMIT_TRUST_PROXY;

    delete process.env.RATE_LIMIT_TRUST_PROXY;
    expect(getClientRateLimitKey(request)).toBe("ip:unknown");

    process.env.RATE_LIMIT_TRUST_PROXY = "true";
    expect(getClientRateLimitKey(request)).toBe("ip:203.0.113.10");

    if (original === undefined) delete process.env.RATE_LIMIT_TRUST_PROXY;
    else process.env.RATE_LIMIT_TRUST_PROXY = original;
  });
});
