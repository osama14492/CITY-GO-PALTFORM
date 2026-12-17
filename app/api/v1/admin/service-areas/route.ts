import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";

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
  const search = (request.nextUrl.searchParams.get("search") ?? "").trim().slice(0, 100);
  try {
    const areas = await prisma.serviceArea.findMany({
      where: search ? { OR: [
        { name: { contains: search, mode: "insensitive" } },
        { city: { contains: search, mode: "insensitive" } },
      ] } : {},
      take: 200, orderBy: [{ city: "asc" }, { name: "asc" }],
      select: { id: true, name: true, city: true, isActive: true, createdAt: true,
        _count: { select: { orders: true, merchants: true } } },
    });
    return authJson({ serviceAreas: areas.map((a) => ({
      id: a.id, name: a.name, city: a.city, isActive: a.isActive, createdAt: a.createdAt.toISOString(),
      orderCount: a._count.orders, merchantCount: a._count.merchants,
    })) });
  } catch { return authJson({ error: "SERVICE_AREAS_UNAVAILABLE" }, 503); }
}

export async function POST(request: NextRequest) {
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
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 100) : "";
  const city = typeof input.city === "string" ? input.city.trim().slice(0, 100) : "Hurghada";
  if (name.length < 2 || city.length < 2) return authJson({ error: "INVALID_AREA" }, 400);
  try {
    const existing = await prisma.serviceArea.findFirst({ where: { name: { equals: name, mode: "insensitive" }, city: { equals: city, mode: "insensitive" } }, select: { id: true } });
    if (existing) return authJson({ error: "SERVICE_AREA_EXISTS" }, 409);
    const area = await prisma.$transaction(async (tx) => {
      const created = await tx.serviceArea.create({ data: { name, city, isActive: false }, select: { id: true, name: true, city: true, isActive: true, createdAt: true } });
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "SERVICE_AREA_CREATED", entityType: "SERVICE_AREA", entityId: created.id, metadata: { name, city } } });
      return created;
    });
    return authJson({ serviceArea: { ...area, createdAt: area.createdAt.toISOString() } }, 201);
  } catch { return authJson({ error: "SERVICE_AREA_CREATE_UNAVAILABLE" }, 503); }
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
  const id = typeof input.id === "string" ? input.id : "";
  const isActive = input.isActive;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || typeof isActive !== "boolean") return authJson({ error: "INVALID_REQUEST" }, 400);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.serviceArea.findUnique({ where: { id }, select: { id: true, isActive: true } });
      if (!current) return null;
      const changed = await tx.serviceArea.updateMany({ where: { id, isActive: current.isActive }, data: { isActive } });
      if (changed.count !== 1) return { conflict: true as const };
      await tx.auditLog.create({ data: { actorId: actor.userId, action: isActive ? "SERVICE_AREA_ACTIVATED" : "SERVICE_AREA_PAUSED", entityType: "SERVICE_AREA", entityId: id, metadata: { previousStatus: current.isActive, isActive } } });
      return { id, isActive };
    });
    if (!result) return authJson({ error: "SERVICE_AREA_NOT_FOUND" }, 404);
    if ("conflict" in result) return authJson({ error: "SERVICE_AREA_STATUS_CONFLICT" }, 409);
    return authJson({ ok: true, serviceArea: result });
  } catch { return authJson({ error: "SERVICE_AREA_UPDATE_UNAVAILABLE" }, 503); }
}
