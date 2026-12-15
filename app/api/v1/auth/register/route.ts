import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { registerCustomer } from "../../../../../backend/auth/customer-auth-service";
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

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 16_384) return authJson({ error: "INVALID_REQUEST" }, 413);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as { email?: unknown; phone?: unknown; password?: unknown; displayName?: unknown };
  // SMS verification is not enabled yet. Require email so every new account
  // has a real, supported activation path.
  const email = normalizeEmail(input.email);
  if (!email.valid || (input.phone !== undefined && input.phone !== null && input.phone !== "" && typeof input.phone !== "string")) {
    return authJson({ error: "INVALID_INPUT" }, 400);
  }

  const limits = await applyAuthRateLimits(
    ["auth:register:ip:" + ip, "auth:register:email:" + ip + ":" + email.value],
    { maxAttempts: 5, windowSeconds: 3600, blockSeconds: 3600 },
  );
  if (!limits.allowed) return authJson(
    { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
    limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
  );

  const result = await registerCustomer(prisma, input);
  if (!result.ok) {
    if (result.code === "INVALID_INPUT") return authJson({ error: "INVALID_INPUT" }, 400);
    if (result.code === "AUTH_CONFIGURATION_ERROR") return authJson({ error: "AUTH_CONFIGURATION_ERROR" }, 503);
    return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  }

  // Keep the public response identical for new and existing identities.
  // Only send to the address supplied by the requester, never return a token.
  try {
    const user = await prisma.user.findUnique({
      where: { email: email.value },
      select: { id: true, status: true, emailVerifiedAt: true },
    });
    if (user && user.status === "PENDING" && !user.emailVerifiedAt) {
      const challenge = await issueVerificationChallenge(prisma, { userId: user.id, channel: "EMAIL" });
      if (challenge.ok) {
        await sendSecurityEmail({
          to: challenge.destination, kind: "verification",
          token: challenge.token, expiresAt: challenge.expiresAt,
        });
      }
    }
  } catch {
    // Account stays PENDING. The same generic response is used and the user
    // can request another verification email after delivery is available.
  }

  return authJson({
    ok: true,
    code: "VERIFICATION_REQUIRED",
    message: "If this address can be registered, a verification email will be sent. Check your inbox and spam folder.",
  }, 202);
}
