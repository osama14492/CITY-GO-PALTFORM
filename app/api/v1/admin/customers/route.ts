import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canManage(actor: Awaited<ReturnType<typeof resolveRequestActor>>) {
  return Boolean(actor && actor.roles.includes("OPERATIONS_ADMIN") && hasPermission(actor, "user:suspend"));
}

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!canManage(actor)) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);

  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page") ?? "1", 10) || 1));
  const pageSize = Math.max(1, Math.min(50, Number.parseInt(params.get("pageSize") ?? "20", 10) || 20));
  const status = params.get("status") ?? "ALL";
  const search = (params.get("search") ?? "").trim().slice(0, 100);
  if (!["ALL", "ACTIVE", "PENDING", "SUSPENDED"].includes(status)) return authJson({ error: "INVALID_STATUS" }, 400);

  const where = {
    roles: { some: { role: { code: "CUSTOMER" } } },
    ...(status === "ALL" ? {} : { status: status as "ACTIVE" | "PENDING" | "SUSPENDED" }),
    ...(search ? { OR: [
      { displayName: { contains: search, mode: "insensitive" as const } },
      { email: { contains: search, mode: "insensitive" as const } },
      { phone: { contains: search } },
    ] } : {}),
  };

  try {
    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true, displayName: true, email: true, phone: true, status: true, isGuest: true, createdAt: true,
          _count: { select: { placedOrders: true } },
        },
      }),
    ]);
    return authJson({
      customers: users.map((user) => ({
        id: user.id, displayName: user.displayName, email: user.email, phone: user.phone,
        status: user.status, isGuest: user.isGuest, createdAt: user.createdAt.toISOString(),
        orderCount: user._count.placedOrders,
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    });
  } catch {
    return authJson({ error: "CUSTOMERS_UNAVAILABLE" }, 503);
  }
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
  const userId = typeof input.userId === "string" ? input.userId : "";
  const action = input.action;
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
  if (!uuidPattern.test(userId)) return authJson({ error: "INVALID_USER_ID" }, 400);
  if (action !== "SUSPEND" && action !== "REACTIVATE") return authJson({ error: "INVALID_ACTION" }, 400);
  if (reason.length < 5) return authJson({ error: "REASON_REQUIRED" }, 400);
  if (userId === actor.userId) return authJson({ error: "SELF_ACTION_NOT_ALLOWED" }, 403);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, status: true, isGuest: true, roles: { select: { role: { select: { code: true } } } } },
      });
      if (!target || target.isGuest || !target.roles.some((entry) => entry.role.code === "CUSTOMER")) return { kind: "NOT_FOUND" as const };
      // Never allow this customer-management endpoint to suspend or reactivate a staff/admin identity.
      if (target.roles.some((entry) => entry.role.code !== "CUSTOMER")) return { kind: "PROTECTED_ACCOUNT" as const };
      const expected = action === "SUSPEND" ? "ACTIVE" : "SUSPENDED";
      const next = action === "SUSPEND" ? "SUSPENDED" : "ACTIVE";
      if (target.status !== expected) return { kind: "CONFLICT" as const, status: target.status };
      const changed = await tx.user.updateMany({ where: { id: userId, status: expected }, data: { status: next } });
      if (changed.count !== 1) return { kind: "CONFLICT" as const };
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: action === "SUSPEND" ? "CUSTOMER_SUSPENDED_BY_OPERATIONS" : "CUSTOMER_REACTIVATED_BY_OPERATIONS",
          entityType: "USER", entityId: userId,
          metadata: { previousStatus: expected, status: next, reason },
        },
      });
      return { kind: "OK" as const, status: next };
    });
    if (result.kind === "NOT_FOUND") return authJson({ error: "CUSTOMER_NOT_FOUND" }, 404);
    if (result.kind === "PROTECTED_ACCOUNT") return authJson({ error: "PROTECTED_ACCOUNT" }, 403);
    if (result.kind === "CONFLICT") return authJson({ error: "CUSTOMER_STATUS_CONFLICT", status: result.status ?? null }, 409);
    return authJson({ ok: true, customer: { id: userId, status: result.status } });
  } catch {
    return authJson({ error: "CUSTOMER_STATUS_UPDATE_UNAVAILABLE" }, 503);
  }
}
