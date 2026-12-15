import { Prisma, PrismaClient } from "@prisma/client";
import type { AuthenticatedActor } from "../auth/authorization";
import { hasPermission } from "../auth/authorization";

export type AssignDriverResult =
  | { ok: true; orderId: string; taskId: string; driverId: string; assignedAt: Date }
  | { ok: false; code: "INVALID_ID" | "NOT_FOUND" | "NOT_AUTHORIZED" | "MFA_REQUIRED" | "ORDER_NOT_READY" | "DRIVER_NOT_AVAILABLE" | "CONCURRENT_CHANGE" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Dispatch is restricted to MFA-verified operations administrators. */
export async function assignDeliveryDriver(
  db: PrismaClient,
  actor: AuthenticatedActor,
  orderId: string,
  driverProfileId: string,
): Promise<AssignDriverResult> {
  if (!UUID.test(orderId) || !UUID.test(driverProfileId)) return { ok: false, code: "INVALID_ID" };
  if (!actor.roles.includes("OPERATIONS_ADMIN")) return { ok: false, code: "NOT_AUTHORIZED" };
  if (!actor.mfaVerified) return { ok: false, code: "MFA_REQUIRED" };
  if (!hasPermission(actor, "order:manage:merchant")) return { ok: false, code: "NOT_AUTHORIZED" };

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true, status: true, fulfillmentType: true,
          deliveryTask: { select: { id: true, status: true, driverId: true } },
        },
      });
      if (!order) return { ok: false, code: "NOT_FOUND" } as const;
      if (order.fulfillmentType !== "DELIVERY" || order.status !== "READY_FOR_PICKUP" ||
          !order.deliveryTask || order.deliveryTask.status !== "OFFERED" || order.deliveryTask.driverId) {
        return { ok: false, code: "ORDER_NOT_READY" } as const;
      }

      const driver = await tx.driverProfile.findUnique({
        where: { id: driverProfileId },
        select: {
          id: true, status: true,
          user: {
            select: {
              status: true,
              roles: { select: { role: { select: { code: true } } } },
            },
          },
        },
      });
      if (!driver || driver.status !== "AVAILABLE" || driver.user.status !== "ACTIVE" ||
          !driver.user.roles.some((entry) => entry.role.code === "DRIVER")) {
        return { ok: false, code: "DRIVER_NOT_AVAILABLE" } as const;
      }

      const assignedAt = new Date();
      const driverClaim = await tx.driverProfile.updateMany({
        where: { id: driver.id, status: "AVAILABLE" },
        data: { status: "BUSY" },
      });
      if (driverClaim.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;

      const taskClaim = await tx.deliveryTask.updateMany({
        where: { id: order.deliveryTask.id, status: "OFFERED", driverId: null },
        data: { driverId: driver.id, status: "ASSIGNED", assignedAt },
      });
      if (taskClaim.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;

      const orderClaim = await tx.order.updateMany({
        where: { id: order.id, status: "READY_FOR_PICKUP" },
        data: { status: "ASSIGNED" },
      });
      if (orderClaim.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;

      await tx.orderStatusHistory.create({
        data: { orderId: order.id, fromStatus: "READY_FOR_PICKUP", toStatus: "ASSIGNED", changedById: actor.userId, note: "Driver assigned by operations", createdAt: assignedAt },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId, action: "DELIVERY_DRIVER_ASSIGNED", entityType: "ORDER",
          entityId: order.id, metadata: { driverProfileId: driver.id, taskId: order.deliveryTask.id }, createdAt: assignedAt,
        },
      });
      return { ok: true as const, orderId: order.id, taskId: order.deliveryTask.id, driverId: driver.id, assignedAt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { ok: false, code: "CONCURRENT_CHANGE" };
    }
    throw error;
  }
}
