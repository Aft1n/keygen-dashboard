import { timingSafeEqual } from "node:crypto";

function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}



export function getAuthUser(): string {
  return process.env.ADMIN_USERNAME || process.env.KEYGEN_ACCOUNT_EMAIL || "";
}

export function getAuthPass(): string {
  return process.env.ADMIN_PASSWORD || process.env.KEYGEN_ACCOUNT_PASSWORD || "";
}

export function isAuthEnabled(): boolean {
  return !!(getAuthUser() && getAuthPass());
}

export function verifyPassword(username: string, password: string): boolean {
  if (!isAuthEnabled()) return true;
  return safeCompare(username, getAuthUser()) && safeCompare(password, getAuthPass());
}

export function verifyBasicHeader(authHeader: string | null | undefined): boolean {
  if (!isAuthEnabled()) return true;
  if (!authHeader?.startsWith("Basic ")) return false;
  try {
    const decoded = atob(authHeader.slice(6));
    const colon = decoded.indexOf(":");
    if (colon < 0) return false;
    return verifyPassword(decoded.slice(0, colon), decoded.slice(colon + 1));
  } catch {
    return false;
  }
}
