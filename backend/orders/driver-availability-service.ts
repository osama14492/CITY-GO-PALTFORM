import { Prisma, PrismaClient } from "@prisma/client";
import type { AuthenticatedActor } from "../auth/authorization";
import { hasPermission } from "../auth/authorization";
import { evaluateDriverAvailabilityChange, isActiveDriverTaskStatus } from "./driver-availability-policy";

export type DriverAvailabilityResult =
  | { ok: true; status: "AVAILABLE" | "OFFLINE"; changedAt: Date; replayed: boolean }
  | { ok: false; code: "NOT_AUTHORIZED" | "INVALID_TARGET" | "DRIVER_NOT_FOUND" | "DRIVER_BUSY" | "ACTIVE_TASK_EXISTS" | "INVALID_CURRENT_STATUS" | "CONCURRENT_CHANGE" };

export async function changeDriverAvailability(
  db: PrismaClient,
  actor: AuthenticatedActor,
  targetStatus: string,
): Promise<DriverAvailabilityResult> {
  if (!actor.roles.includes("DRIVER") || !actor.driverProfileId ||
      !hasPermission(actor, "order:manage:assigned")) {
    return { ok: false, code: "NOT_AUTHORIZED" };
  }

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const driver = await tx.driverProfile.findUnique({
        where: { id: actor.driverProfileId! },
        select: { id: true, status: true, userId: true },
      });
      if (!driver || driver.userId !== actor.userId) return { ok: false, code: "DRIVER_NOT_FOUND" } as const;

      const activeTask = await tx.deliveryTask.findFirst({
        where: {
          driverId: driver.id,
          status: { in: ["ASSIGNED", "ACCEPTED", "PICKED_UP"] },
        },
        select: { id: true, status: true },
      });
      const decision = evaluateDriverAvailabilityChange({
        currentStatus: driver.status,
        targetStatus,
        hasActiveTask: Boolean(activeTask && isActiveDriverTaskStatus(activeTask.status)),
      });
      if (!decision.allowed) return { ok: false, code: decision.reason } as const;

      const changedAt = new Date();
      if (!decision.idempotent) {
        const changed = await tx.driverProfile.updateMany({
          where: { id: driver.id, userId: actor.userId, status: driver.status },
          data: { status: targetStatus as "AVAILABLE" | "OFFLINE" },
        });
        if (changed.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;
        await tx.auditLog.create({
          data: {
            actorId: actor.userId,
            action: "DRIVER_AVAILABILITY_CHANGED",
            entityType: "DRIVER_PROFILE",
            entityId: driver.id,
            metadata: { from: driver.status, to: targetStatus },
            createdAt: changedAt,
          },
        });
      }
      return {
        ok: true as const,
        status: targetStatus as "AVAILABLE" | "OFFLINE",
        changedAt,
        replayed: decision.idempotent,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { ok: false, code: "CONCURRENT_CHANGE" };
    }
    throw error;
  }
}
