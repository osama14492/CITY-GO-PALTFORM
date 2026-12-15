import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { startMfaEnrollment } from "../../../../../../backend/auth/mfa-totp-service";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["auth:mfa:enroll:ip:" + ip, "auth:mfa:enroll:user:" + actor.userId],
    { maxAttempts: 3, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" }, limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  const result = await startMfaEnrollment(prisma, actor.userId);
  if (!result.ok) return authJson({ error: result.code }, result.code === "ALREADY_ENABLED" ? 409 : 503);
  return authJson({ ok: true, secret: result.secret, otpauthUri: result.otpauthUri }, 200);
}
