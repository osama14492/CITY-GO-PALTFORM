import { Prisma, PrismaClient } from "@prisma/client";
import type { AuthenticatedActor } from "../auth/authorization";
import { hasPermission } from "../auth/authorization";
import { evaluateDriverTaskDecline } from "./driver-task-decline-policy";

export type DeclineDriverTaskResult =
  | { ok: true; taskId: string; orderId: string; declinedAt: Date }
  | { ok: false; code: "INVALID_ID" | "NOT_AUTHORIZED" | "NOT_FOUND" | "TASK_NOT_DECLINABLE" | "NOT_ASSIGNED_TO_DRIVER" | "DRIVER_NOT_BUSY" | "ORDER_NOT_ASSIGNED" | "NOT_DELIVERY" | "CONCURRENT_CHANGE" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class ConcurrentDeclineError extends Error {
  constructor() { super("CONCURRENT_CHANGE"); }
}

/**
 * A driver may decline only an assigned, not-yet-accepted delivery task.
 * The task is returned to OFFERED and the order/driver are released atomically.
 */
export async function declineDriverTask(
  db: PrismaClient,
  actor: AuthenticatedActor,
  taskId: string,
): Promise<DeclineDriverTaskResult> {
  if (!UUID.test(taskId)) return { ok: false, code: "INVALID_ID" };
  if (!actor.roles.includes("DRIVER") || !actor.driverProfileId ||
      !hasPermission(actor, "order:manage:assigned")) {
    return { ok: false, code: "NOT_AUTHORIZED" };
  }

  const driverProfileId: string = actor.driverProfileId!;

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const task = await tx.deliveryTask.findUnique({
        where: { id: taskId },
        select: {
          id: true,
          status: true,
          driverId: true,
          order: { select: { id: true, status: true, fulfillmentType: true } },
          driver: { select: { id: true, userId: true, status: true } },
        },
      });
      if (!task) return { ok: false, code: "NOT_FOUND" } as const;
      if (!task.driver || task.driver.userId !== actor.userId) {
        return { ok: false, code: "NOT_ASSIGNED_TO_DRIVER" } as const;
      }

      const decision = evaluateDriverTaskDecline({
        taskStatus: task.status,
        assignedDriverId: task.driverId,
        actorDriverId: driverProfileId,
        driverStatus: task.driver.status,
        orderStatus: task.order.status,
        fulfillmentType: task.order.fulfillmentType,
      });
      if (!decision.allowed) return { ok: false, code: decision.reason } as const;

      const declinedAt = new Date();
      const orderClaim = await tx.order.updateMany({
        where: { id: task.order.id, status: "ASSIGNED" },
        data: { status: "READY_FOR_PICKUP" },
      });
      if (orderClaim.count !== 1) throw new ConcurrentDeclineError();

      const taskClaim = await tx.deliveryTask.updateMany({
        where: { id: task.id, status: "ASSIGNED", driverId: driverProfileId },
        data: { status: "OFFERED", driverId: null, assignedAt: null, acceptedAt: null },
      });
      if (taskClaim.count !== 1) throw new ConcurrentDeclineError();

      const driverClaim = await tx.driverProfile.updateMany({
        where: { id: driverProfileId, userId: actor.userId, status: "BUSY" },
        data: { status: "AVAILABLE" },
      });
      if (driverClaim.count !== 1) throw new ConcurrentDeclineError();

      await tx.orderStatusHistory.create({
        data: {
          orderId: task.order.id,
          fromStatus: "ASSIGNED",
          toStatus: "READY_FOR_PICKUP",
          changedById: actor.userId,
          note: "Driver declined before accepting; task returned to dispatch",
          createdAt: declinedAt,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: "DELIVERY_TASK_DECLINED",
          entityType: "DELIVERY_TASK",
          entityId: task.id,
          metadata: { orderId: task.order.id, driverProfileId: driverProfileId },
          createdAt: declinedAt,
        },
      });
      return { ok: true as const, taskId: task.id, orderId: task.order.id, declinedAt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof ConcurrentDeclineError ||
        (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
      return { ok: false, code: "CONCURRENT_CHANGE" };
    }
    throw error;
  }
}
