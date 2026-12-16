import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { prisma } from "../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../backend/auth/request-actor";
import type { AuthenticatedActor } from "../../../../backend/auth/authorization";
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

function stableGuestId(secret: string, ip: string, key: string): string {
  const hex = createHmac("sha256", secret).update(ip + ":" + key).digest("hex").slice(0, 32).split("");
  hex[12] = "4";
  hex[16] = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  const value = hex.join("");
  return value.slice(0, 8) + "-" + value.slice(8, 12) + "-" + value.slice(12, 16) + "-" + value.slice(16, 20) + "-" + value.slice(20);
}

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 24_576) return authJson({ error: "INVALID_REQUEST" }, 413);

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as CreateOrderInput;

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const actorFromSession = await resolveRequestActor(request, prisma, config.accessSecret);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)) {
    return authJson({ error: "INVALID_IDEMPOTENCY_KEY" }, 400);
  }

  let actor: AuthenticatedActor | null = actorFromSession;
  let guestUserCreated = false;
  if (!actor) {
    const guest = input.guestContact;
    if (!guest || typeof guest.name !== "string" || typeof guest.phone !== "string" || input.fulfillmentType !== "PICKUP") {
      return authJson({ error: "GUEST_PICKUP_CONTACT_REQUIRED" }, 422);
    }
    const name = guest.name.trim();
    const phone = guest.phone.replace(/[\s()-]/g, "");
    if (name.length < 2 || name.length > 100 || !/^(?:0|\+20)1[0125][0-9]{8}$/.test(phone)) {
      return authJson({ error: "INVALID_GUEST_CONTACT" }, 422);
    }
    const guestId = stableGuestId(config.accessSecret, ip, idempotencyKey);
    const limits = await applyAuthRateLimits(
      ["order:create:ip:" + ip, "order:create:guest:" + guestId],
      { maxAttempts: 20, windowSeconds: 60, blockSeconds: 300 },
    );
    if (!limits.allowed) return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
    );
    try {
      const existing = await prisma.user.findUnique({ where: { id: guestId }, select: { id: true, isGuest: true } });
      if (!existing) {
        await prisma.user.create({
          data: {
            id: guestId, displayName: name, status: "ACTIVE", isGuest: true,
            roles: { create: { role: { connect: { code: "CUSTOMER" } } } },
            customer: { create: {} },
          },
        });
        guestUserCreated = true;
      } else if (!existing.isGuest) {
        return authJson({ error: "GUEST_SESSION_CONFLICT" }, 409);
      }
    } catch {
      return authJson({ error: "ORDER_TEMPORARILY_UNAVAILABLE" }, 503);
    }
    actor = { userId: guestId, roles: ["CUSTOMER"], merchantIds: [], mfaVerified: false };
  } else {
    const limits = await applyAuthRateLimits(
      ["order:create:ip:" + ip, "order:create:user:" + actor.userId],
      { maxAttempts: 20, windowSeconds: 60, blockSeconds: 300 },
    );
    if (!limits.allowed) return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
    );
  }

  try {
    const result = await createOrder(prisma, actor, input, idempotencyKey, deliveryResolver);
    if (!result.ok) {
      if (guestUserCreated) {
        await prisma.user.deleteMany({ where: { id: actor.userId, isGuest: true, placedOrders: { none: {} }, idempotencyRecords: { none: {} } } });
      }
      return authJson({ error: result.code }, result.statusCode);
    }
    return authJson({ ...result.body, replayed: result.replayed }, result.statusCode);
  } catch {
    if (guestUserCreated && actor) {
      try { await prisma.user.deleteMany({ where: { id: actor.userId, isGuest: true, placedOrders: { none: {} }, idempotencyRecords: { none: {} } } }); } catch { /* best-effort cleanup */ }
    }
    return authJson({ error: "ORDER_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
