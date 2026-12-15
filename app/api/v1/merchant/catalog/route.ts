import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { hasMerchantPermission } from "../../../../../backend/auth/authorization";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../backend/auth/http-boundary";
import { parseMerchantProductInput } from "../../../../../backend/merchant/product-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);

  const merchantId = request.nextUrl.searchParams.get("merchantId") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(merchantId)) {
    return authJson({ error: "INVALID_MERCHANT_ID" }, 400);
  }
  if (!hasMerchantPermission(actor, merchantId, "catalog:read")) {
    return authJson({ error: "FORBIDDEN" }, 403);
  }

  try {
    const [merchant, categories, products] = await prisma.$transaction([
      prisma.merchant.findFirst({
        where: { id: merchantId, status: "ACTIVE" },
        select: { id: true, displayName: true, slug: true },
      }),
      prisma.category.findMany({
        where: { products: { some: { merchantId } } },
        select: { id: true, nameAr: true, nameEn: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
      }),
      prisma.product.findMany({
        where: { merchantId },
        select: {
          id: true, categoryId: true, nameAr: true, nameEn: true, description: true,
          priceMinor: true, currency: true, status: true, updatedAt: true,
          category: { select: { id: true, nameAr: true, nameEn: true } },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        take: 200,
      }),
    ]);
    if (!merchant) return authJson({ error: "MERCHANT_NOT_FOUND" }, 404);

    return authJson({
      merchant,
      categories,
      products: products.map((product) => ({
        ...product,
        priceMinor: product.priceMinor.toString(),
        updatedAt: product.updatedAt.toISOString(),
      })),
      pagination: { limit: 200, returned: products.length },
    });
  } catch {
    return authJson({ error: "MERCHANT_CATALOG_UNAVAILABLE" }, 503);
  }
}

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
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["merchant:catalog:create:ip:" + ip, "merchant:catalog:create:user:" + actor.userId],
    { maxAttempts: 30, windowSeconds: 60, blockSeconds: 300 },
  );
  if (!limits.allowed) return authJson(
    { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
    limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
  );

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const raw = body as Record<string, unknown>;
  const merchantId = raw.merchantId;
  if (typeof merchantId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(merchantId)) {
    return authJson({ error: "INVALID_MERCHANT_ID" }, 400);
  }
  if (!hasMerchantPermission(actor, merchantId, "catalog:manage")) return authJson({ error: "FORBIDDEN" }, 403);
  const { merchantId: _ignored, ...productInput } = raw;
  const parsed = parseMerchantProductInput(productInput);
  if (!parsed.valid) return authJson({ error: parsed.reason }, 422);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const merchant = await tx.merchant.findFirst({
        where: { id: merchantId, status: "ACTIVE" }, select: { id: true },
      });
      if (!merchant) return null;
      if (parsed.value.categoryId) {
        const category = await tx.category.findUnique({ where: { id: parsed.value.categoryId }, select: { id: true } });
        if (!category) return null;
      }
      const product = await tx.product.create({
        data: {
          merchantId,
          nameAr: parsed.value.nameAr!,
          nameEn: parsed.value.nameEn!,
          description: parsed.value.description ?? null,
          priceMinor: BigInt(parsed.value.priceMinor!),
          currency: parsed.value.currency!,
          categoryId: parsed.value.categoryId ?? null,
          status: parsed.value.status ?? "DRAFT",
        },
        select: { id: true, merchantId: true, categoryId: true, nameAr: true, nameEn: true, description: true, priceMinor: true, currency: true, status: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId, action: "MERCHANT_PRODUCT_CREATED",
          entityType: "PRODUCT", entityId: product.id,
          metadata: { merchantId, status: product.status, currency: product.currency },
        },
      });
      return product;
    });
    if (!result) return authJson({ error: "MERCHANT_OR_CATEGORY_NOT_FOUND" }, 404);
    return authJson({
      product: { ...result, priceMinor: result.priceMinor.toString(), createdAt: result.createdAt.toISOString() },
    }, 201);
  } catch {
    return authJson({ error: "PRODUCT_CREATE_UNAVAILABLE" }, 503);
  }
}
