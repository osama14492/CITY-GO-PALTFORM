import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { normalizeEmail } from "@/backend/auth/auth-input";
import { sendBootstrapTestEmail } from "@/backend/auth/email-delivery";
import {
  applyAuthRateLimits,
  authJson,
  getAuthHttpConfig,
  hasTrustedOrigin,
  trustedClientIp,
} from "@/backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validBootstrapSecret(candidate: string | null, expected: string | undefined): boolean {
  if (!candidate || !expected || Buffer.byteLength(expected, "utf8") < 32) return false;
  const supplied = Buffer.from(candidate, "utf8");
  const configured = Buffer.from(expected, "utf8");
  return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

/** Sends one harmless SMTP test to the configured admin address; it never touches the database. */
export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["auth:admin-email-test:ip:" + ip],
    { maxAttempts: 2, windowSeconds: 3600, blockSeconds: 3600 },
  );
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  if (!validBootstrapSecret(request.headers.get("x-citygo-bootstrap-token"), process.env.CITYGO_ADMIN_BOOTSTRAP_TOKEN)) {
    return authJson({ error: "FORBIDDEN" }, 403);
  }

  const email = normalizeEmail(process.env.CITYGO_ADMIN_EMAIL);
  if (!email.valid) return authJson({ error: "BOOTSTRAP_NOT_CONFIGURED" }, 503);

  try {
    await sendBootstrapTestEmail(email.value);
    return authJson({ ok: true, message: "TEST_EMAIL_SENT" }, 200);
  } catch {
    return authJson({ error: "EMAIL_DELIVERY_FAILED" }, 502);
  }
}
