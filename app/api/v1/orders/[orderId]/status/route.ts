import { NextRequest } from "next/server";
import { OrderStatus } from "@prisma/client";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../../backend/auth/http-boundary";
import { transitionOrder } from "../../../../../../backend/orders/order-transition-service";
import { ORDER_STATUSES } from "../../../../../../backend/orders/order-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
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
    ["order:transition:ip:" + ip, "order:transition:user:" + actor.userId],
    { maxAttempts: 30, windowSeconds: 60, blockSeconds: 300 },
  );
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== "status" && key !== "reason")) {
    return authJson({ error: "INVALID_REQUEST" }, 400);
  }
  if (typeof input.status !== "string" || !ORDER_STATUSES.includes(input.status as typeof ORDER_STATUSES[number])) {
    return authJson({ error: "INVALID_ORDER_STATUS" }, 400);
  }
  if (input.reason !== undefined && (typeof input.reason !== "string" || input.reason.length > 500)) {
    return authJson({ error: "INVALID_REASON" }, 400);
  }

  const { orderId } = await context.params;
  try {
    const result = await transitionOrder(prisma, actor, {
      orderId,
      to: input.status as OrderStatus,
      reason: input.reason as string | undefined,
    });
    if (!result.ok) {
      const status = result.code === "NOT_FOUND" ? 404
        : result.code === "INVALID_ORDER_ID" ? 400
        : result.code === "MFA_REQUIRED" ? 403
        : result.code === "NOT_AUTHORIZED" ? 403
        : result.code === "CONCURRENT_CHANGE" ? 409 : 422;
      return authJson({ error: result.code }, status);
    }
    return authJson({
      order: {
        id: result.orderId,
        previousStatus: result.from,
        status: result.to,
        changedAt: result.changedAt.toISOString(),
      },
    });
  } catch {
    return authJson({ error: "ORDER_TRANSITION_UNAVAILABLE" }, 503);
  }
}
