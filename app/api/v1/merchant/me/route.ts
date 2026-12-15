import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { getAuthHttpConfig, authJson } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.some((role) => role === "MERCHANT_OWNER" || role === "MERCHANT_STAFF")) {
    return authJson({ error: "FORBIDDEN" }, 403);
  }

  try {
    const merchants = await prisma.merchant.findMany({
      where: { id: { in: [...actor.merchantIds] }, status: "ACTIVE" },
      select: {
        id: true, displayName: true, slug: true, status: true,
        members: { where: { userId: actor.userId }, select: { memberRole: true } },
        _count: { select: { products: true, orders: true } },
      },
      orderBy: { displayName: "asc" },
    });
    return authJson({
      merchants: merchants.map((merchant) => ({
        id: merchant.id,
        displayName: merchant.displayName,
        slug: merchant.slug,
        status: merchant.status,
        memberRole: merchant.members[0]?.memberRole ?? null,
        permissions: actor.merchantPermissions?.[merchant.id] ?? [],
        productCount: merchant._count.products,
        orderCount: merchant._count.orders,
      })),
    });
  } catch {
    return authJson({ error: "MERCHANT_WORKSPACE_UNAVAILABLE" }, 503);
  }
}
