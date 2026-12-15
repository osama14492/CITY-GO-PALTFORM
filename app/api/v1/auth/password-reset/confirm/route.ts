import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { consumePasswordReset } from "../../../../../../backend/auth/password-reset-service";
import { applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp } from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(["auth:password-reset-confirm:ip:" + ip], { maxAttempts: 10, windowSeconds: 900, blockSeconds: 900 });
  if (!limits.allowed) return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" }, limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as { token?: unknown; newPassword?: unknown };
  const result = await consumePasswordReset(prisma, input);
  if (!result.ok) return authJson({ error: result.code }, result.code === "TEMPORARY_UNAVAILABLE" ? 503 : 400);
  return authJson({ ok: true });
}
