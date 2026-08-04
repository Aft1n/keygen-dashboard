import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const SESSION_COOKIE = "kg_session";
export type SessionState = "ok" | "pending" | null;


export function sessionTtlOkSeconds(): number {
  const h = Number(process.env.SESSION_TTL_HOURS || process.env.ADMIN_SESSION_HOURS || 8);
  if (!Number.isFinite(h) || h <= 0) return 8 * 3600;
  return Math.min(Math.max(h, 0.25), 24 * 14) * 3600;
}


export function sessionTtlPendingSeconds(): number {
  const m = Number(process.env.SESSION_PENDING_MINUTES || 15);
  if (!Number.isFinite(m) || m <= 0) return 15 * 60;
  return Math.min(Math.max(m, 1), 60) * 60;
}

const DATA_DIR = join(process.cwd(), "data");
const SECRET_FILE = join(DATA_DIR, "session.secret");

function loadOrCreateSecret(): string {
  const env = process.env.SESSION_SECRET?.trim();
  if (env && env.length >= 16) return env;

  try {
    if (existsSync(SECRET_FILE)) {
      const s = readFileSync(SECRET_FILE, "utf8").trim();
      if (s.length >= 16) return s;
    }
  } catch {}

  const generated = randomBytes(32).toString("hex");
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    writeFileSync(SECRET_FILE, generated + "\n", { mode: 0o600 });
    console.warn(
      "\x1b[33m[WARN] SESSION_SECRET not set — persisted a random secret to data/session.secret (survives restarts)\x1b[0m"
    );
  } catch {
    console.warn(
      "\x1b[33m[WARN] SESSION_SECRET not set and could not write data/session.secret — sessions reset on restart\x1b[0m"
    );
  }
  return generated;
}

let _secret: string | null = null;
function sessionSecret(): string {
  if (!_secret) _secret = loadOrCreateSecret();
  return _secret;
}

function sign(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}


export function createSessionToken(state: "ok" | "pending", ttlSeconds?: number): string {
  const ttl =
    ttlSeconds ?? (state === "ok" ? sessionTtlOkSeconds() : sessionTtlPendingSeconds());
  const exp = Math.floor(Date.now() / 1000) + Math.floor(ttl);
  const payload = `${state}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function parseSessionToken(
  token: string | null | undefined
): { state: "ok" | "pending"; exp: number } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [state, expStr, sig] = parts;
  if (state !== "ok" && state !== "pending") return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  const payload = `${state}.${expStr}`;
  try {
    if (!safeEqual(sig, sign(payload))) return null;
  } catch {
    return null;
  }
  return { state, exp };
}

export function getSessionFromCookie(
  cookieHeader: string | null | undefined
): SessionState {
  const parsed = parseSessionCookie(cookieHeader);
  return parsed?.state ?? null;
}

export function parseSessionCookie(
  cookieHeader: string | null | undefined
): { state: "ok" | "pending"; exp: number; raw: string } | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  const raw = match.slice(SESSION_COOKIE.length + 1);
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    value = raw;
  }
  const parsed = parseSessionToken(value);
  if (!parsed) return null;
  return { ...parsed, raw: value };
}

export function sessionCookieHeader(state: "ok" | "pending", secure = false): string {
  const ttl = state === "ok" ? sessionTtlOkSeconds() : sessionTtlPendingSeconds();
  const token = createSessionToken(state, ttl);
  const expDate = new Date(Date.now() + ttl * 1000).toUTCString();
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(ttl)}`,
    `Expires=${expDate}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}


export function maybeRefreshSessionCookie(
  cookieHeader: string | null | undefined,
  secure = false
): string | null {
  const parsed = parseSessionCookie(cookieHeader);
  if (!parsed || parsed.state !== "ok") return null;
  const now = Math.floor(Date.now() / 1000);
  const remaining = parsed.exp - now;
  const half = sessionTtlOkSeconds() / 2;
  if (remaining > half) return null;
  return sessionCookieHeader("ok", secure);
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}
