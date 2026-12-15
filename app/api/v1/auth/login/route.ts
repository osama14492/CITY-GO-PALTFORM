import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { verifyCredentials } from "../../../../../backend/auth/customer-auth-service";
import { startSession } from "../../../../../backend/auth/session-service";
import { buildSessionCookies, createCsrfToken } from "../../../../../backend/auth/cookie-security";
import { normalizeEmail, normalizeEgyptianPhone } from "../../../../../backend/auth/auth-input";
import {
  applyAuthRateLimits, appendCookies, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../backend/auth/http-boundary";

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
  const input = body as { identifier?: unknown; password?: unknown };
  const rawIdentifier = typeof input.identifier === "string" ? input.identifier.trim() : "";
  if (!rawIdentifier || rawIdentifier.length > 254) return authJson({ error: "INVALID_CREDENTIALS" }, 401);

  const normalized = rawIdentifier.includes("@")
    ? normalizeEmail(rawIdentifier)
    : normalizeEgyptianPhone(rawIdentifier);
  const identifierKey = normalized.valid ? normalized.value : rawIdentifier.toLowerCase();
  const limits = await applyAuthRateLimits([
    "auth:login:ip:" + ip,
    "auth:login:identity:" + ip + ":" + identifierKey,
  ], { maxAttempts: 5, windowSeconds: 900, blockSeconds: 900 });
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  const credentials = await verifyCredentials(prisma, input);
  if (!credentials.ok) {
    return credentials.code === "TEMPORARY_UNAVAILABLE"
      ? authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503)
      : authJson({ error: "INVALID_CREDENTIALS" }, 401);
  }

  const session = await startSession(prisma, credentials.userId, config.accessSecret);
  if (!session.ok) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);

  const csrfToken = createCsrfToken();
  const response = authJson({ ok: true }, 200);
  return appendCookies(response, buildSessionCookies({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    csrfToken,
  }));
}
