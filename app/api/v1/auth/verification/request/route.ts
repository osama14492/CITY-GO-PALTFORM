import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { issueVerificationChallenge } from "../../../../../../backend/auth/verification-service";
import { sendSecurityEmail } from "../../../../../../backend/auth/email-delivery";
import { normalizeEmail } from "../../../../../../backend/auth/auth-input";
import { applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp } from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(["auth:verification-request:ip:" + ip], { maxAttempts: 5, windowSeconds: 900, blockSeconds: 900 });
  if (!limits.allowed) return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" }, limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const rawEmail = (body as { email?: unknown }).email;
  const normalized = normalizeEmail(rawEmail);
  if (!normalized.valid) return authJson({ error: "INVALID_REQUEST" }, 400);
  const user = await prisma.user.findUnique({ where: { email: normalized.value }, select: { id: true, status: true, emailVerifiedAt: true } });
  if (user && user.status === "PENDING" && !user.emailVerifiedAt) {
    const issued = await issueVerificationChallenge(prisma, { userId: user.id, channel: "EMAIL" });
    if (issued.ok) {
      try {
        await sendSecurityEmail({ to: issued.destination, kind: "verification", token: issued.token, expiresAt: issued.expiresAt });
      } catch {
        // Keep this public endpoint independent of account existence and provider state.
      }
    }
  }
  return authJson({ ok: true, message: "If verification is pending for this address, an email will be sent." }, 202);
}
