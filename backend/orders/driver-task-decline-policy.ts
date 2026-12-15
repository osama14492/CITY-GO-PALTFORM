export type DriverTaskDeclineDecision =
  | { allowed: true }
  | { allowed: false; reason: "TASK_NOT_DECLINABLE" | "NOT_ASSIGNED_TO_DRIVER" | "DRIVER_NOT_BUSY" | "ORDER_NOT_ASSIGNED" | "NOT_DELIVERY" };

export function evaluateDriverTaskDecline(input: {
  taskStatus: string;
  assignedDriverId: string | null;
  actorDriverId: string;
  driverStatus: string;
  orderStatus: string;
  fulfillmentType: string;
}): DriverTaskDeclineDecision {
  if (input.taskStatus !== "ASSIGNED") {
    return { allowed: false, reason: "TASK_NOT_DECLINABLE" };
  }
  if (!input.assignedDriverId || input.assignedDriverId !== input.actorDriverId) {
    return { allowed: false, reason: "NOT_ASSIGNED_TO_DRIVER" };
  }
  if (input.driverStatus !== "BUSY") {
    return { allowed: false, reason: "DRIVER_NOT_BUSY" };
  }
  if (input.orderStatus !== "ASSIGNED") {
    return { allowed: false, reason: "ORDER_NOT_ASSIGNED" };
  }
  if (input.fulfillmentType !== "DELIVERY") {
    return { allowed: false, reason: "NOT_DELIVERY" };
  }
  return { allowed: true };
}
