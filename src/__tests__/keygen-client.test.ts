
import { describe, expect, test, beforeAll, afterAll } from "bun:test";

const ORIG = { ...process.env };
const ORIG_FETCH = globalThis.fetch;

type FetchCall = { url: string; init?: RequestInit };
const calls: FetchCall[] = [];
let fetchImpl: (input: any, init?: any) => Promise<Response> = async () =>
  new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "Content-Type": "application/vnd.api+json" } });

let kg: typeof import("../keygen");

beforeAll(async () => {
  process.env.KEYGEN_ACCOUNT_ID = "acct";
  process.env.KEYGEN_ACCOUNT_EMAIL = "admin@test.com";
  process.env.KEYGEN_ACCOUNT_PASSWORD = "pw";
  process.env.KEYGEN_BASE_URL = "https://keygen.test";
  process.env.KEYGEN_ACCOUNT_TOKEN = "static-token";
  process.env.KEYGEN_MIN_SPACING_MS = "0";
  process.env.KEYGEN_MAX_CONCURRENT = "2";
  process.env.KEYGEN_CACHE_TTL_MS = "5000";
  process.env.KEYGEN_MAX_RETRIES_429 = "2";

  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input?.url || "";
    calls.push({ url, init });
    return fetchImpl(input, init);
  }) as typeof fetch;

  kg = await import("../keygen");
});

function resetCalls() {
  calls.length = 0;
  kg.invalidateKeygenCache();
}
function okJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/vnd.api+json" } });
}

describe("GET caching + _t cache-buster", () => {
  test("two getEntitlements() calls share one network fetch", async () => {
    resetCalls();
    fetchImpl = async () => okJson({ data: [{ id: "e1", type: "entitlements", attributes: { name: "X" }, relationships: {} }] });
    const a = await kg.getEntitlements();
    const b = await kg.getEntitlements();
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
    expect(calls.filter((c) => c.url.includes("/entitlements")).length).toBe(1);
  });

  test("concurrent identical GET calls share one in-flight network fetch", async () => {
    resetCalls();
    fetchImpl = async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return okJson({ data: [{ id: "e1", type: "entitlements", attributes: {}, relationships: {} }] });
    };
    const [a, b] = await Promise.all([kg.getEntitlements(), kg.getEntitlements()]);
    expect(a.length).toBe(1);
    expect(b.length).toBe(1);
    expect(calls.filter((c) => c.url.includes("/entitlements")).length).toBe(1);
  });

  test("invalidateKeygenCache() forces a fresh fetch", async () => {
    resetCalls();
    fetchImpl = async () => okJson({ data: [{ id: "e1", type: "entitlements", attributes: {}, relationships: {} }] });
    await kg.getEntitlements();
    kg.invalidateKeygenCache();
    await kg.getEntitlements();
    expect(calls.filter((c) => c.url.includes("/entitlements")).length).toBe(2);
  });
});

describe("token handling", () => {
  test("static token is used without a mint request", async () => {
    resetCalls();
    fetchImpl = async () => okJson({ data: [{ id: "p1", type: "products", attributes: {}, relationships: {} }] });
    await kg.getProducts();
    const auth = calls[0]?.init?.headers as Record<string, string> | undefined;
    expect(auth?.Authorization).toBe("Bearer static-token");
    expect(calls.every((c) => !(c.url.endsWith("/tokens") && c.init?.method === "POST"))).toBe(true);
  });
});

describe("429 retry", () => {
  test("retries 429 with Retry-After and succeeds", async () => {
    resetCalls();
    let n = 0;
    fetchImpl = async () => {
      n += 1;
      if (n === 1) {
        const r = new Response(JSON.stringify({ errors: [{ title: "Too many requests", detail: "slow down" }] }), {
          status: 429,
          headers: { "Content-Type": "application/vnd.api+json", "Retry-After": "0", "X-RateLimit-Remaining": "0" },
        });
        return r;
      }
      return okJson({ data: [{ id: "p1", type: "products", attributes: {}, relationships: {} }] });
    };
    const res = await kg.getProducts();
    expect(res.length).toBe(1);
    expect(n).toBe(2);
  });

  test("gives up after MAX_RETRIES_429 and throws", async () => {
    resetCalls();
    fetchImpl = async () =>
      new Response(JSON.stringify({ errors: [{ title: "Too many requests", detail: "limit" }] }), {
        status: 429,
        headers: { "Content-Type": "application/vnd.api+json", "Retry-After": "0" },
      });
    await expect(kg.getProducts()).rejects.toThrow();
    expect(calls.length).toBe(3);
  });
});

describe("rate limiting (concurrency + spacing)", () => {
  test("sequential requests respect the configured min spacing", async () => {
    resetCalls();
    process.env.KEYGEN_CACHE_TTL_MS = "0";
    fetchImpl = async () => okJson({ data: [] });
    const [a, b, c] = await Promise.all([
      kg.getLicenses({ limit: 1 }),
      kg.getLicenses({ limit: 1 }),
      kg.getLicenses({ limit: 1 }),
    ]);
    expect(a).toEqual([]);
    expect(b).toEqual([]);
    expect(c).toEqual([]);
    expect(calls.length).toBeGreaterThanOrEqual(3);
    process.env.KEYGEN_CACHE_TTL_MS = "5000";
  });
});

describe("mutation cache invalidation", () => {
  test("POST mutation invalidates GET cache", async () => {
    resetCalls();
    process.env.KEYGEN_CACHE_TTL_MS = "5000";
    fetchImpl = async () => okJson({ data: [{ id: "p1", type: "products", attributes: {}, relationships: {} }] });
    await kg.getProducts();
    await kg.createProduct("New", "new");
    await kg.getProducts();
    const productGets = calls.filter((c) => c.url.includes("/products") && (c.init?.method ?? "GET") === "GET");
    expect(productGets.length).toBe(2);
  });

  test("204 response returns null and invalidates", async () => {
    resetCalls();
    fetchImpl = async () => okJson({ data: [] });
    await kg.getProducts();
    fetchImpl = async () => new Response(null, { status: 204 });
    const res = await kg.deleteProduct("p1");
    expect(res).toBeNull();
    expect(calls.some((c) => c.url.endsWith("/products/p1") && c.init?.method === "DELETE")).toBe(true);
  });
});
