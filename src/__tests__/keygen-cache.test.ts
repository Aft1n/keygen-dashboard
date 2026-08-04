
import { describe, expect, test } from "bun:test";

function cacheKey(endpoint: string): string {
  return endpoint.replace(/([?&])_t=\d+/g, "$1").replace(/[?&]$/, "");
}

describe("cacheKey", () => {
  test("strips a single _t= query param", () => {
    expect(cacheKey("entitlements?limit=100&_t=1700000000000")).toBe(
      "entitlements?limit=100"
    );
  });
  test("strips _t= when it's the only param", () => {
    expect(cacheKey("webhook-endpoints?limit=100&_t=42")).toBe(
      "webhook-endpoints?limit=100"
    );
  });
  test("strips _t= whether it uses ? or &", () => {
    expect(cacheKey("products?_t=123")).toBe("products");
    expect(cacheKey("products?limit=10&_t=123")).toBe("products?limit=10");
  });
  test("only strips _t= when followed by digits (real cache-buster format)", () => {
    expect(cacheKey("products?_t=abc")).toBe("products?_t=abc");
  });
  test("leaves endpoints without _t alone", () => {
    expect(cacheKey("products?limit=100")).toBe("products?limit=100");
    expect(cacheKey("products/abc-123")).toBe("products/abc-123");
  });
  test("does not strip cache busters that look similar but aren't _t=", () => {
    expect(cacheKey("products?foo_t=123")).toBe("products?foo_t=123");
  });
});
