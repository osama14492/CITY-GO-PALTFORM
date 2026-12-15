import { NextRequest } from "next/server";
import { prisma } from "../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../backend/auth/http-boundary";
import { createOrder } from "../../../../backend/orders/order-creation-service";
import { createDatabaseDeliveryResolver } from "../../../../backend/orders/database-delivery-resolver";
import type { CreateOrderInput } from "../../../../backend/orders/order-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function serverDeliveryFee(): bigint | null {
  const configured = process.env.CITYGO_DELIVERY_FEE_MINOR;
  if (!configured || !/^\d{1,15}$/.test(configured)) return null;
  try { return BigInt(configured); } catch { return null; }
}

const deliveryResolver = createDatabaseDeliveryResolver(() => serverDeliveryFee());

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 24_576) return authJson({ error: "INVALID_REQUEST" }, 413);

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["order:create:ip:" + ip, "order:create:user:" + actor.userId],
    { maxAttempts: 20, windowSeconds: 60, blockSeconds: 300 },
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

  try {
    const result = await createOrder(
      prisma,
      actor,
      body as CreateOrderInput,
      request.headers.get("idempotency-key"),
      deliveryResolver,
    );
    if (!result.ok) return authJson({ error: result.code }, result.statusCode);
    return authJson({ ...result.body, replayed: result.replayed }, result.statusCode);
  } catch {
    return authJson({ error: "ORDER_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
