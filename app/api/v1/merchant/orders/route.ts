import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { hasMerchantPermission } from "../../../../../backend/auth/authorization";
import { getAuthHttpConfig, authJson } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ORDER_STATUSES = new Set([
  "PENDING_MERCHANT", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP",
  "ASSIGNED", "PICKED_UP", "DELIVERED", "CANCELLED", "REJECTED",
]);

function integerParam(value: string | null, fallback: number, max: number) {
  if (!value || !/^\d+$/.test(value)) return fallback;
  return Math.min(max, Math.max(1, Number(value)));
}

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);

  const params = request.nextUrl.searchParams;
  const merchantId = params.get("merchantId") ?? "";
  const status = params.get("status");
  const page = integerParam(params.get("page"), 1, 100000);
  const pageSize = integerParam(params.get("pageSize"), 20, 50);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(merchantId)) {
    return authJson({ error: "INVALID_MERCHANT_ID" }, 400);
  }
  if (status && !ORDER_STATUSES.has(status)) return authJson({ error: "INVALID_ORDER_STATUS" }, 400);
  if (!hasMerchantPermission(actor, merchantId, "orders:read")) {
    return authJson({ error: "FORBIDDEN" }, 403);
  }

  try {
    const where = { merchantId, ...(status ? { status: status as never } : {}) };
    const [total, orders] = await prisma.$transaction([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        select: {
          id: true, publicCode: true, status: true, fulfillmentType: true, currency: true,
          subtotalMinor: true, deliveryFeeMinor: true, discountMinor: true, totalMinor: true,
          customerNote: true, guestName: true, guestPhone: true, createdAt: true,
          customer: { select: { displayName: true } },
          address: { select: { recipient: true, phone: true, addressLine: true, area: true, city: true, instructions: true } },
          items: { select: { id: true, productName: true, quantity: true, unitPriceMinor: true, lineTotalMinor: true } },
          deliveryTask: { select: { status: true, assignedAt: true, pickedAt: true, deliveredAt: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return authJson({
      orders: orders.map((order) => ({
        ...order,
        subtotalMinor: order.subtotalMinor.toString(),
        deliveryFeeMinor: order.deliveryFeeMinor.toString(),
        discountMinor: order.discountMinor.toString(),
        totalMinor: order.totalMinor.toString(),
        items: order.items.map((item) => ({
          ...item,
          unitPriceMinor: item.unitPriceMinor.toString(),
          lineTotalMinor: item.lineTotalMinor.toString(),
        })),
        createdAt: order.createdAt.toISOString(),
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    });
  } catch {
    return authJson({ error: "MERCHANT_ORDERS_UNAVAILABLE" }, 503);
  }
}
