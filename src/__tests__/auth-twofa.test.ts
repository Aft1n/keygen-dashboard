
import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { Secret, TOTP } from "otpauth";
import {
  is2faEnabledByEnv,
  is2faEnabled,
  get2faIssuer,
  get2faLabel,
  get2faSecret,
  generate2faSecret,
  verify2fa,
  qrImageUrl,
  check2faRateLimit,
  clear2faRateLimit,
} from "../auth/twofa";

const ORIG_ENV = { ...process.env };

beforeEach(() => {
  delete process.env.ADMIN_2FA_ENABLED;
  delete process.env.ADMIN_2FA_SECRET;
  delete process.env.ADMIN_2FA_ISSUER;
  delete process.env.ADMIN_USERNAME;
  delete process.env.KEYGEN_ACCOUNT_EMAIL;
  (globalThis as any).__kg2faWarn = true;
});

afterEach(() => {
  process.env = { ...ORIG_ENV };
});

describe("is2faEnabledByEnv (envTruthy/falsy contract)", () => {
  test("truthy values: true, 1, yes, on (case-insensitive, whitespace-trimmed)", () => {
    for (const v of ["true", "TRUE", " true ", "1", "yes", "Yes", "on", "ON"]) {
      process.env.ADMIN_2FA_ENABLED = v;
      expect(is2faEnabledByEnv(), `for ADMIN_2FA_ENABLED=${JSON.stringify(v)}`).toBe(true);
    }
  });
  test("falsy or absent: false, 0, no, off, '', unset", () => {
    for (const v of ["false", "0", "no", "off", ""]) {
      process.env.ADMIN_2FA_ENABLED = v;
      expect(is2faEnabledByEnv(), `for ADMIN_2FA_ENABLED=${JSON.stringify(v)}`).toBe(false);
    }
    delete process.env.ADMIN_2FA_ENABLED;
    expect(is2faEnabledByEnv()).toBe(false);
  });
  test("garbage is treated as disabled (not truthy, not explicitly falsy)", () => {
    process.env.ADMIN_2FA_ENABLED = "maybe";
    expect(is2faEnabledByEnv()).toBe(false);
  });
});

describe("is2faEnabled (env + secret contract)", () => {
  test("disabled when ADMIN_2FA_ENABLED unset, even with a secret", () => {
    process.env.ADMIN_2FA_SECRET = "JBSWY3DPEHPK3PXP";
    expect(is2faEnabled()).toBe(false);
  });
  test("disabled when ADMIN_2FA_ENABLED=true but no secret", () => {
    process.env.ADMIN_2FA_ENABLED = "true";
    delete process.env.ADMIN_2FA_SECRET;
    expect(is2faEnabled()).toBe(false);
  });
  test("enabled when both ADMIN_2FA_ENABLED=true and ADMIN_2FA_SECRET set", () => {
    process.env.ADMIN_2FA_ENABLED = "true";
    process.env.ADMIN_2FA_SECRET = "JBSWY3DPEHPK3PXP";
    expect(is2faEnabled()).toBe(true);
  });
  test("secret is whitespace-stripped (spaces are invalid in base32)", () => {
    process.env.ADMIN_2FA_ENABLED = "true";
    process.env.ADMIN_2FA_SECRET = "  JBSWY3DPEHPK3PXP  ";
    expect(get2faSecret()).toBe("JBSWY3DPEHPK3PXP");
    expect(is2faEnabled()).toBe(true);
  });
  test("empty secret after trim → null → disabled", () => {
    process.env.ADMIN_2FA_ENABLED = "true";
    process.env.ADMIN_2FA_SECRET = "   ";
    expect(get2faSecret()).toBeNull();
    expect(is2faEnabled()).toBe(false);
  });
});

describe("get2faIssuer / get2faLabel", () => {
  test("issuer defaults to 'Keygen Dashboard'", () => {
    expect(get2faIssuer()).toBe("Keygen Dashboard");
  });
  test("issuer honors ADMIN_2FA_ISSUER", () => {
    process.env.ADMIN_2FA_ISSUER = "My Co";
    expect(get2faIssuer()).toBe("My Co");
  });
  test("label prefers ADMIN_USERNAME, falls back to KEYGEN_ACCOUNT_EMAIL, then 'admin'", () => {
    expect(get2faLabel()).toBe("admin");
    process.env.KEYGEN_ACCOUNT_EMAIL = "ops@example.com";
    expect(get2faLabel()).toBe("ops@example.com");
    process.env.ADMIN_USERNAME = "boss";
    expect(get2faLabel()).toBe("boss");
  });
});

describe("generate2faSecret + verify2fa round-trip", () => {
  test("generated secret is a non-empty base32 string", () => {
    const { secret } = generate2faSecret();
    expect(secret.length).toBeGreaterThan(0);
    expect(/^[A-Z2-7]+$/i.test(secret)).toBe(true);
  });
  test("uri is an otpauth:// URI with the issuer + label", () => {
    process.env.ADMIN_2FA_ISSUER = "TestIssuer";
    process.env.ADMIN_USERNAME = "tester";
    const { uri } = generate2faSecret();
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    expect(uri).toContain("issuer=TestIssuer");
    expect(uri).toContain("TestIssuer");
  });
  test("verify2fa accepts a freshly-generated TOTP for the same secret", () => {
    const { secret } = generate2faSecret();
    const auth = new TOTP({
      issuer: get2faIssuer(),
      label: get2faLabel(),
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secret),
    });
    const token = auth.generate();
    expect(verify2fa(token, secret)).toBe(true);
  });
  test("verify2fa rejects wrong code for the same secret", () => {
    const { secret } = generate2faSecret();
    expect(verify2fa("000000", secret)).toBe(false);
  });
  test("verify2fa rejects non-6-digit input (no regex match)", () => {
    const { secret } = generate2faSecret();
    expect(verify2fa("12345", secret)).toBe(false);
    expect(verify2fa("1234567", secret)).toBe(false);
    expect(verify2fa("abcdef", secret)).toBe(false);
    expect(verify2fa("", secret)).toBe(false);
  });
  test("verify2fa strips internal whitespace before validating", () => {
    const { secret } = generate2faSecret();
    const auth = new TOTP({
      issuer: get2faIssuer(),
      label: get2faLabel(),
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secret),
    });
    const token = auth.generate();
    expect(verify2fa(`  ${token}  `, secret)).toBe(true);
    expect(verify2fa(`${token.slice(0,3)} ${token.slice(3)}`, secret)).toBe(true);
  });
  test("verify2fa returns false when no secret is available", () => {
    process.env.ADMIN_2FA_ENABLED = "false";
    delete process.env.ADMIN_2FA_SECRET;
    expect(verify2fa("123456")).toBe(false);
  });
});

describe("qrImageUrl", () => {
  test("builds the qrserver URL with size and encoded data", () => {
    const uri = "otpauth://totp/x?secret=ABC";
    const url = qrImageUrl(uri);
    expect(url).toBe(
      `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(uri)}`
    );
  });
  test("custom size propagates", () => {
    expect(qrImageUrl("x", 400)).toContain("size=400x400");
  });
});

describe("check2faRateLimit / clear2faRateLimit", () => {
  const keys: string[] = [];
  const freshKey = (label: string) => {
    const k = `rl-${label}-${keys.length}`;
    keys.push(k);
    return k;
  };

  afterEach(() => {
    for (const k of keys) clear2faRateLimit(k);
    keys.length = 0;
  });

  test("first attempt within window is allowed (count=1)", () => {
    const key = freshKey("first");
    expect(check2faRateLimit(key, 3, 60_000)).toBe(true);
  });
  test("allows up to max attempts, then blocks", () => {
    const key = freshKey("max");
    expect(check2faRateLimit(key, 3, 60_000)).toBe(true);
    expect(check2faRateLimit(key, 3, 60_000)).toBe(true);
    expect(check2faRateLimit(key, 3, 60_000)).toBe(true);
    expect(check2faRateLimit(key, 3, 60_000)).toBe(false);
    expect(check2faRateLimit(key, 3, 60_000)).toBe(false);
  });
  test("default max is 5", () => {
    const key = freshKey("default");
    for (let i = 0; i < 5; i++) expect(check2faRateLimit(key)).toBe(true);
    expect(check2faRateLimit(key)).toBe(false);
  });
  test("clear2faRateLimit resets the counter", () => {
    const key = freshKey("reset");
    for (let i = 0; i < 5; i++) check2faRateLimit(key);
    expect(check2faRateLimit(key)).toBe(false);
    clear2faRateLimit(key);
    expect(check2faRateLimit(key)).toBe(true);
  });
  test("different keys have independent counters", () => {
    const k1 = freshKey("ind-a");
    const k2 = freshKey("ind-b");
    for (let i = 0; i < 5; i++) check2faRateLimit(k1);
    expect(check2faRateLimit(k1)).toBe(false);
    expect(check2faRateLimit(k2, 5, 60_000)).toBe(true);
  });
  test("window expiry resets the counter (time-based)", () => {
    const key = freshKey("expiry");
    expect(check2faRateLimit(key, 1, 1)).toBe(true);
    const t = Date.now() + 5;
    while (Date.now() < t) {  }
    expect(check2faRateLimit(key, 1, 1)).toBe(true);
  });
});
