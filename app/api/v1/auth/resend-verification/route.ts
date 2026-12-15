import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { normalizeEmail } from "../../../../../backend/auth/auth-input";
import { issueVerificationChallenge } from "../../../../../backend/auth/verification-service";
import { sendSecurityEmail } from "../../../../../backend/auth/email-delivery";
import { applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const email = normalizeEmail((body as { email?: unknown }).email);
  if (!email.valid) return authJson({ error: "INVALID_INPUT" }, 400);

  const limits = await applyAuthRateLimits(
    ["auth:resend-verification:ip:" + ip, "auth:resend-verification:email:" + ip + ":" + email.value],
    { maxAttempts: 3, windowSeconds: 3600, blockSeconds: 3600 },
  );
  if (!limits.allowed) return authJson(
    { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
    limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
  );

  try {
    const user = await prisma.user.findUnique({
      where: { email: email.value },
      select: { id: true, status: true, emailVerifiedAt: true },
    });
    if (user && user.status === "PENDING" && !user.emailVerifiedAt) {
      const challenge = await issueVerificationChallenge(prisma, { userId: user.id, channel: "EMAIL" });
      if (challenge.ok) await sendSecurityEmail({
        to: challenge.destination, kind: "verification",
        token: challenge.token, expiresAt: challenge.expiresAt,
      });
    }
  } catch {
    // Do not disclose account existence or delivery-provider details.
  }
  return authJson({
    ok: true,
    message: "If the account is awaiting verification, a new verification email will be sent.",
  }, 202);
}
