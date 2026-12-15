import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { rotateRefreshSession } from "../../../../../backend/auth/session-service";
import { buildSessionCookies, clearSessionCookies, createCsrfToken, verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { readUniqueCookie } from "../../../../../backend/auth/request-actor";
import {
  applyAuthRateLimits, appendCookies, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const csrfCookie = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrfCookie, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["auth:refresh:ip:" + ip],
    { maxAttempts: 20, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  const refreshToken = readUniqueCookie(request.headers.get("cookie"), "citygo_refresh");
  const session = await rotateRefreshSession(prisma, refreshToken, config.accessSecret);
  if (!session.ok) {
    const response = authJson({ error: "INVALID_SESSION" }, 401);
    return appendCookies(response, clearSessionCookies());
  }

  const response = authJson({ ok: true }, 200);
  return appendCookies(response, buildSessionCookies({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    csrfToken: createCsrfToken(),
  }));
}
