import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { authJson, getAuthHttpConfig } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ORDER_STATUSES = [
  "PENDING_MERCHANT", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP",
  "ASSIGNED", "PICKED_UP", "DELIVERED", "CANCELLED", "REJECTED",
] as const;

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("OPERATIONS_ADMIN") || !hasPermission(actor, "order:read:operations")) {
    return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  }

  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page") ?? "1", 10) || 1));
  const pageSize = Math.max(1, Math.min(50, Number.parseInt(params.get("pageSize") ?? "20", 10) || 20));
  const status = params.get("status") ?? "ALL";
  const search = (params.get("search") ?? "").trim().slice(0, 100);
  if (status !== "ALL" && !ORDER_STATUSES.includes(status as typeof ORDER_STATUSES[number])) {
    return authJson({ error: "INVALID_STATUS" }, 400);
  }
  const where = {
    ...(status === "ALL" ? {} : { status: status as typeof ORDER_STATUSES[number] }),
    ...(search ? { OR: [
      { publicCode: { contains: search, mode: "insensitive" as const } },
      { customer: { displayName: { contains: search, mode: "insensitive" as const } } },
      { merchant: { displayName: { contains: search, mode: "insensitive" as const } } },
    ] } : {}),
  };

  try {
    const [total, orders] = await prisma.$transaction([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true, publicCode: true, status: true, fulfillmentType: true,
          currency: true, totalMinor: true, createdAt: true,
          guestName: true,
          customer: { select: { displayName: true } },
          merchant: { select: { displayName: true } },
          address: { select: { area: true, city: true } },
          items: { select: { productName: true, quantity: true } },
        },
      }),
    ]);
    return authJson({
      orders: orders.map((order) => ({
        ...order,
        totalMinor: order.totalMinor.toString(),
        createdAt: order.createdAt.toISOString(),
        customerName: order.customer.displayName || order.guestName || "عميل",
        merchantName: order.merchant.displayName,
        deliveryArea: order.address ? [order.address.area, order.address.city].filter(Boolean).join("، ") : null,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    });
  } catch {
    return authJson({ error: "ADMIN_ORDERS_UNAVAILABLE" }, 503);
  }
}
