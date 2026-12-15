import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { confirmMfaEnrollment } from "../../../../../../backend/auth/mfa-totp-service";
import { createMfaProof } from "../../../../../../backend/auth/mfa-proof";
import { buildMfaProofCookie, verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, appendCookies, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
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
    ["auth:mfa:confirm:ip:" + ip, "auth:mfa:confirm:user:" + actor.userId],
    { maxAttempts: 5, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" }, limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const result = await confirmMfaEnrollment(prisma, actor.userId, (body as { code?: unknown }).code);
  if (!result.ok) return authJson({ error: result.code }, result.code === "INVALID_CODE" ? 401 : result.code === "ALREADY_ENABLED" ? 409 : 503);
  const response = authJson({ ok: true, recoveryCodes: result.recoveryCodes }, 200);
  return appendCookies(response, [buildMfaProofCookie(createMfaProof(actor.userId, config.accessSecret))]);
}
