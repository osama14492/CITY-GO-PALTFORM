import { NextRequest } from "next/server";
import { prisma } from "../../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../../../backend/auth/http-boundary";
import { changeDriverAvailability } from "../../../../../../../backend/orders/driver-availability-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["driver:availability:ip:" + ip, "driver:availability:user:" + actor.userId],
    { maxAttempts: 20, windowSeconds: 60, blockSeconds: 300 },
  );
  if (!limits.allowed) return authJson(
    { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
    limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
  );

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  if (Object.keys(input).length !== 1 || typeof input.status !== "string" ||
      (input.status !== "AVAILABLE" && input.status !== "OFFLINE")) {
    return authJson({ error: "INVALID_DRIVER_STATUS" }, 422);
  }

  try {
    const result = await changeDriverAvailability(prisma, actor, input.status);
    if (!result.ok) {
      const status = result.code === "NOT_AUTHORIZED" ? 403
        : result.code === "DRIVER_NOT_FOUND" ? 404
        : result.code === "CONCURRENT_CHANGE" ? 409 : 422;
      return authJson({ error: result.code }, status);
    }
    return authJson({
      driver: {
        status: result.status,
        changedAt: result.changedAt.toISOString(),
        replayed: result.replayed,
      },
    });
  } catch {
    return authJson({ error: "DRIVER_AVAILABILITY_UNAVAILABLE" }, 503);
  }
}
