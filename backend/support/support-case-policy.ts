import type { SupportCaseStatus } from "@prisma/client";

export type SupportCaseAction =
  | { kind: "ASSIGN"; actorRoles: readonly string[]; currentStatus: SupportCaseStatus; assigneeActive: boolean }
  | { kind: "START" | "RESOLVE" | "CLOSE"; actorRoles: readonly string[]; currentStatus: SupportCaseStatus; assignedToActor: boolean };

export type SupportCaseDecision =
  | { allowed: true; nextStatus: SupportCaseStatus }
  | { allowed: false; reason: "ROLE_REQUIRED" | "INVALID_STATUS" | "ASSIGNEE_INACTIVE" | "NOT_ASSIGNED" };

export function evaluateSupportCaseAction(action: SupportCaseAction): SupportCaseDecision {
  const isSupport = action.actorRoles.includes("SUPPORT");
  const isOperations = action.actorRoles.includes("OPERATIONS_ADMIN");
  if (!isSupport && !isOperations) return { allowed: false, reason: "ROLE_REQUIRED" };
  if (action.kind === "ASSIGN") {
    if (!isOperations) return { allowed: false, reason: "ROLE_REQUIRED" };
    if (!action.assigneeActive) return { allowed: false, reason: "ASSIGNEE_INACTIVE" };
    if (action.currentStatus === "CLOSED" || action.currentStatus === "RESOLVED") return { allowed: false, reason: "INVALID_STATUS" };
    return { allowed: true, nextStatus: "OPEN" };
  }
  if (isSupport && !action.assignedToActor) return { allowed: false, reason: "NOT_ASSIGNED" };
  if (action.kind === "START") {
    if (action.currentStatus !== "OPEN") return { allowed: false, reason: "INVALID_STATUS" };
    return { allowed: true, nextStatus: "IN_PROGRESS" };
  }
  if (action.kind === "RESOLVE") {
    if (action.currentStatus !== "IN_PROGRESS") return { allowed: false, reason: "INVALID_STATUS" };
    return { allowed: true, nextStatus: "RESOLVED" };
  }
  if (action.currentStatus !== "RESOLVED") return { allowed: false, reason: "INVALID_STATUS" };
  return { allowed: true, nextStatus: "CLOSED" };
}
