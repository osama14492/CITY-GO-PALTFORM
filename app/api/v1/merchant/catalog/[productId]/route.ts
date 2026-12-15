import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import { hasMerchantPermission } from "../../../../../../backend/auth/authorization";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../../backend/auth/http-boundary";
import { parseMerchantProductInput } from "../../../../../../backend/merchant/product-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ productId: string }> },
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
    ["merchant:catalog:update:ip:" + ip, "merchant:catalog:update:user:" + actor.userId],
    { maxAttempts: 40, windowSeconds: 60, blockSeconds: 300 },
  );
  if (!limits.allowed) return authJson(
    { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
    limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
  );

  const { productId } = await context.params;
  if (!UUID.test(productId)) return authJson({ error: "INVALID_PRODUCT_ID" }, 400);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  const parsed = parseMerchantProductInput(body, true);
  if (!parsed.valid) return authJson({ error: parsed.reason }, 422);

  try {
    const current = await prisma.product.findUnique({
      where: { id: productId }, select: { id: true, merchantId: true },
    });
    if (!current) return authJson({ error: "PRODUCT_NOT_FOUND" }, 404);
    if (!hasMerchantPermission(actor, current.merchantId, "catalog:manage")) return authJson({ error: "FORBIDDEN" }, 403);
    if (parsed.value.categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: parsed.value.categoryId }, select: { id: true },
      });
      if (!category) return authJson({ error: "CATEGORY_NOT_FOUND" }, 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const product = await tx.product.updateMany({
        where: { id: productId, merchantId: current.merchantId },
        data: {
          ...(parsed.value.nameAr !== undefined ? { nameAr: parsed.value.nameAr } : {}),
          ...(parsed.value.nameEn !== undefined ? { nameEn: parsed.value.nameEn } : {}),
          ...(parsed.value.description !== undefined ? { description: parsed.value.description } : {}),
          ...(parsed.value.priceMinor !== undefined ? { priceMinor: BigInt(parsed.value.priceMinor) } : {}),
          ...(parsed.value.currency !== undefined ? { currency: parsed.value.currency } : {}),
          ...(parsed.value.categoryId !== undefined ? { categoryId: parsed.value.categoryId } : {}),
          ...(parsed.value.status !== undefined ? { status: parsed.value.status } : {}),
        },
      });
      if (product.count !== 1) return null;
      const saved = await tx.product.findUnique({
        where: { id: productId },
        select: { id: true, merchantId: true, categoryId: true, nameAr: true, nameEn: true, description: true, priceMinor: true, currency: true, status: true, updatedAt: true },
      });
      if (!saved) return null;
      await tx.auditLog.create({
        data: {
          actorId: actor.userId, action: "MERCHANT_PRODUCT_UPDATED",
          entityType: "PRODUCT", entityId: saved.id,
          metadata: { merchantId: saved.merchantId, changedFields: Object.keys(parsed.value) },
        },
      });
      return saved;
    });
    if (!updated) return authJson({ error: "PRODUCT_NOT_FOUND" }, 404);
    return authJson({
      product: { ...updated, priceMinor: updated.priceMinor.toString(), updatedAt: updated.updatedAt.toISOString() },
    });
  } catch {
    return authJson({ error: "PRODUCT_UPDATE_UNAVAILABLE" }, 503);
  }
}
