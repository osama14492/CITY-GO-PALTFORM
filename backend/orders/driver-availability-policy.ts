export type DriverAvailabilityDecision =
  | { allowed: true; idempotent: boolean }
  | { allowed: false; reason: "INVALID_TARGET" | "DRIVER_BUSY" | "ACTIVE_TASK_EXISTS" | "INVALID_CURRENT_STATUS" };

const ACTIVE_TASKS = new Set(["ASSIGNED", "ACCEPTED", "PICKED_UP"]);

export function evaluateDriverAvailabilityChange(input: {
  currentStatus: string;
  targetStatus: string;
  hasActiveTask: boolean;
}): DriverAvailabilityDecision {
  if (input.targetStatus !== "AVAILABLE" && input.targetStatus !== "OFFLINE") {
    return { allowed: false, reason: "INVALID_TARGET" };
  }
  if (input.currentStatus === input.targetStatus) return { allowed: true, idempotent: true };
  if (input.currentStatus === "BUSY") return { allowed: false, reason: "DRIVER_BUSY" };
  if (input.currentStatus !== "AVAILABLE" && input.currentStatus !== "OFFLINE") {
    return { allowed: false, reason: "INVALID_CURRENT_STATUS" };
  }
  if (input.targetStatus === "OFFLINE" && input.hasActiveTask) {
    return { allowed: false, reason: "ACTIVE_TASK_EXISTS" };
  }
  return { allowed: true, idempotent: false };
}

export function isActiveDriverTaskStatus(status: string): boolean {
  return ACTIVE_TASKS.has(status);
}
