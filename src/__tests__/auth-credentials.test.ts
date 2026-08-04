
import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import {
  getAuthUser,
  getAuthPass,
  isAuthEnabled,
  verifyPassword,
  verifyBasicHeader,
} from "../auth/credentials";

const ORIG_ENV = { ...process.env };

beforeEach(() => {
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;
  delete process.env.KEYGEN_ACCOUNT_EMAIL;
  delete process.env.KEYGEN_ACCOUNT_PASSWORD;
});

afterEach(() => {
  process.env = { ...ORIG_ENV };
});

describe("getAuthUser / getAuthPass fallback order", () => {
  test("user: ADMIN_USERNAME wins over KEYGEN_ACCOUNT_EMAIL", () => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.KEYGEN_ACCOUNT_EMAIL = "ops@example.com";
    expect(getAuthUser()).toBe("boss");
  });
  test("user: falls back to KEYGEN_ACCOUNT_EMAIL when ADMIN_USERNAME unset", () => {
    process.env.KEYGEN_ACCOUNT_EMAIL = "ops@example.com";
    expect(getAuthUser()).toBe("ops@example.com");
  });
  test("user: empty string when neither is set", () => {
    expect(getAuthUser()).toBe("");
  });
  test("pass: ADMIN_PASSWORD wins over KEYGEN_ACCOUNT_PASSWORD", () => {
    process.env.ADMIN_PASSWORD = "admin-pass";
    process.env.KEYGEN_ACCOUNT_PASSWORD = "kg-pass";
    expect(getAuthPass()).toBe("admin-pass");
  });
  test("pass: falls back to KEYGEN_ACCOUNT_PASSWORD", () => {
    process.env.KEYGEN_ACCOUNT_PASSWORD = "kg-pass";
    expect(getAuthPass()).toBe("kg-pass");
  });
  test("pass: empty string when neither is set", () => {
    expect(getAuthPass()).toBe("");
  });
});

describe("isAuthEnabled", () => {
  test("disabled when both user and pass are empty", () => {
    expect(isAuthEnabled()).toBe(false);
  });
  test("disabled when only user is set", () => {
    process.env.ADMIN_USERNAME = "boss";
    expect(isAuthEnabled()).toBe(false);
  });
  test("disabled when only pass is set", () => {
    process.env.ADMIN_PASSWORD = "secret";
    expect(isAuthEnabled()).toBe(false);
  });
  test("enabled when both user and pass are set", () => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.ADMIN_PASSWORD = "secret";
    expect(isAuthEnabled()).toBe(true);
  });
  test("enabled via KEYGEN_* fallbacks", () => {
    process.env.KEYGEN_ACCOUNT_EMAIL = "ops@example.com";
    process.env.KEYGEN_ACCOUNT_PASSWORD = "kg-pass";
    expect(isAuthEnabled()).toBe(true);
  });
});

describe("verifyPassword", () => {
  test("returns true (open) when auth disabled", () => {
    expect(verifyPassword("anything", "anything")).toBe(true);
  });
  test("exact match succeeds when auth enabled", () => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.ADMIN_PASSWORD = "secret";
    expect(verifyPassword("boss", "secret")).toBe(true);
  });
  test("wrong password fails", () => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.ADMIN_PASSWORD = "secret";
    expect(verifyPassword("boss", "wrong")).toBe(false);
  });
  test("wrong username fails", () => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.ADMIN_PASSWORD = "secret";
    expect(verifyPassword("impostor", "secret")).toBe(false);
  });
  test("empty credentials fail when auth enabled", () => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.ADMIN_PASSWORD = "secret";
    expect(verifyPassword("", "")).toBe(false);
  });
});

describe("verifyBasicHeader", () => {
  beforeEach(() => {
    process.env.ADMIN_USERNAME = "boss";
    process.env.ADMIN_PASSWORD = "secret";
  });

  test("accepts a well-formed Basic header with correct credentials", () => {
    const cred = btoa("boss:secret");
    expect(verifyBasicHeader(`Basic ${cred}`)).toBe(true);
  });
  test("rejects wrong credentials in a well-formed header", () => {
    const cred = btoa("boss:wrong");
    expect(verifyBasicHeader(`Basic ${cred}`)).toBe(false);
  });
  test("rejects missing Authorization header", () => {
    expect(verifyBasicHeader(null)).toBe(false);
    expect(verifyBasicHeader(undefined)).toBe(false);
    expect(verifyBasicHeader("")).toBe(false);
  });
  test("rejects non-Basic schemes", () => {
    const cred = btoa("boss:secret");
    expect(verifyBasicHeader(`Bearer ${cred}`)).toBe(false);
  });
  test("rejects malformed base64", () => {
    expect(verifyBasicHeader("Basic !!!notbase64!!!")).toBe(false);
  });
  test("rejects Basic header without a colon separator", () => {
    const cred = btoa("no-colon-here");
    expect(verifyBasicHeader(`Basic ${cred}`)).toBe(false);
  });
  test("returns true (open) when auth disabled, regardless of header", () => {
    delete process.env.ADMIN_USERNAME;
    delete process.env.ADMIN_PASSWORD;
    expect(verifyBasicHeader(null)).toBe(true);
    expect(verifyBasicHeader("Bearer nothing")).toBe(true);
  });
  test("handles passwords containing colons (split on FIRST colon only)", () => {
    process.env.ADMIN_USERNAME = "u";
    process.env.ADMIN_PASSWORD = "p:a:s:s";
    const cred = btoa("u:p:a:s:s");
    expect(verifyBasicHeader(`Basic ${cred}`)).toBe(true);
  });
});
