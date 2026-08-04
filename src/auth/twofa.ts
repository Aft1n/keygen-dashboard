
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "fs";
import { join } from "path";
import { Secret, TOTP } from "otpauth";
import { checkRateLimit, clearRateLimit } from "./rate-limit";

const DATA_DIR = join(process.cwd(), "data");
const SECRET_FILE = join(DATA_DIR, "2fa.secret");

function envTruthy(v: string | undefined): boolean {
  if (!v) return false;
  const s = v.trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "on";
}

function envFalsy(v: string | undefined): boolean {
  if (!v) return false;
  const s = v.trim().toLowerCase();
  return s === "false" || s === "0" || s === "no" || s === "off";
}


export function is2faEnabledByEnv(): boolean {
  if (envTruthy(process.env.ADMIN_2FA_DISABLE)) return false;
  const flag = process.env.ADMIN_2FA_ENABLED;
  if (envFalsy(flag)) return false;
  return envTruthy(flag);
}

export function get2faIssuer(): string {
  return process.env.ADMIN_2FA_ISSUER || "Keygen Dashboard";
}

export function get2faLabel(): string {
  return process.env.ADMIN_USERNAME || process.env.KEYGEN_ACCOUNT_EMAIL || "admin";
}


export function get2faSecret(): string | null {
  if (!is2faEnabledByEnv()) return null;
  const envSecret = process.env.ADMIN_2FA_SECRET?.trim();
  if (envSecret) return envSecret.replace(/\s+/g, "");
  try {
    if (existsSync(SECRET_FILE)) {
      const s = readFileSync(SECRET_FILE, "utf8").trim();
      return s || null;
    }
  } catch {}
  return null;
}


export function is2faEnabled(): boolean {
  if (!is2faEnabledByEnv()) return false;
  const secret = get2faSecret();
  if (!secret) {
    if (!(globalThis as any).__kg2faWarn) {
      (globalThis as any).__kg2faWarn = true;
      console.warn(
        "\x1b[33m[WARN] ADMIN_2FA_ENABLED=true but no ADMIN_2FA_SECRET (or data/2fa.secret) — 2FA inactive\x1b[0m"
      );
    }
    return false;
  }
  return true;
}

export function is2faEnrolledLocally(): boolean {
  return existsSync(SECRET_FILE);
}

function makeAuthenticator(secretBase32: string): TOTP {
  return new TOTP({
    issuer: get2faIssuer(),
    label: get2faLabel(),
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
}

export function generate2faSecret(): { secret: string; uri: string } {
  const secret = new Secret({ size: 20 });
  const auth = new TOTP({
    issuer: get2faIssuer(),
    label: get2faLabel(),
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  return { secret: secret.base32, uri: auth.toString() };
}

export function verify2fa(code: string, secretBase32?: string): boolean {
  const secret = secretBase32 || get2faSecret();
  if (!secret) return false;
  const cleaned = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(cleaned)) return false;
  try {
    return makeAuthenticator(secret).validate({ token: cleaned, window: 1 }) !== null;
  } catch {
    return false;
  }
}

export function enroll2faSecret(secretBase32: string): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(SECRET_FILE, secretBase32.trim() + "\n", { mode: 0o600 });
}

export function disableLocal2fa(): void {
  if (existsSync(SECRET_FILE)) unlinkSync(SECRET_FILE);
}

export function qrImageUrl(uri: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(uri)}`;
}

export function check2faRateLimit(key: string, max = 5, windowMs = 5 * 60 * 1000): boolean {
  return checkRateLimit(`2fa:${key}`, max, windowMs).allowed;
}

export function clear2faRateLimit(key: string): void {
  clearRateLimit(`2fa:${key}`);
}
