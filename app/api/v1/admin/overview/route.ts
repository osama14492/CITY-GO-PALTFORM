import { NextRequest } from "next/server";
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
  if (!actor.roles.includes("OPERATIONS_ADMIN") || !hasPermission(actor, "order:read:operations")) {
    return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  }
  try {
    const [totalOrders, pendingOrders, activeMerchants, availableDrivers, totalCustomers, pendingMerchantApplications, recentOrders, statusRows] =
      await prisma.$transaction([
        prisma.order.count(),
        prisma.order.count({ where: { status: "PENDING_MERCHANT" } }),
        prisma.merchant.count({ where: { status: "ACTIVE" } }),
        prisma.driverProfile.count({ where: { status: "AVAILABLE" } }),
        prisma.user.count({ where: { roles: { some: { role: { code: "CUSTOMER" } } } } }),
        prisma.merchant.count({ where: { status: "UNDER_REVIEW" } }),
        prisma.order.findMany({
          take: 12, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            id: true, publicCode: true, status: true, currency: true, totalMinor: true, createdAt: true,
            merchant: { select: { displayName: true } }, customer: { select: { displayName: true } },
          },
        }),
        prisma.order.findMany({ select: { status: true } }),
      ]);
    const statusCounts = new Map<string, number>();
    for (const row of statusRows) statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + 1);
    return authJson({
      statusCounts: Array.from(statusCounts, ([status, count]) => ({ status, count })).sort((a, b) => a.status.localeCompare(b.status)),
      metrics: { totalOrders, pendingOrders, activeMerchants, availableDrivers, totalCustomers, pendingMerchantApplications },
      recentOrders: recentOrders.map((order) => ({ ...order, totalMinor: order.totalMinor.toString(), createdAt: order.createdAt.toISOString() })),
    });
  } catch { return authJson({ error: "ADMIN_OVERVIEW_UNAVAILABLE" }, 503); }
}
