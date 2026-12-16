import { Prisma, PrismaClient, OrderStatus } from "@prisma/client";
import type { AuthenticatedActor } from "../auth/authorization";
import { hasMerchantPermission, hasPermission } from "../auth/authorization";
import {
  authorizeOrderTransitionActor,
  validateOrderTransitionRequest,
  canDriverPickUpTask,
  canAdvanceDeliveryTask,
} from "./order-rules";

export type TransitionOrderCommand = {
  orderId: string;
  to: OrderStatus;
  reason?: string;
};

export type TransitionOrderResult =
  | { ok: true; orderId: string; from: OrderStatus; to: OrderStatus; changedAt: Date }
  | { ok: false; code: "INVALID_ORDER_ID" | "NOT_FOUND" | "NOT_AUTHORIZED" | "MFA_REQUIRED" | "INVALID_TRANSITION" | "CONCURRENT_CHANGE" };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Transactional order transition service.
 * The caller must build actor only from a verified server-side session.
 * Status update, history and audit record commit or roll back together.
 */
export async function transitionOrder(
  db: PrismaClient,
  actor: AuthenticatedActor,
  command: TransitionOrderCommand,
): Promise<TransitionOrderResult> {
  if (!UUID_PATTERN.test(command.orderId)) return { ok: false, code: "INVALID_ORDER_ID" };

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const current = await tx.order.findUnique({
        where: { id: command.orderId },
        include: { deliveryTask: { select: { id: true, driverId: true, status: true } } },
      });
      if (!current) return { ok: false, code: "NOT_FOUND" } as const;

      const assignedDriverProfileId = current.deliveryTask?.driverId ?? null;
      if (command.to === "ASSIGNED" && !assignedDriverProfileId) {
        return { ok: false, code: "INVALID_TRANSITION" } as const;
      }
      const authorization = authorizeOrderTransitionActor({
        actor,
        order: {
          customerId: current.customerId,
          merchantId: current.merchantId,
          assignedDriverProfileId,
        },
        from: current.status,
        to: command.to,
      });
      if (!authorization.allowed) {
        return { ok: false, code: authorization.reason } as const;
      }
      if (!canAdvanceDeliveryTask({
        fulfillmentType: current.fulfillmentType,
        taskStatus: current.deliveryTask?.status,
        targetOrderStatus: command.to,
      })) {
        return { ok: false, code: "INVALID_TRANSITION" } as const;
      }
      if (
        authorization.transitionActor === "DRIVER" &&
        command.to === "PICKED_UP" &&
        !canDriverPickUpTask(current.deliveryTask?.status)
      ) {
        return { ok: false, code: "INVALID_TRANSITION" } as const;
      }

      const permission = authorization.transitionActor === "CUSTOMER"
        ? hasPermission(actor, "order:cancel:self")
        : authorization.transitionActor === "MERCHANT"
          ? hasMerchantPermission(actor, current.merchantId, "orders:manage")
          : authorization.transitionActor === "DRIVER"
            ? hasPermission(actor, "order:manage:assigned")
            : hasPermission(actor, "order:manage:merchant");
      if (!permission) return { ok: false, code: "NOT_AUTHORIZED" } as const;

      const validation = validateOrderTransitionRequest({
        from: current.status,
        to: command.to,
        actor: authorization.transitionActor,
        reason: command.reason,
      });
      if (!validation.valid) return { ok: false, code: "INVALID_TRANSITION" } as const;

      // Compare-and-set prevents two simultaneous actors from advancing the same state.
      const changed = await tx.order.updateMany({
        where: { id: current.id, status: current.status },
        data: { status: command.to },
      });
      if (changed.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;

      if (current.deliveryTask && (command.to === "PICKED_UP" || command.to === "DELIVERED" || command.to === "CANCELLED")) {
        const taskStatus = command.to === "PICKED_UP" ? "PICKED_UP"
          : command.to === "DELIVERED" ? "DELIVERED" : "CANCELLED";
        const taskUpdate = await tx.deliveryTask.updateMany({
          where: { id: current.deliveryTask.id, status: current.deliveryTask.status },
          data: {
            status: taskStatus,
            ...(command.to === "PICKED_UP" ? { pickedAt: new Date() } : {}),
            ...(command.to === "DELIVERED" ? { deliveredAt: new Date() } : {}),
          },
        });
        if (taskUpdate.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;
        if ((command.to === "DELIVERED" || command.to === "CANCELLED") && current.deliveryTask.driverId) {
          await tx.driverProfile.updateMany({
            where: { id: current.deliveryTask.driverId, status: "BUSY" },
            data: { status: "AVAILABLE" },
          });
        }
      }

      const changedAt = new Date();
      await tx.orderStatusHistory.create({
        data: {
          orderId: current.id,
          fromStatus: current.status,
          toStatus: command.to,
          changedById: actor.userId,
          note: command.reason?.trim() || null,
          createdAt: changedAt,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: "ORDER_STATUS_CHANGED",
          entityType: "ORDER",
          entityId: current.id,
          metadata: {
            from: current.status,
            to: command.to,
            actorRole: authorization.transitionActor,
            reasonProvided: !!command.reason?.trim(),
          },
          createdAt: changedAt,
        },
      });

      return {
        ok: true,
        orderId: current.id,
        from: current.status,
        to: command.to,
        changedAt,
      } as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    // Serializable conflicts are safe to retry at the HTTP boundary with the same idempotency key.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { ok: false, code: "CONCURRENT_CHANGE" };
    }
    throw error;
  }
}
