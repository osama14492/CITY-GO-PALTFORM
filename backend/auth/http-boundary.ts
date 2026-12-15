import { NextRequest, NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "./cookie-security";
import { consumeAuthRateLimit } from "./auth-rate-limit";
import { prisma } from "../../lib/db/prisma";

export type AuthHttpConfig = {
  accessSecret: string;
  allowedOrigins: string[];
};

export function getAuthHttpConfig(): AuthHttpConfig | null {
  const accessSecret = process.env.ACCESS_TOKEN_SECRET;
  const allowedOrigins = (process.env.APP_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!accessSecret || Buffer.byteLength(accessSecret, "utf8") < 32 || allowedOrigins.length === 0) {
    return null;
  }
  return { accessSecret, allowedOrigins };
}

export function hasTrustedOrigin(request: NextRequest, allowedOrigins: readonly string[]): boolean {
  return isTrustedRequestOrigin(request.headers.get("origin"), allowedOrigins);
}

/**
 * This must run behind a trusted reverse proxy that overwrites X-Forwarded-For.
 * Never expose the app directly to untrusted clients with arbitrary forwarded headers.
 */
export function trustedClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip")?.trim() ?? "";
  if (!candidate || candidate.length > 64 || /[^0-9a-fA-F:.]/.test(candidate)) return null;
  return candidate;
}

export async function applyAuthRateLimits(
  scopes: string[],
  policy: { maxAttempts: number; windowSeconds: number; blockSeconds: number },
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number; unavailable: boolean }> {
  for (const scope of scopes) {
    const result = await consumeAuthRateLimit(prisma, scope, policy);
    if (!result.available) return { allowed: false, retryAfterSeconds: 60, unavailable: true };
    if (!result.allowed) return { allowed: false, retryAfterSeconds: result.retryAfterSeconds, unavailable: false };
  }
  return { allowed: true };
}

export function authJson(
  body: Record<string, unknown>,
  status = 200,
  retryAfterSeconds?: number,
): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  if (retryAfterSeconds !== undefined) {
    response.headers.set("Retry-After", String(Math.max(1, retryAfterSeconds)));
  }
  return response;
}

export function appendCookies(response: NextResponse, cookies: string[]): NextResponse {
  for (const value of cookies) response.headers.append("Set-Cookie", value);
  return response;
}
