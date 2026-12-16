/**
 * CITY GO — server-side order domain rules.
 *
 * Pure functions only: no database writes, network calls, or client trust.
 * The API layer must call these rules inside a database transaction.
 */

export const ORDER_STATUSES = [
  "PENDING_MERCHANT",
  "ACCEPTED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "ASSIGNED",
  "PICKED_UP",
  "DELIVERED",
  "CANCELLED",
  "REJECTED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderTransitionActor =
  | "CUSTOMER"
  | "MERCHANT"
  | "DRIVER"
  | "OPERATIONS";

const transitions: Record<OrderStatus, Partial<Record<OrderTransitionActor, readonly OrderStatus[]>>> = {
  PENDING_MERCHANT: {
    CUSTOMER: ["CANCELLED"],
    MERCHANT: ["ACCEPTED", "REJECTED"],
    OPERATIONS: ["CANCELLED"],
  },
  ACCEPTED: {
    CUSTOMER: ["CANCELLED"],
    MERCHANT: ["PREPARING", "CANCELLED"],
    OPERATIONS: ["CANCELLED"],
  },
  PREPARING: {
    MERCHANT: ["READY_FOR_PICKUP", "CANCELLED"],
    OPERATIONS: ["CANCELLED"],
  },
  READY_FOR_PICKUP: {
    // Dispatch assigns a driver; merchant staff cannot self-assign or mark pickup.
    OPERATIONS: ["ASSIGNED", "CANCELLED"],
  },
  ASSIGNED: {
    DRIVER: ["PICKED_UP"],
    OPERATIONS: ["READY_FOR_PICKUP", "CANCELLED"],
  },
  PICKED_UP: {
    DRIVER: ["DELIVERED"],
    OPERATIONS: ["DELIVERED"],
  },
  DELIVERED: {},
  CANCELLED: {},
  REJECTED: {},
};

export type OrderTransitionDecision =
  | { allowed: true }
  | { allowed: false; reason: "UNKNOWN_STATUS" | "TERMINAL_STATUS" | "TRANSITION_NOT_ALLOWED" };

export function canTransitionOrder(
  from: string,
  to: string,
  actor: OrderTransitionActor,
): OrderTransitionDecision {
  if (!ORDER_STATUSES.includes(from as OrderStatus) || !ORDER_STATUSES.includes(to as OrderStatus)) {
    return { allowed: false, reason: "UNKNOWN_STATUS" };
  }

  const current = from as OrderStatus;
  if (current === "DELIVERED" || current === "CANCELLED" || current === "REJECTED") {
    return { allowed: false, reason: "TERMINAL_STATUS" };
  }

  const allowedTargets = transitions[current][actor] ?? [];
  return allowedTargets.includes(to as OrderStatus)
    ? { allowed: true }
    : { allowed: false, reason: "TRANSITION_NOT_ALLOWED" };
}

export interface CreateOrderLineInput {
  productId: string;
  quantity: number;
}

export interface GuestContactInput {
  name: string;
  phone: string;
}

export interface CreateOrderInput {
  merchantId: string;
  fulfillmentType: "DELIVERY" | "PICKUP";
  addressId?: string;
  customerNote?: string;
  guestContact?: GuestContactInput;
  items: CreateOrderLineInput[];
}

export type OrderInputValidation =
  | { valid: true }
  | {
      valid: false;
      code: "INVALID_MERCHANT" | "INVALID_FULFILLMENT" | "ADDRESS_REQUIRED" | "INVALID_ITEMS" | "INVALID_PRODUCT_ID" | "INVALID_QUANTITY" | "DUPLICATE_PRODUCT" | "INVALID_GUEST_CONTACT";
      message: string;
    };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateCreateOrderInput(input: CreateOrderInput): OrderInputValidation {
  if (!UUID_PATTERN.test(input.merchantId)) {
    return { valid: false, code: "INVALID_MERCHANT", message: "A valid merchant ID is required." };
  }

  if (input.fulfillmentType !== "DELIVERY" && input.fulfillmentType !== "PICKUP") {
    return { valid: false, code: "INVALID_FULFILLMENT", message: "Unsupported fulfillment type." };
  }

  if (input.fulfillmentType === "DELIVERY" && (!input.addressId || !UUID_PATTERN.test(input.addressId))) {
    return { valid: false, code: "ADDRESS_REQUIRED", message: "A valid delivery address is required." };
  }
  if (input.guestContact) {
    const name = input.guestContact.name?.trim() ?? "";
    const phone = input.guestContact.phone?.replace(/[\s()-]/g, "") ?? "";
    if (input.fulfillmentType !== "PICKUP" || name.length < 2 || name.length > 100 || !/^(?:0|\+20)1[0125][0-9]{8}$/.test(phone)) {
      return { valid: false, code: "INVALID_GUEST_CONTACT", message: "Guest pickup requires a valid name and Egyptian mobile number." };
    }
  }

  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) {
    return { valid: false, code: "INVALID_ITEMS", message: "An order must contain between 1 and 50 distinct items." };
  }

  const seen = new Set<string>();
  for (const item of input.items) {
    if (!UUID_PATTERN.test(item.productId)) {
      return { valid: false, code: "INVALID_PRODUCT_ID", message: "Every item must reference a valid product." };
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      return { valid: false, code: "INVALID_QUANTITY", message: "Item quantity must be an integer from 1 to 99." };
    }
    if (seen.has(item.productId)) {
      return { valid: false, code: "DUPLICATE_PRODUCT", message: "Combine duplicate products into one line item." };
    }
    seen.add(item.productId);
  }

  return { valid: true };
}

export function validateIdempotencyKey(value: string | null | undefined): boolean {
  return typeof value === "string" && value.length >= 16 && value.length <= 128 &&
    /^[A-Za-z0-9._:-]+$/.test(value);
}

/**
 * Money values are minor units (e.g. piastres), never floating-point pounds.
 * Recompute totals from database product snapshots; never accept client totals.
 */
export function calculateOrderTotalMinor(input: {
  unitPriceMinor: bigint;
  quantity: number;
}[]): bigint {
  return input.reduce((total, line) => {
    if (line.unitPriceMinor < BigInt(0) || !Number.isSafeInteger(line.quantity) || line.quantity < 1) {
      throw new RangeError("Invalid server-side order line.");
    }
    return total + line.unitPriceMinor * BigInt(line.quantity);
  }, BigInt(0));
}


/** Drivers must explicitly accept dispatch before collecting the order. */
export function canDriverPickUpTask(taskStatus: string | null | undefined): boolean {
  return taskStatus === "ACCEPTED";
}

/** Keep delivery order and task states in lockstep; never permit early pickup or delivery. */
export function canAdvanceDeliveryTask(input: {
  fulfillmentType: string;
  taskStatus: string | null | undefined;
  targetOrderStatus: string;
}): boolean {
  if (input.targetOrderStatus !== "PICKED_UP" && input.targetOrderStatus !== "DELIVERED") return true;
  if (input.fulfillmentType !== "DELIVERY") return false;
  if (input.targetOrderStatus === "PICKED_UP") return input.taskStatus === "ACCEPTED";
  return input.taskStatus === "PICKED_UP";
}

export type OrderTransitionRequestValidation =
  | { valid: true }
  | { valid: false; reason: "TRANSITION_NOT_ALLOWED" | "REASON_REQUIRED" | "REASON_TOO_LONG" };

/** Validate state transition and require an auditable reason for cancellation/rejection. */
export function validateOrderTransitionRequest(input: {
  from: string;
  to: string;
  actor: OrderTransitionActor;
  reason?: string | null;
}): OrderTransitionRequestValidation {
  const decision = canTransitionOrder(input.from, input.to, input.actor);
  if (!decision.allowed) return { valid: false, reason: "TRANSITION_NOT_ALLOWED" };

  if (input.to === "CANCELLED" || input.to === "REJECTED") {
    const reason = input.reason?.trim() ?? "";
    if (reason.length < 3) return { valid: false, reason: "REASON_REQUIRED" };
    if (reason.length > 500) return { valid: false, reason: "REASON_TOO_LONG" };
  }

  return { valid: true };
}


export type OrderTransitionAuthorizationInput = {
  actor: {
    userId: string;
    roles: readonly string[];
    merchantIds: readonly string[];
    driverProfileId?: string;
    mfaVerified: boolean;
  };
  order: {
    customerId: string;
    merchantId: string;
    assignedDriverProfileId?: string | null;
  };
  from: string;
  to: string;
};

export type AuthorizedTransitionActor =
  | { allowed: true; transitionActor: OrderTransitionActor }
  | { allowed: false; reason: "NOT_AUTHORIZED" | "MFA_REQUIRED" };

export function authorizeOrderTransitionActor(
  input: OrderTransitionAuthorizationInput,
): AuthorizedTransitionActor {
  const { actor, order: target } = input;
  if (actor.roles.includes("OPERATIONS_ADMIN")) {
    if (!actor.mfaVerified) return { allowed: false, reason: "MFA_REQUIRED" };
    return { allowed: true, transitionActor: "OPERATIONS" };
  }
  if (
    actor.roles.includes("CUSTOMER") &&
    actor.userId === target.customerId &&
    input.to === "CANCELLED"
  ) return { allowed: true, transitionActor: "CUSTOMER" };
  if (
    (actor.roles.includes("MERCHANT_OWNER") || actor.roles.includes("MERCHANT_STAFF")) &&
    actor.merchantIds.includes(target.merchantId)
  ) return { allowed: true, transitionActor: "MERCHANT" };
  if (
    actor.roles.includes("DRIVER") &&
    !!actor.driverProfileId &&
    actor.driverProfileId === target.assignedDriverProfileId
  ) return { allowed: true, transitionActor: "DRIVER" };
  return { allowed: false, reason: "NOT_AUTHORIZED" };
}
