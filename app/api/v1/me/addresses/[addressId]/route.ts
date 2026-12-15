import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../../backend/auth/authorization";
import { parseAddressInput } from "../../../../../../backend/profile/profile-input";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function resolveWriteActor(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return { error: authJson({ error: "AUTH_NOT_CONFIGURED" }, 503) } as const;
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return { error: authJson({ error: "FORBIDDEN" }, 403) } as const;
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return { error: authJson({ error: "CSRF_VALIDATION_FAILED" }, 403) } as const;
  }
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return { error: authJson({ error: "UNAUTHENTICATED" }, 401) } as const;
  if (!hasPermission(actor, "address:write:self")) return { error: authJson({ error: "FORBIDDEN" }, 403) } as const;
  const ip = trustedClientIp(request);
  if (!ip) return { error: authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503) } as const;
  return { config, actor, ip } as const;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ addressId: string }> },
) {
  const auth = await resolveWriteActor(request);
  if ("error" in auth) return auth.error;
  const { addressId } = await context.params;
  if (!UUID.test(addressId)) return authJson({ error: "ADDRESS_NOT_FOUND" }, 404);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 16_384) return authJson({ error: "INVALID_REQUEST" }, 413);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  const parsed = parseAddressInput(body, true);
  if (!parsed.valid) return authJson({ error: parsed.reason }, 400);

  const limits = await applyAuthRateLimits(
    ["address:update:ip:" + auth.ip, "address:update:user:" + auth.actor.userId],
    { maxAttempts: 30, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) {
    return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const changed = await tx.address.updateMany({
        where: { id: addressId, userId: auth.actor.userId },
        data: parsed.value,
      });
      if (changed.count !== 1) return null;
      const updated = await tx.address.findFirst({
        where: { id: addressId, userId: auth.actor.userId },
        select: {
          id: true, label: true, recipient: true, phone: true, addressLine: true,
          area: true, city: true, instructions: true, latitude: true, longitude: true, createdAt: true,
        },
      });
      await tx.auditLog.create({
        data: { actorId: auth.actor.userId, action: "CUSTOMER_ADDRESS_UPDATED", entityType: "Address", entityId: addressId },
      });
      return updated;
    });
    if (!result) return authJson({ error: "ADDRESS_NOT_FOUND" }, 404);
    return authJson({
      ok: true,
      address: {
        ...result,
        latitude: result.latitude?.toString() ?? null,
        longitude: result.longitude?.toString() ?? null,
        createdAt: result.createdAt.toISOString(),
      },
    });
  } catch {
    return authJson({ error: "ADDRESS_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ addressId: string }> },
) {
  const auth = await resolveWriteActor(request);
  if ("error" in auth) return auth.error;
  const { addressId } = await context.params;
  if (!UUID.test(addressId)) return authJson({ error: "ADDRESS_NOT_FOUND" }, 404);

  const limits = await applyAuthRateLimits(
    ["address:delete:ip:" + auth.ip, "address:delete:user:" + auth.actor.userId],
    { maxAttempts: 15, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) {
    return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { id: addressId, userId: auth.actor.userId },
        select: { id: true },
      });
      if (!address) return "NOT_FOUND" as const;
      const linkedOrders = await tx.order.count({ where: { addressId } });
      if (linkedOrders > 0) return "IN_USE" as const;
      const removed = await tx.address.deleteMany({ where: { id: addressId, userId: auth.actor.userId } });
      if (removed.count !== 1) return "NOT_FOUND" as const;
      await tx.auditLog.create({
        data: { actorId: auth.actor.userId, action: "CUSTOMER_ADDRESS_DELETED", entityType: "Address", entityId: addressId },
      });
      return "DELETED" as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result === "NOT_FOUND") return authJson({ error: "ADDRESS_NOT_FOUND" }, 404);
    if (result === "IN_USE") return authJson({ error: "ADDRESS_IN_USE" }, 409);
    return authJson({ ok: true });
  } catch {
    return authJson({ error: "ADDRESS_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
