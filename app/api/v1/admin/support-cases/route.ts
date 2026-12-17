import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!hasPermission(actor, "support:manage")) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  const status = request.nextUrl.searchParams.get("status") ?? "ALL";
  if (status !== "ALL" && !STATUSES.includes(status as typeof STATUSES[number])) return authJson({ error: "INVALID_STATUS" }, 400);
  try {
    const cases = await prisma.supportCase.findMany({
      where: status === "ALL" ? {} : { status: status as typeof STATUSES[number] },
      take: 100, orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true, orderId: true, status: true, subject: true, createdAt: true, updatedAt: true, resolvedAt: true,
        order: { select: { publicCode: true, status: true, currency: true, totalMinor: true, createdAt: true } },
        createdBy: { select: { displayName: true } },
        assignedTo: { select: { id: true, displayName: true } },
        _count: { select: { messages: true } },
        messages: { take: 3, orderBy: { createdAt: "desc" }, select: { id: true, body: true, createdAt: true, author: { select: { displayName: true } } } },
      },
    });
    return authJson({ cases: cases.map((c) => ({
      ...c, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString(),
      resolvedAt: c.resolvedAt?.toISOString() ?? null, order: { ...c.order, totalMinor: c.order.totalMinor.toString(), createdAt: c.order.createdAt.toISOString() },
      messages: c.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    })) });
  } catch { return authJson({ error: "SUPPORT_CASES_UNAVAILABLE" }, 503); }
}

export async function PATCH(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!hasPermission(actor, "support:manage")) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  const id = typeof input.id === "string" ? input.id : "";
  const status = input.status;
  if (!uuidPattern.test(id) || (status !== undefined && (typeof status !== "string" || !STATUSES.includes(status as typeof STATUSES[number])))) {
    return authJson({ error: "INVALID_REQUEST" }, 400);
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.supportCase.findUnique({ where: { id }, select: { id: true, status: true, assignedToId: true } });
      if (!current) return null;
      const nextStatus = status === undefined ? current.status : status as typeof STATUSES[number];
      const updated = await tx.supportCase.updateMany({
        where: { id, status: current.status, assignedToId: current.assignedToId },
        data: { status: nextStatus, assignedToId: current.assignedToId ?? actor.userId, resolvedAt: nextStatus === "RESOLVED" || nextStatus === "CLOSED" ? new Date() : null },
      });
      if (updated.count !== 1) throw new Error("SUPPORT_CASE_CONFLICT");
      await tx.auditLog.create({ data: {
        actorId: actor.userId, action: "SUPPORT_CASE_UPDATED", entityType: "SUPPORT_CASE", entityId: id,
        metadata: { previousStatus: current.status, status: nextStatus, assignedToId: current.assignedToId ?? actor.userId },
      } });
      return { id, status: nextStatus, assignedToId: current.assignedToId ?? actor.userId };
    });
    if (!result) return authJson({ error: "SUPPORT_CASE_NOT_FOUND" }, 404);
    return authJson({ ok: true, supportCase: result });
  } catch (error) {
    if (error instanceof Error && error.message === "SUPPORT_CASE_CONFLICT") return authJson({ error: "SUPPORT_CASE_CONFLICT" }, 409);
    return authJson({ error: "SUPPORT_CASE_UPDATE_UNAVAILABLE" }, 503);
  }
}
