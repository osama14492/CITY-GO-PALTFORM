import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { getAuthHttpConfig, authJson } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIVE_TASK_STATUSES = ["ASSIGNED", "ACCEPTED", "PICKED_UP"] as const;

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("DRIVER") || !actor.driverProfileId) {
    return authJson({ error: "FORBIDDEN" }, 403);
  }

  const requestedStatus = request.nextUrl.searchParams.get("status");
  if (requestedStatus && !ACTIVE_TASK_STATUSES.includes(requestedStatus as typeof ACTIVE_TASK_STATUSES[number])) {
    return authJson({ error: "INVALID_TASK_STATUS" }, 400);
  }

  try {
    const tasks = await prisma.deliveryTask.findMany({
      where: {
        driverId: actor.driverProfileId,
        status: requestedStatus
          ? requestedStatus as typeof ACTIVE_TASK_STATUSES[number]
          : { in: [...ACTIVE_TASK_STATUSES] },
      },
      select: {
        id: true, status: true, assignedAt: true, acceptedAt: true, pickedAt: true, deliveredAt: true,
        order: {
          select: {
            id: true, publicCode: true, status: true, fulfillmentType: true,
            currency: true, totalMinor: true, customerNote: true, createdAt: true,
            merchant: { select: { displayName: true, phone: true } },
            customer: { select: { displayName: true } },
            address: { select: { recipient: true, phone: true, addressLine: true, area: true, city: true, instructions: true, latitude: true, longitude: true } },
            items: { select: { productName: true, quantity: true } },
          },
        },
      },
      orderBy: [{ assignedAt: "asc" }, { id: "asc" }],
      take: 50,
    });
    return authJson({
      tasks: tasks.map((task) => ({
        ...task,
        order: {
          ...task.order,
          totalMinor: task.order.totalMinor.toString(),
          createdAt: task.order.createdAt.toISOString(),
          address: task.order.address ? {
            ...task.order.address,
            latitude: task.order.address.latitude?.toString() ?? null,
            longitude: task.order.address.longitude?.toString() ?? null,
          } : null,
        },
      })),
    });
  } catch {
    return authJson({ error: "DRIVER_TASKS_UNAVAILABLE" }, 503);
  }
}
