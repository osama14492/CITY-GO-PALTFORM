export type DriverTaskAcceptanceState = {
  taskStatus: string;
  assignedDriverId: string | null;
  actorDriverId: string | null;
  driverStatus: string | null;
};

export type DriverTaskAcceptanceDecision =
  | { allowed: true; idempotent: boolean }
  | { allowed: false; reason: "INVALID_ASSIGNMENT" | "DRIVER_NOT_BUSY" | "TASK_NOT_ACCEPTABLE" };

/** A driver may accept only their own assigned task; repeat acceptance is safe. */
export function evaluateDriverTaskAcceptance(input: DriverTaskAcceptanceState): DriverTaskAcceptanceDecision {
  if (!input.actorDriverId || !input.assignedDriverId || input.actorDriverId !== input.assignedDriverId) {
    return { allowed: false, reason: "INVALID_ASSIGNMENT" };
  }
  if (input.driverStatus !== "BUSY") return { allowed: false, reason: "DRIVER_NOT_BUSY" };
  if (input.taskStatus === "ACCEPTED") return { allowed: true, idempotent: true };
  if (input.taskStatus !== "ASSIGNED") return { allowed: false, reason: "TASK_NOT_ACCEPTABLE" };
  return { allowed: true, idempotent: false };
}
