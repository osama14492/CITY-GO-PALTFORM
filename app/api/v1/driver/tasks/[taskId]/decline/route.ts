import { NextRequest } from "next/server";
import { prisma } from "../../../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../../../../backend/auth/http-boundary";
import { declineDriverTask } from "../../../../../../../../backend/orders/driver-task-decline-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> },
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
    ["driver:task:decline:ip:" + ip, "driver:task:decline:user:" + actor.userId],
    { maxAttempts: 10, windowSeconds: 60, blockSeconds: 300 },
  );
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  const { taskId } = await context.params;
  try {
    const result = await declineDriverTask(prisma, actor, taskId);
    if (!result.ok) {
      const status = result.code === "NOT_FOUND" ? 404
        : result.code === "INVALID_ID" ? 400
        : result.code === "NOT_AUTHORIZED" ? 403
        : result.code === "CONCURRENT_CHANGE" ? 409 : 422;
      return authJson({ error: result.code }, status);
    }
    return authJson({
      task: {
        id: result.taskId,
        orderId: result.orderId,
        status: "OFFERED",
        declinedAt: result.declinedAt.toISOString(),
      },
      driver: { status: "AVAILABLE" },
      order: { status: "READY_FOR_PICKUP" },
    });
  } catch {
    return authJson({ error: "DRIVER_TASK_DECLINE_UNAVAILABLE" }, 503);
  }
}
