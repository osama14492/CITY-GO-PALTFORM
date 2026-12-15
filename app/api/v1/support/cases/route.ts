import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { authJson, getAuthHttpConfig } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!hasPermission(actor, "support:manage")) {
    return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  }

  const status = request.nextUrl.searchParams.get("status") ?? "ACTIVE";
  const allowed = ["ACTIVE", "ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
  if (!allowed.includes(status)) return authJson({ error: "INVALID_STATUS_FILTER" }, 400);
  const isAdmin = actor.roles.includes("OPERATIONS_ADMIN");
  const where: Prisma.SupportCaseWhereInput = {};
  if (status === "ACTIVE") where.status = { in: ["OPEN", "IN_PROGRESS"] };
  else if (status !== "ALL") where.status = status as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  if (!isAdmin) where.OR = [{ assignedToId: actor.userId }, { assignedToId: null }];

  try {
    const casesPromise = prisma.supportCase.findMany({
        where,
        take: 100,
        orderBy: [{ status: "asc" }, { updatedAt: "desc" }, { id: "desc" }],
        select: {
          id: true, orderId: true, status: true, subject: true, createdAt: true, updatedAt: true, resolvedAt: true,
          assignedToId: true,
          assignedTo: { select: { displayName: true } },
          createdBy: { select: { displayName: true } },
          order: { select: { publicCode: true, status: true, createdAt: true, merchant: { select: { displayName: true } } } },
          _count: { select: { messages: true } },
        },
      });
    const agentsPromise = isAdmin ? prisma.user.findMany({
      where: { status: "ACTIVE", roles: { some: { role: { code: "SUPPORT" } } } },
      take: 100, orderBy: { displayName: "asc" }, select: { id: true, displayName: true },
    }) : null;
    const [cases, supportAgents] = await Promise.all([casesPromise, agentsPromise ?? Promise.resolve([])]);
    return authJson({
      cases: cases.map((item) => ({
        ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString(),
        resolvedAt: item.resolvedAt?.toISOString() ?? null,
        order: { ...item.order, createdAt: item.order.createdAt.toISOString() },
      })),
      supportAgents,
      viewer: { role: isAdmin ? "OPERATIONS_ADMIN" : "SUPPORT", canAssign: isAdmin },
    });
  } catch {
    return authJson({ error: "SUPPORT_QUEUE_UNAVAILABLE" }, 503);
  }
}
