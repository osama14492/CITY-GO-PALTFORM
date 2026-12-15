import { randomBytes, timingSafeEqual } from "node:crypto";

const ACCESS_COOKIE = "citygo_access";
const REFRESH_COOKIE = "citygo_refresh";
const CSRF_COOKIE = "citygo_csrf";
const MFA_COOKIE = "citygo_mfa";
const ACCESS_MAX_AGE = 10 * 60;
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

function cookie(name: string, value: string, maxAge: number, httpOnly: boolean): string {
  const safeValue = encodeURIComponent(value);
  return name + "=" + safeValue +
    "; Path=/; Max-Age=" + maxAge +
    "; Secure; SameSite=Lax" +
    (httpOnly ? "; HttpOnly" : "");
}

export function createCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

export function verifyCsrfToken(cookieValue: unknown, headerValue: unknown): boolean {
  if (typeof cookieValue !== "string" || typeof headerValue !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(cookieValue) ||
      !/^[A-Za-z0-9_-]{43}$/.test(headerValue)) return false;
  const left = Buffer.from(cookieValue, "base64url");
  const right = Buffer.from(headerValue, "base64url");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function isTrustedRequestOrigin(
  originHeader: string | null,
  allowedOrigins: readonly string[],
): boolean {
  if (!originHeader || allowedOrigins.length === 0) return false;
  try {
    const parsed = new URL(originHeader);
    if (parsed.origin !== originHeader || parsed.protocol !== "https:") return false;
    return allowedOrigins.some((allowed) => {
      try {
        return new URL(allowed).origin === parsed.origin && new URL(allowed).protocol === "https:";
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export function buildSessionCookies(session: {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}): string[] {
  return [
    cookie(ACCESS_COOKIE, session.accessToken, ACCESS_MAX_AGE, true),
    cookie(REFRESH_COOKIE, session.refreshToken, REFRESH_MAX_AGE, true),
    cookie(CSRF_COOKIE, session.csrfToken, REFRESH_MAX_AGE, false),
    clearMfaProofCookie(),
  ];
}

export function buildMfaProofCookie(proof: string): string {
  return cookie(MFA_COOKIE, proof, 15 * 60, true);
}

export function clearMfaProofCookie(): string {
  return cookie(MFA_COOKIE, "", 0, true);
}

export function clearSessionCookies(): string[] {
  return [
    cookie(ACCESS_COOKIE, "", 0, true),
    cookie(REFRESH_COOKIE, "", 0, true),
    cookie(CSRF_COOKIE, "", 0, false),
    clearMfaProofCookie(),
  ];
}
