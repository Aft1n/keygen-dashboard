import { afterEach, describe, expect, test } from "bun:test";
import { Secret, TOTP } from "otpauth";
import { authRoutes } from "../routes/auth";
import { createSessionToken, SESSION_COOKIE } from "../auth/session";
import { handleMcpRequest } from "../mcp";
import { buildApp } from "../index";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

function formRequest(path: string, fields: Record<string, string>, ip: string, cookie?: string): Request {
  const headers = new Headers({
    "content-type": "application/x-www-form-urlencoded",
    "x-forwarded-for": ip,
  });
  if (cookie) headers.set("cookie", cookie);
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
  });
}

describe("auth endpoint rate limits", () => {
  test("throttles repeated password attempts before the next login", async () => {
    process.env.ADMIN_USERNAME = "admin";
    process.env.ADMIN_PASSWORD = "correct-password";
    process.env.ADMIN_2FA_ENABLED = "false";
    process.env.RATE_LIMIT_TRUST_PROXY = "true";

    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < 10; i++) {
      const response = await authRoutes.handle(
        formRequest("/api/login", { username: "admin", password: "wrong" }, ip)
      );
      expect(response.status).toBe(302);
    }

    const blocked = await authRoutes.handle(
      formRequest("/api/login", { username: "admin", password: "wrong" }, ip)
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });

  test("throttles repeated TOTP failures", async () => {
    const secret = "JBSWY3DPEHPK3PXP";
    process.env.ADMIN_USERNAME = "admin";
    process.env.ADMIN_PASSWORD = "correct-password";
    process.env.ADMIN_2FA_ENABLED = "true";
    process.env.ADMIN_2FA_SECRET = secret;
    process.env.RATE_LIMIT_TRUST_PROXY = "true";

    const cookie = `${SESSION_COOKIE}=${createSessionToken("pending", 900)}`;
    const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < 5; i++) {
      const response = await authRoutes.handle(
        formRequest("/api/2fa/verify", { code: "000000" }, ip, cookie)
      );
      expect(response.status).toBe(302);
    }

    const blocked = await authRoutes.handle(
      formRequest("/api/2fa/verify", { code: "000000" }, ip, cookie)
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });

  test("does not throttle a valid TOTP after failed attempts are cleared", async () => {
    const secret = "JBSWY3DPEHPK3PXP";
    process.env.ADMIN_USERNAME = "admin";
    process.env.ADMIN_PASSWORD = "correct-password";
    process.env.ADMIN_2FA_ENABLED = "true";
    process.env.ADMIN_2FA_SECRET = secret;
    process.env.RATE_LIMIT_TRUST_PROXY = "true";

    const cookie = `${SESSION_COOKIE}=${createSessionToken("pending", 900)}`;
    const ip = `192.0.2.${Math.floor(Math.random() * 200) + 1}`;
    const auth = new TOTP({
      issuer: "Keygen Dashboard",
      label: "admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secret),
    });

    for (let i = 0; i < 4; i++) {
      await authRoutes.handle(formRequest("/api/2fa/verify", { code: "000000" }, ip, cookie));
    }
    const response = await authRoutes.handle(
      formRequest("/api/2fa/verify", { code: auth.generate() }, ip, cookie)
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=`);
  });
});

describe("MCP endpoint rate limits", () => {
  test("throttles repeated invalid bearer attempts", async () => {
    process.env.MCP_TOKENS = "agent:correct-token";
    process.env.RATE_LIMIT_TRUST_PROXY = "true";
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

    for (let i = 0; i < 10; i++) {
      const response = await handleMcpRequest(
        new Request("http://localhost/mcp", {
          method: "POST",
          headers: {
            authorization: "Bearer wrong-token",
            "x-forwarded-for": ip,
          },
        })
      );
      expect(response.status).toBe(401);
    }

    const blocked = await handleMcpRequest(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          authorization: "Bearer wrong-token",
          "x-forwarded-for": ip,
        },
      })
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });
});

describe("Elysia app integration", () => {
  test("enforces the login limit through buildApp().handle()", async () => {
    process.env.ADMIN_USERNAME = "admin";
    process.env.ADMIN_PASSWORD = "correct-password";
    process.env.ADMIN_2FA_ENABLED = "false";
    process.env.RATE_LIMIT_TRUST_PROXY = "true";

    const app = buildApp();
    const ip = `192.0.2.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < 10; i++) {
      const response = await app.handle(
        formRequest("/api/login", { username: "admin", password: "wrong" }, ip)
      );
      expect(response.status).toBe(302);
    }

    const blocked = await app.handle(
      formRequest("/api/login", { username: "admin", password: "wrong" }, ip)
    );
    expect(blocked.status).toBe(429);
  });

  test("enforces the MCP invalid-token limit through buildApp().handle()", async () => {
    process.env.MCP_TOKENS = "agent:correct-token";
    process.env.RATE_LIMIT_TRUST_PROXY = "true";

    const app = buildApp();
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
    const request = () =>
      app.handle(
        new Request("http://localhost/mcp", {
          method: "POST",
          headers: {
            authorization: "Bearer wrong-token",
            "x-forwarded-for": ip,
          },
        })
      );

    for (let i = 0; i < 10; i++) expect((await request()).status).toBe(401);
    expect((await request()).status).toBe(429);
  });
});
