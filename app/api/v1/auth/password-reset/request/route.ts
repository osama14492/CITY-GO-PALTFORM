import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { issuePasswordReset } from "../../../../../../backend/auth/password-reset-service";
import { sendSecurityEmail } from "../../../../../../backend/auth/email-delivery";
import { applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp } from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(["auth:password-reset:ip:" + ip], { maxAttempts: 5, windowSeconds: 900, blockSeconds: 900 });
  if (!limits.allowed) return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" }, limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const identifier = (body as { identifier?: unknown }).identifier;
  if (typeof identifier !== "string" || identifier.length > 254) return authJson({ error: "INVALID_REQUEST" }, 400);
  const issued = await issuePasswordReset(prisma, { identifier });
  if (issued.ok && issued.channel === "EMAIL") {
    try {
      await sendSecurityEmail({ to: issued.destination, kind: "password-reset", token: issued.token, expiresAt: issued.expiresAt });
    } catch {
      return authJson({ error: "EMAIL_DELIVERY_UNAVAILABLE" }, 503);
    }
  }
  // Same response for known and unknown accounts.
  return authJson({ ok: true, message: "If the account is eligible, recovery instructions will be sent." }, 202);
}
