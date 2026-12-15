import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../../backend/auth/http-boundary";
import { evaluateSupportCaseAction } from "../../../../../../backend/support/support-case-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "UNTRUSTED_ORIGIN" }, 403);
  if (!verifyCsrfToken(readUniqueCookie(request.headers.get("cookie"), "citygo_csrf"), request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_INVALID" }, 403);
  }
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!hasPermission(actor, "support:manage")) return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);

  const { caseId } = await context.params;
  if (!UUID.test(caseId)) return authJson({ error: "INVALID_CASE_ID" }, 400);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_INPUT" }, 400);
  const input = body as Record<string, unknown>;
  const isAdmin = actor.roles.includes("OPERATIONS_ADMIN");
  const action = input.action;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.supportCase.findUnique({ where: { id: caseId }, select: { id: true, status: true, assignedToId: true } });
      if (!current) return { error: "CASE_NOT_FOUND" as const };
      if (!isAdmin && current.assignedToId && current.assignedToId !== actor.userId) return { error: "CASE_NOT_ASSIGNED" as const };

      if (action === "claim") {
        if (isAdmin) return { error: "INVALID_ACTION" as const };
        if (current.status !== "OPEN" && current.status !== "IN_PROGRESS") return { error: "CASE_NOT_ASSIGNABLE" as const };
        const claimed = await tx.supportCase.updateMany({
          where: { id: caseId, OR: [{ assignedToId: null }, { assignedToId: actor.userId }] },
          data: { assignedToId: actor.userId, status: current.status === "OPEN" ? "IN_PROGRESS" : current.status },
        });
        if (claimed.count !== 1) return { error: "CASE_ALREADY_ASSIGNED" as const };
        const updated = await tx.supportCase.findUniqueOrThrow({
          where: { id: caseId },
          select: { id: true, status: true, assignedToId: true, updatedAt: true, resolvedAt: true },
        });
        await tx.auditLog.create({ data: { actorId: actor.userId, action: "SUPPORT_CASE_CLAIMED", entityType: "SupportCase", entityId: caseId, metadata: {} } });
        return { updated };
      }

      if (action === "assign") {
        if (!isAdmin) return { error: "FORBIDDEN" as const };
        const assigneeId = typeof input.assigneeId === "string" ? input.assigneeId : "";
        if (!UUID.test(assigneeId)) return { error: "INVALID_ASSIGNEE" as const };
        const eligible = await tx.user.findFirst({
          where: { id: assigneeId, status: "ACTIVE", roles: { some: { role: { code: "SUPPORT" } } } },
          select: { id: true },
        });
        const decision = evaluateSupportCaseAction({
          kind: "ASSIGN", actorRoles: actor.roles, currentStatus: current.status, assigneeActive: Boolean(eligible),
        });
        if (!decision.allowed) return { error: decision.reason === "INVALID_STATUS" ? "CASE_NOT_ASSIGNABLE" as const : "SUPPORT_AGENT_NOT_FOUND" as const };
        const updated = await tx.supportCase.update({
          where: { id: caseId }, data: { assignedToId: assigneeId, status: decision.nextStatus, resolvedAt: null },
          select: { id: true, status: true, assignedToId: true, updatedAt: true, resolvedAt: true },
        });
        await tx.auditLog.create({ data: { actorId: actor.userId, action: "SUPPORT_CASE_ASSIGNED", entityType: "SupportCase", entityId: caseId, metadata: { assigneeId } } });
        return { updated };
      }

      if (action === "status") {
        const nextStatus = input.status;
        const actionKind = nextStatus === "IN_PROGRESS" ? "START" : nextStatus === "RESOLVED" ? "RESOLVE" : nextStatus === "CLOSED" ? "CLOSE" : null;
        if (!actionKind) return { error: "INVALID_STATUS" as const };
        const decision = evaluateSupportCaseAction({
          kind: actionKind, actorRoles: actor.roles, currentStatus: current.status,
          assignedToActor: current.assignedToId === actor.userId,
        });
        if (!decision.allowed) return { error: decision.reason === "NOT_ASSIGNED" ? "CLAIM_CASE_FIRST" as const : "INVALID_STATUS_TRANSITION" as const };
        const updated = await tx.supportCase.update({
          where: { id: caseId },
          data: { status: decision.nextStatus, resolvedAt: decision.nextStatus === "RESOLVED" || decision.nextStatus === "CLOSED" ? new Date() : null },
          select: { id: true, status: true, assignedToId: true, updatedAt: true, resolvedAt: true },
        });
        await tx.auditLog.create({ data: { actorId: actor.userId, action: "SUPPORT_CASE_STATUS_CHANGED", entityType: "SupportCase", entityId: caseId, metadata: { status: decision.nextStatus } } });
        return { updated };
      }
      return { error: "INVALID_ACTION" as const };
    });
    if ("error" in result) {
      const code = result.error;
      const status = code === "CASE_NOT_FOUND" ? 404 : code === "INVALID_ACTION" || code === "INVALID_STATUS" || code === "INVALID_ASSIGNEE" ? 400 : code === "CASE_ALREADY_ASSIGNED" ? 409 : 403;
      return authJson({ error: code }, status);
    }
    return authJson({ case: { ...result.updated, updatedAt: result.updated.updatedAt.toISOString(), resolvedAt: result.updated.resolvedAt?.toISOString() ?? null } });
  } catch {
    return authJson({ error: "SUPPORT_CASE_UPDATE_UNAVAILABLE" }, 503);
  }
}
