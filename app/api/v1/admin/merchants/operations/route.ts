import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../../backend/auth/http-boundary";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function canManage(actor: Awaited<ReturnType<typeof resolveRequestActor>>) {
  return Boolean(actor && actor.roles.includes("OPERATIONS_ADMIN") && hasPermission(actor, "merchant:approve"));
}
export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!canManage(actor)) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  const rawStatus = request.nextUrl.searchParams.get("status") ?? "ALL";
  if (!["ALL", "ACTIVE", "PAUSED"].includes(rawStatus)) return authJson({ error: "INVALID_STATUS" }, 400);
  try {
    const merchants = await prisma.merchant.findMany({
      where: rawStatus === "ALL" ? { status: { in: ["ACTIVE", "PAUSED"] } } : { status: rawStatus as "ACTIVE" | "PAUSED" },
      orderBy: [{ updatedAt: "desc" }, { displayName: "asc" }], take: 200,
      select: {
        id: true, legalName: true, displayName: true, slug: true, phone: true, status: true,
        logoUrl: true, coverUrl: true, updatedAt: true,
        members: { where: { memberRole: "OWNER" }, take: 1,
          select: { user: { select: { id: true, displayName: true, email: true, phone: true } } } },
        serviceAreas: { select: { id: true, name: true, city: true, isActive: true }, orderBy: { name: "asc" } },
        _count: { select: { products: true, orders: true } },
      },
    });
    return authJson({ merchants: merchants.map((m) => ({
      id: m.id, legalName: m.legalName, displayName: m.displayName, slug: m.slug,
      phone: m.phone, status: m.status, logoUrl: m.logoUrl, coverUrl: m.coverUrl,
      updatedAt: m.updatedAt.toISOString(), owner: m.members[0]?.user ?? null,
      serviceAreas: m.serviceAreas, productCount: m._count.products, orderCount: m._count.orders,
    })) });
  } catch { return authJson({ error: "MERCHANT_OPERATIONS_UNAVAILABLE" }, 503); }
}
export async function PATCH(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!canManage(actor)) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  const merchantId = typeof input.merchantId === "string" ? input.merchantId : "";
  const action = input.action;
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(merchantId)) return authJson({ error: "INVALID_MERCHANT_ID" }, 400);
  if (action !== "PAUSE" && action !== "ACTIVATE") return authJson({ error: "INVALID_ACTION" }, 400);
  if (action === "PAUSE" && reason.length < 5) return authJson({ error: "PAUSE_REASON_REQUIRED" }, 400);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.merchant.findUnique({ where: { id: merchantId }, select: { id: true, status: true } });
      const expected = action === "PAUSE" ? "ACTIVE" : "PAUSED";
      const next = action === "PAUSE" ? "PAUSED" : "ACTIVE";
      if (!current) return { kind: "NOT_FOUND" as const };
      if (current.status !== expected) return { kind: "CONFLICT" as const, status: current.status };
      const changed = await tx.merchant.updateMany({ where: { id: merchantId, status: expected }, data: { status: next } });
      if (changed.count !== 1) return { kind: "CONFLICT" as const };
      await tx.auditLog.create({ data: {
        actorId: actor.userId,
        action: action === "PAUSE" ? "MERCHANT_PAUSED_BY_OPERATIONS" : "MERCHANT_REACTIVATED_BY_OPERATIONS",
        entityType: "MERCHANT", entityId: merchantId,
        metadata: { previousStatus: expected, status: next, reason: reason || null },
      } });
      return { kind: "OK" as const, status: next };
    });
    if (result.kind === "NOT_FOUND") return authJson({ error: "MERCHANT_NOT_FOUND" }, 404);
    if (result.kind === "CONFLICT") return authJson({ error: "MERCHANT_STATUS_CONFLICT", status: result.status ?? null }, 409);
    return authJson({ ok: true, merchant: { id: merchantId, status: result.status } });
  } catch { return authJson({ error: "MERCHANT_STATUS_UPDATE_UNAVAILABLE" }, 503); }
}
