
import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import {
  SESSION_COOKIE,
  sessionTtlOkSeconds,
  sessionTtlPendingSeconds,
  createSessionToken,
  parseSessionToken,
  getSessionFromCookie,
  parseSessionCookie,
  sessionCookieHeader,
  maybeRefreshSessionCookie,
  clearSessionCookie,
} from "../auth/session";

const ORIG_ENV = { ...process.env };

beforeEach(() => {
  process.env.SESSION_SECRET = "test-secret-0123456789abcdef-test-secret";
  delete process.env.SESSION_TTL_HOURS;
  delete process.env.ADMIN_SESSION_HOURS;
  delete process.env.SESSION_PENDING_MINUTES;
});

afterEach(() => {
  process.env = { ...ORIG_ENV };
});

describe("sessionTtlOkSeconds", () => {
  test("default 8h when unset", () => {
    expect(sessionTtlOkSeconds()).toBe(8 * 3600);
  });
  test("respects SESSION_TTL_HOURS", () => {
    process.env.SESSION_TTL_HOURS = "12";
    expect(sessionTtlOkSeconds()).toBe(12 * 3600);
  });
  test("clamps to [15m, 14d]", () => {
    process.env.SESSION_TTL_HOURS = "0.01";
    expect(sessionTtlOkSeconds()).toBe(0.25 * 3600);
    process.env.SESSION_TTL_HOURS = "9999";
    expect(sessionTtlOkSeconds()).toBe(24 * 14 * 3600);
  });
  test("falls back to 8h on garbage", () => {
    process.env.SESSION_TTL_HOURS = "not-a-number";
    expect(sessionTtlOkSeconds()).toBe(8 * 3600);
  });
});

describe("sessionTtlPendingSeconds", () => {
  test("default 15m when unset", () => {
    expect(sessionTtlPendingSeconds()).toBe(15 * 60);
  });
  test("respects SESSION_PENDING_MINUTES", () => {
    process.env.SESSION_PENDING_MINUTES = "30";
    expect(sessionTtlPendingSeconds()).toBe(30 * 60);
  });
  test("clamps to [1m, 60m] for valid positive input", () => {
    process.env.SESSION_PENDING_MINUTES = "0.5";
    expect(sessionTtlPendingSeconds()).toBe(60);
    process.env.SESSION_PENDING_MINUTES = "999";
    expect(sessionTtlPendingSeconds()).toBe(60 * 60);
  });
  test("0 / negative / NaN fall back to the 15m default (the m<=0 guard fires before the clamp)", () => {
    process.env.SESSION_PENDING_MINUTES = "0";
    expect(sessionTtlPendingSeconds()).toBe(15 * 60);
    process.env.SESSION_PENDING_MINUTES = "-5";
    expect(sessionTtlPendingSeconds()).toBe(15 * 60);
    process.env.SESSION_PENDING_MINUTES = "garbage";
    expect(sessionTtlPendingSeconds()).toBe(15 * 60);
  });
});

describe("createSessionToken / parseSessionToken round-trip", () => {
  test("ok token parses with state and future exp", () => {
    const tok = createSessionToken("ok");
    const parsed = parseSessionToken(tok);
    expect(parsed).not.toBeNull();
    expect(parsed!.state).toBe("ok");
    expect(parsed!.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });
  test("pending token parses with state=pending", () => {
    const tok = createSessionToken("pending");
    expect(parseSessionToken(tok)?.state).toBe("pending");
  });
  test("custom ttl overrides the state default", () => {
    const tok = createSessionToken("ok", 60);
    const parsed = parseSessionToken(tok)!;
    const now = Math.floor(Date.now() / 1000);
    expect(parsed.exp).toBeGreaterThan(now + 50);
    expect(parsed.exp).toBeLessThanOrEqual(now + 65);
  });
});

describe("parseSessionToken rejects bad input", () => {
  test("null / undefined / empty → null", () => {
    expect(parseSessionToken(null)).toBeNull();
    expect(parseSessionToken(undefined)).toBeNull();
    expect(parseSessionToken("")).toBeNull();
  });
  test("wrong number of parts → null", () => {
    expect(parseSessionToken("only")).toBeNull();
    expect(parseSessionToken("two.parts")).toBeNull();
    expect(parseSessionToken("four.parts.here.now")).toBeNull();
  });
  test("invalid state value → null", () => {
    const tok = createSessionToken("ok");
    const [_, exp, sig] = tok.split(".");
    expect(parseSessionToken(`hax.${exp}.${sig}`)).toBeNull();
  });
  test("expired token → null", () => {
    const tok = createSessionToken("ok", 1);
    const [state, expStr, sig] = tok.split(".");
    expect(parseSessionToken(`${state}.1.${sig}`)).toBeNull();
  });
  test("tampered exp → null (sig mismatch)", () => {
    const tok = createSessionToken("ok", 3600);
    const [state, _expStr, sig] = tok.split(".");
    const futureExp = Math.floor(Date.now() / 1000) + 9999;
    expect(parseSessionToken(`${state}.${futureExp}.${sig}`)).toBeNull();
  });
  test("non-numeric exp → null", () => {
    const tok = createSessionToken("ok");
    const [state, _exp, sig] = tok.split(".");
    expect(parseSessionToken(`${state}.notanumber.${sig}`)).toBeNull();
  });
});

describe("getSessionFromCookie / parseSessionCookie", () => {
  test("null cookie → null", () => {
    expect(getSessionFromCookie(null)).toBeNull();
    expect(getSessionFromCookie(undefined)).toBeNull();
    expect(getSessionFromCookie("")).toBeNull();
  });
  test("cookie without kg_session → null", () => {
    expect(getSessionFromCookie("other=stuff; foo=bar")).toBeNull();
  });
  test("valid ok cookie → state 'ok'", () => {
    const tok = createSessionToken("ok");
    const header = `${SESSION_COOKIE}=${tok}`;
    expect(getSessionFromCookie(header)).toBe("ok");
  });
  test("valid pending cookie → state 'pending'", () => {
    const tok = createSessionToken("pending");
    const header = `${SESSION_COOKIE}=${tok}`;
    expect(getSessionFromCookie(header)).toBe("pending");
  });
  test("parses among multiple cookies", () => {
    const tok = createSessionToken("ok");
    const header = `theme=dark; ${SESSION_COOKIE}=${tok}; lang=en`;
    expect(getSessionFromCookie(header)).toBe("ok");
  });
  test("returns raw + exp on full parse", () => {
    const tok = createSessionToken("ok", 3600);
    const parsed = parseSessionCookie(`${SESSION_COOKIE}=${tok}`);
    expect(parsed).not.toBeNull();
    expect(parsed!.state).toBe("ok");
    expect(parsed!.raw).toBe(tok);
    expect(parsed!.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });
  test("garbage value → null", () => {
    expect(parseSessionCookie(`${SESSION_COOKIE}=garbage`)).toBeNull();
  });
});

describe("sessionCookieHeader", () => {
  test("ok header contains the right cookie attributes", () => {
    const h = sessionCookieHeader("ok");
    expect(h.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    expect(h).toContain("Path=/");
    expect(h).toContain("HttpOnly");
    expect(h).toContain("SameSite=Lax");
    expect(h).toContain("Max-Age=");
    expect(h).toContain("Expires=");
    expect(h).not.toContain("Secure");
  });
  test("secure=true appends Secure", () => {
    expect(sessionCookieHeader("ok", true)).toContain("Secure");
  });
  test("the embedded token round-trips through parseSessionToken", () => {
    const h = sessionCookieHeader("pending");
    const tok = h.slice(`${SESSION_COOKIE}=`.length).split(";")[0];
    expect(parseSessionToken(tok)?.state).toBe("pending");
  });
});

describe("maybeRefreshSessionCookie (sliding window)", () => {
  test("returns null when no cookie", () => {
    expect(maybeRefreshSessionCookie(null)).toBeNull();
    expect(maybeRefreshSessionCookie("")).toBeNull();
  });
  test("returns null for pending state (only ok sessions slide)", () => {
    const tok = createSessionToken("pending");
    expect(maybeRefreshSessionCookie(`${SESSION_COOKIE}=${tok}`)).toBeNull();
  });
  test("returns null when more than half TTL remains", () => {
    const tok = createSessionToken("ok");
    expect(maybeRefreshSessionCookie(`${SESSION_COOKIE}=${tok}`)).toBeNull();
  });
  test("returns new header when under half TTL remains", () => {
    const tok = createSessionToken("ok", 1);
    const refresh = maybeRefreshSessionCookie(`${SESSION_COOKIE}=${tok}`, true);
    expect(refresh).not.toBeNull();
    expect(refresh!).toContain("Secure");
  });
  test("refreshed token is itself valid", () => {
    const tok = createSessionToken("ok", 1);
    const refresh = maybeRefreshSessionCookie(`${SESSION_COOKIE}=${tok}`, true)!;
    const newTok = refresh.slice(`${SESSION_COOKIE}=`.length).split(";")[0];
    const parsed = parseSessionToken(newTok);
    expect(parsed).not.toBeNull();
    expect(parsed!.state).toBe("ok");
  });
});

describe("clearSessionCookie", () => {
  test("format: immediate expiry + zero Max-Age", () => {
    const h = clearSessionCookie();
    expect(h.startsWith(`${SESSION_COOKIE}=;`)).toBe(true);
    expect(h).toContain("Max-Age=0");
    expect(h).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    expect(h).toContain("HttpOnly");
    expect(h).toContain("SameSite=Lax");
    expect(h).toContain("Path=/");
  });
});
