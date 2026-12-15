import { Prisma, PrismaClient } from "@prisma/client";
import type { AuthenticatedActor } from "../auth/authorization";
import { hasPermission } from "../auth/authorization";
import { evaluateDriverTaskAcceptance } from "./driver-task-acceptance-policy";

export type AcceptDriverTaskResult =
  | { ok: true; taskId: string; status: "ACCEPTED"; acceptedAt: Date; replayed: boolean }
  | { ok: false; code: "INVALID_ID" | "NOT_AUTHORIZED" | "NOT_FOUND" | "INVALID_ASSIGNMENT" | "DRIVER_NOT_BUSY" | "TASK_NOT_ACCEPTABLE" | "CONCURRENT_CHANGE" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Accepts only a task already dispatched to the authenticated driver profile. */
export async function acceptDriverTask(
  db: PrismaClient,
  actor: AuthenticatedActor,
  taskId: string,
): Promise<AcceptDriverTaskResult> {
  if (!UUID.test(taskId)) return { ok: false, code: "INVALID_ID" };
  if (!actor.roles.includes("DRIVER") || !actor.driverProfileId ||
      !hasPermission(actor, "order:manage:assigned")) {
    return { ok: false, code: "NOT_AUTHORIZED" };
  }

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const task = await tx.deliveryTask.findUnique({
        where: { id: taskId },
        select: {
          id: true, status: true, driverId: true, acceptedAt: true,
          driver: { select: { id: true, status: true } },
        },
      });
      if (!task) return { ok: false, code: "NOT_FOUND" } as const;

      const decision = evaluateDriverTaskAcceptance({
        taskStatus: task.status,
        assignedDriverId: task.driverId,
        actorDriverId: actor.driverProfileId ?? null,
        driverStatus: task.driver?.status ?? null,
      });
      if (!decision.allowed) return { ok: false, code: decision.reason } as const;
      const acceptedAt = task.acceptedAt ?? new Date();
      if (!decision.idempotent) {
        const changed = await tx.deliveryTask.updateMany({
          where: { id: task.id, status: "ASSIGNED", driverId: actor.driverProfileId },
          data: { status: "ACCEPTED", acceptedAt },
        });
        if (changed.count !== 1) return { ok: false, code: "CONCURRENT_CHANGE" } as const;
        await tx.auditLog.create({
          data: {
            actorId: actor.userId,
            action: "DELIVERY_TASK_ACCEPTED",
            entityType: "DELIVERY_TASK",
            entityId: task.id,
            metadata: { driverProfileId: actor.driverProfileId },
            createdAt: acceptedAt,
          },
        });
      }
      return {
        ok: true as const,
        taskId: task.id,
        status: "ACCEPTED" as const,
        acceptedAt,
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
