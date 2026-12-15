import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import { hasMerchantPermission } from "../../../../../../backend/auth/authorization";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";

async function authorizedMerchant(request: NextRequest, merchantId: string) {
  const config = getAuthHttpConfig();
  if (!config) return { response: authJson({ error: "AUTH_NOT_CONFIGURED" }, 503) } as const;
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return { response: authJson({ error: "UNAUTHENTICATED" }, 401) } as const;
  if (!UUID_PATTERN.test(merchantId) || !hasMerchantPermission(actor, merchantId, "team:manage")) {
    return { response: authJson({ error: "FORBIDDEN" }, 403) } as const;
  }
  return { actor, config } as const;
}

export async function GET(request: NextRequest, context: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await context.params;
  const access = await authorizedMerchant(request, merchantId);
  if ("response" in access) return access.response;
  try {
    const merchant = await prisma.merchant.findUnique({
      where: { id: merchantId },
      select: { id: true, legalName: true, displayName: true, phone: true, status: true, slug: true, logoUrl: true, coverUrl: true, openingHours: true, serviceAreas: { select: { id: true, name: true, city: true, isActive: true } }, updatedAt: true },
    });
    if (!merchant) return authJson({ error: "MERCHANT_NOT_FOUND" }, 404);
    const availableAreas = await prisma.serviceArea.findMany({ where: { isActive: true }, select: { id: true, name: true, city: true }, orderBy: [{ city: "asc" }, { name: "asc" }] });
    return authJson({ merchant: { ...merchant, updatedAt: merchant.updatedAt.toISOString() }, availableAreas });
  } catch {
    return authJson({ error: "MERCHANT_PROFILE_UNAVAILABLE" }, 503);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await context.params;
  const access = await authorizedMerchant(request, merchantId);
  if ("response" in access) return access.response;
  if (!hasTrustedOrigin(request, access.config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  const legalName = clean(input.legalName, 160);
  const displayName = clean(input.displayName, 100);
  const phone = clean(input.phone, 24);
  if (legalName.length < 2 || displayName.length < 2 || (phone && !/^\+?[0-9 ()-]{7,24}$/.test(phone))) {
    return authJson({ error: "INVALID_INPUT" }, 400);
  }

  const validUrl = (value: unknown) => value === null || value === "" || (typeof value === "string" && value.length <= 2048 && /^https:\/\//i.test(value) && !/[\s<>]/.test(value));
  const validHours = (value: unknown) => value === null || (Array.isArray(value) && value.length === 7 && value.every((day) => day && typeof day === "object" && typeof day.closed === "boolean" && (day.closed || (typeof day.open === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(day.open) && typeof day.close === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(day.close) && day.open !== day.close))));
  if (Object.prototype.hasOwnProperty.call(input, "logoUrl") && !validUrl(input.logoUrl) || Object.prototype.hasOwnProperty.call(input, "coverUrl") && !validUrl(input.coverUrl) || Object.prototype.hasOwnProperty.call(input, "openingHours") && !validHours(input.openingHours)) return authJson({ error: "INVALID_STORE_SETTINGS" }, 400);
  let serviceAreaIds: string[] | undefined;
  if (Object.prototype.hasOwnProperty.call(input, "serviceAreaIds")) {
    if (!Array.isArray(input.serviceAreaIds) || input.serviceAreaIds.length > 100 || !input.serviceAreaIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) || new Set(input.serviceAreaIds).size !== input.serviceAreaIds.length) return authJson({ error: "INVALID_SERVICE_AREAS" }, 400);
    serviceAreaIds = input.serviceAreaIds as string[];
    if (serviceAreaIds.length && await prisma.serviceArea.count({ where: { id: { in: serviceAreaIds }, isActive: true } }) !== serviceAreaIds.length) return authJson({ error: "SERVICE_AREA_UNAVAILABLE" }, 400);
  }
  try {
    const merchant = await prisma.$transaction(async (tx) => {
      const updated = await tx.merchant.update({
        where: { id: merchantId },
        data: { legalName, displayName, phone: phone || null,
          ...(Object.prototype.hasOwnProperty.call(input, "logoUrl") ? { logoUrl: input.logoUrl as string | null } : {}),
          ...(Object.prototype.hasOwnProperty.call(input, "coverUrl") ? { coverUrl: input.coverUrl as string | null } : {}),
          ...(Object.prototype.hasOwnProperty.call(input, "openingHours") ? { openingHours: input.openingHours === null ? Prisma.DbNull : input.openingHours as Prisma.InputJsonValue } : {}),
          ...(serviceAreaIds !== undefined ? { serviceAreas: { set: serviceAreaIds.map((id) => ({ id })) } } : {}) },
        select: { id: true, legalName: true, displayName: true, phone: true, status: true, slug: true, logoUrl: true, coverUrl: true, openingHours: true, serviceAreas: { select: { id: true, name: true, city: true, isActive: true } }, updatedAt: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: access.actor.userId, action: "MERCHANT_PROFILE_UPDATED",
          entityType: "MERCHANT", entityId: merchantId,
          metadata: { changedFields: ["legalName", "displayName", "phone", ...["logoUrl", "coverUrl", "openingHours"].filter((key) => Object.prototype.hasOwnProperty.call(input, key)), ...(serviceAreaIds !== undefined ? ["serviceAreas"] : [])] },
        },
      });
      return updated;
    });
    return authJson({ ok: true, merchant: { ...merchant, updatedAt: merchant.updatedAt.toISOString() } });
  } catch {
    return authJson({ error: "MERCHANT_PROFILE_UPDATE_UNAVAILABLE" }, 503);
  }
}
