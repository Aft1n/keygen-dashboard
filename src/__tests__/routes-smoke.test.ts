
import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import type { Elysia } from "elysia";

const ORIG = { ...process.env };
const ORIG_FETCH = globalThis.fetch;
let app: ReturnType<typeof Object> & { handle: (url: string | Request, options?: RequestInit) => Promise<Response> };

beforeAll(async () => {
  process.env.KEYGEN_ACCOUNT_ID = "acct-test";
  process.env.KEYGEN_ACCOUNT_EMAIL = "";
  process.env.KEYGEN_ACCOUNT_PASSWORD = "";
  process.env.KEYGEN_ACCOUNT_TOKEN = "static-token";
  process.env.KEYGEN_MIN_SPACING_MS = "0";
  process.env.ADMIN_USERNAME = "";
  process.env.ADMIN_PASSWORD = "";
  process.env.ADMIN_2FA_ENABLED = "false";

  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input?.url || "";
    const method = (init?.method || "GET").toUpperCase();
    if (method === "GET") {
      const isDetail = /\/[^/?]+\/[^/?]+(\?|$)/.test(url) && !url.includes("?limit=");
      return new Response(
        JSON.stringify({
          data: isDetail
            ? { id: "mock-id", type: "mock", attributes: {}, relationships: {} }
            : [
                { id: "mock-id-1", type: "mock", attributes: { name: "Mock One" }, relationships: {} },
                { id: "mock-id-2", type: "mock", attributes: { name: "Mock Two" }, relationships: {} },
              ],
        }),
        { status: 200, headers: { "Content-Type": "application/vnd.api+json" } }
      );
    }
    return new Response(JSON.stringify({ data: { id: "mock-id", type: "mock", attributes: {}, relationships: {} } }), {
      status: 200,
      headers: { "Content-Type": "application/vnd.api+json" },
    });
  }) as typeof fetch;

  const { buildApp } = await import("../index");
  app = buildApp() as any;
});

afterAll(() => {
  process.env = { ...ORIG };
  globalThis.fetch = ORIG_FETCH;
});

async function statusOf(path: string, init?: RequestInit): Promise<number> {
  const res = await app.handle(path, init);
  return res.status;
}

const GET_ROUTES = [
  "/",
  "/login",
  "/v/",
  "/v/2fa",
  "/api/logout",
  "/v/products",
  "/v/create-product",
  "/v/edit-product/x",
  "/v/product/x",
  "/v/policies",
  "/v/policy/x",
  "/v/create-policy/x",
  "/v/edit-policy/x",
  "/v/generate-license/x",
  "/v/users",
  "/v/users/x",
  "/v/create-user",
  "/v/edit-user/x",
  "/v/license/x",
  "/v/edit-license/x",
  "/v/machines",
  "/v/machines/x",
  "/v/activate-machine",
  "/v/groups",
  "/v/groups/x",
  "/v/create-group",
  "/v/edit-group/x",
  "/v/accounts",
  "/v/entitlements",
  "/v/create-entitlement",
  "/v/edit-entitlement/x",
  "/v/webhooks",
  "/v/webhook/x",
  "/v/create-webhook",
  "/v/edit-webhook/x",
  "/v/webhook-events",
  "/v/webhook-event/x",
  "/v/request-logs",
  "/v/event-logs",
  "/v/tokens",
  "/v/token/x",
  "/v/create-token",
  "/v/releases",
  "/v/release/x",
  "/v/create-release",
  "/v/edit-release/x",
  "/v/upgrade-release/x",
  "/v/artifact/x",
  "/v/create-artifact",
  "/v/packages",
  "/v/package/x",
  "/v/create-package",
  "/v/edit-package/x",
  "/v/environments",
  "/v/create-environment",
  "/v/edit-environment/x",
  "/v/settings",
];

const MUTATION_ROUTES: Array<[string, string, RequestInit]> = [
  ["POST", "/api/products", { body: JSON.stringify({ name: "X" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/products/x", { body: JSON.stringify({ name: "X" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/products/x", {}],
  ["POST", "/api/policies", { body: JSON.stringify({ productId: "p", name: "X" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/policies/x", { body: JSON.stringify({ name: "X" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/policies/x", {}],
  ["POST", "/api/licenses", { body: JSON.stringify({ policyId: "p", productId: "p" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/licenses/x", { body: JSON.stringify({}), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/licenses/x", {}],
  ["POST", "/api/licenses/x/suspend", {}],
  ["POST", "/api/licenses/x/reinstate", {}],
  ["POST", "/api/licenses/x/renew", {}],
  ["POST", "/api/licenses/x/validate", {}],
  ["POST", "/api/licenses/x/check-out", {}],
  ["POST", "/api/licenses/x/check-in", {}],
  ["POST", "/api/licenses/x/increment-usage", {}],
  ["POST", "/api/licenses/x/decrement-usage", {}],
  ["POST", "/api/licenses/x/activation-token", {}],
  ["POST", "/api/licenses/x/reset-usage", {}],
  ["POST", "/api/licenses/x/users", { body: JSON.stringify({ userId: "u" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/licenses/x/users/y", {}],
  ["POST", "/api/licenses/x/entitlements", { body: JSON.stringify({ entitlementId: "e" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/licenses/x/entitlements/y", {}],
  ["POST", "/api/licenses/x/change-owner", { body: JSON.stringify({ userId: "u" }), headers: { "Content-Type": "application/json" } }],
  ["POST", "/api/licenses/x/change-policy", { body: JSON.stringify({ policyId: "p" }), headers: { "Content-Type": "application/json" } }],
  ["POST", "/api/licenses/x/change-group", { body: JSON.stringify({ groupId: "g" }), headers: { "Content-Type": "application/json" } }],
  ["POST", "/api/machines", { body: JSON.stringify({ licenseId: "l", fingerprint: "fp" }), headers: { "Content-Type": "application/json" } }],
  ["POST", "/api/machines/x/ping", {}],
  ["POST", "/api/machines/x/reset", {}],
  ["DELETE", "/api/machines/x", {}],
  ["POST", "/api/groups", { body: JSON.stringify({ name: "G" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/groups/x", { body: JSON.stringify({ name: "G" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/groups/x", {}],
  ["POST", "/api/groups/x/users", { body: JSON.stringify({ userId: "u" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/groups/x/users/y", {}],
  ["POST", "/api/groups/x/licenses", { body: JSON.stringify({ licenseId: "l" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/groups/x/licenses/y", {}],
  ["POST", "/api/users", { body: JSON.stringify({ email: "a@b.c" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/users/x", { body: JSON.stringify({}), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/users/x", {}],
  ["POST", "/api/users/x/ban", {}],
  ["POST", "/api/users/x/unban", {}],
  ["POST", "/api/entitlements", { body: JSON.stringify({ name: "N", code: "C" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/entitlements/x", { body: JSON.stringify({ name: "N", code: "C" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/entitlements/x", {}],
  ["POST", "/api/webhooks", { body: JSON.stringify({ url: "https://example.com/h" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/webhooks/x", { body: JSON.stringify({ url: "https://example.com/h" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/webhooks/x", {}],
  ["POST", "/api/webhooks/x/test", {}],
  ["POST", "/api/webhooks/x/toggle", {}],
  ["POST", "/api/webhook-events/x/retry", {}],
  ["POST", "/api/tokens", { body: JSON.stringify({ name: "T" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/tokens/x", {}],
  ["POST", "/api/tokens/x/regenerate", {}],
  ["POST", "/api/releases", { body: JSON.stringify({ productId: "p", version: "1.0.0", channel: "stable" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/releases/x", { body: JSON.stringify({ version: "1.0.0", channel: "stable" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/releases/x", {}],
  ["POST", "/api/releases/x/publish", {}],
  ["POST", "/api/releases/x/yank", {}],
  ["POST", "/api/releases/x/upgrade", { body: JSON.stringify({}), headers: { "Content-Type": "application/json" } }],
  ["POST", "/api/artifacts", { body: JSON.stringify({ releaseId: "r", filename: "f" }), headers: { "Content-Type": "application/json" } }],
  ["POST", "/api/artifacts/upload", { body: JSON.stringify({ releaseId: "r", filename: "f" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/artifacts/x", {}],
  ["POST", "/api/packages", { body: JSON.stringify({ productId: "p", name: "N", key: "k" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/packages/x", { body: JSON.stringify({ name: "N", key: "k" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/packages/x", {}],
  ["POST", "/api/environments", { body: JSON.stringify({ name: "E", code: "e" }), headers: { "Content-Type": "application/json" } }],
  ["PATCH", "/api/environments/x", { body: JSON.stringify({ name: "E", code: "e" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/environments/x", {}],
  ["POST", "/api/policies/x/entitlements", { body: JSON.stringify({ entitlementId: "e" }), headers: { "Content-Type": "application/json" } }],
  ["DELETE", "/api/policies/x/entitlements/y", {}],
];

describe("route smoke tests (no 404s)", () => {
  test("public routes respond", async () => {
    expect(await statusOf("/api/health")).toBe(200);
    const loginStatus = await statusOf("/login");
    expect([200, 302]).toContain(loginStatus);
  });

  test("every GET view route resolves (no 404)", async () => {
    const failures: string[] = [];
    for (const route of GET_ROUTES) {
      const status = await statusOf(route);
      if (status === 404) failures.push(`${route} → 404`);
    }
    expect(failures).toEqual([]);
  });

  test("every API mutation route is wired (no 404)", async () => {
    const failures: string[] = [];
    for (const [method, route, init] of MUTATION_ROUTES) {
      const status = await statusOf(route, { ...init, method });
      if (status === 404) failures.push(`${method} ${route} → 404`);
    }
    expect(failures).toEqual([]);
  });

  test("unknown paths still 404 (negative control)", async () => {
    expect(await statusOf("/v/definitely-not-a-route")).toBe(404);
    expect(await statusOf("/api/nope")).toBe(404);
  });
});
