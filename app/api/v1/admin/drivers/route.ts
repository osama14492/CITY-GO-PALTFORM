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
  return Boolean(actor && actor.roles.includes("OPERATIONS_ADMIN") && hasPermission(actor, "order:manage:merchant"));
}

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!canManage(actor)) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  const params = request.nextUrl.searchParams;
  const status = params.get("status") ?? "ALL";
  const search = (params.get("search") ?? "").trim().slice(0, 100);
  if (!["ALL", "OFFLINE", "AVAILABLE", "BUSY", "SUSPENDED"].includes(status)) return authJson({ error: "INVALID_STATUS" }, 400);
  try {
    const drivers = await prisma.driverProfile.findMany({
      where: {
        ...(status === "ALL" ? {} : { status: status as "OFFLINE" | "AVAILABLE" | "BUSY" | "SUSPENDED" }),
        user: {
          roles: { some: { role: { code: "DRIVER" } } },
          ...(search ? { OR: [
            { displayName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { phone: { contains: search } },
          ] } : {}),
        },
      },
      take: 200, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true, status: true, createdAt: true,
        user: { select: { id: true, displayName: true, email: true, phone: true, status: true, createdAt: true } },
        _count: { select: { tasks: true } },
        tasks: { where: { status: { in: ["ASSIGNED", "ACCEPTED", "PICKED_UP"] } }, select: { id: true } },
      },
    });
    return authJson({ drivers: drivers.map((d) => ({
      id: d.id, status: d.status, createdAt: d.createdAt.toISOString(),
      user: { ...d.user, createdAt: d.user.createdAt.toISOString() },
      totalTasks: d._count.tasks, activeTasks: d.tasks.length,
    })) });
  } catch { return authJson({ error: "DRIVERS_UNAVAILABLE" }, 503); }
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
  const driverProfileId = typeof input.driverProfileId === "string" ? input.driverProfileId : "";
  const action = input.action;
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
  if (!uuidPattern.test(driverProfileId)) return authJson({ error: "INVALID_DRIVER_ID" }, 400);
  if (action !== "SUSPEND" && action !== "REACTIVATE") return authJson({ error: "INVALID_ACTION" }, 400);
  if (reason.length < 5) return authJson({ error: "REASON_REQUIRED" }, 400);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.driverProfile.findUnique({
        where: { id: driverProfileId },
        select: { id: true, status: true, userId: true, tasks: { where: { status: { in: ["ASSIGNED", "ACCEPTED", "PICKED_UP"] } }, select: { id: true } },
          user: { select: { roles: { select: { role: { select: { code: true } } } } } },
        },
      });
      if (!target || !target.user.roles.some((entry) => entry.role.code === "DRIVER")) return { kind: "NOT_FOUND" as const };
      if (action === "SUSPEND" && target.tasks.length) return { kind: "ACTIVE_TASKS" as const };
      const expected = action === "SUSPEND" ? target.status : "SUSPENDED";
      if (action === "SUSPEND" && target.status === "SUSPENDED") return { kind: "CONFLICT" as const };
      if (action === "REACTIVATE" && target.status !== "SUSPENDED") return { kind: "CONFLICT" as const };
      const next = action === "SUSPEND" ? "SUSPENDED" : "OFFLINE";
      const changed = await tx.driverProfile.updateMany({ where: { id: driverProfileId, status: expected }, data: { status: next } });
      if (changed.count !== 1) return { kind: "CONFLICT" as const };
      await tx.auditLog.create({ data: {
        actorId: actor.userId, action: action === "SUSPEND" ? "DRIVER_SUSPENDED_BY_OPERATIONS" : "DRIVER_REACTIVATED_BY_OPERATIONS",
        entityType: "DRIVER_PROFILE", entityId: driverProfileId,
        metadata: { previousStatus: expected, status: next, reason },
      } });
      return { kind: "OK" as const, status: next };
    });
    if (result.kind === "NOT_FOUND") return authJson({ error: "DRIVER_NOT_FOUND" }, 404);
    if (result.kind === "ACTIVE_TASKS") return authJson({ error: "DRIVER_HAS_ACTIVE_TASKS" }, 409);
    if (result.kind === "CONFLICT") return authJson({ error: "DRIVER_STATUS_CONFLICT" }, 409);
    return authJson({ ok: true, driver: { id: driverProfileId, status: result.status } });
  } catch { return authJson({ error: "DRIVER_STATUS_UPDATE_UNAVAILABLE" }, 503); }
}
