/**
 * CITY GO authorization primitives.
 *
 * These helpers do not authenticate a request. Callers must construct the
 * context only from a verified server-side session, then enforce resource
 * ownership in the database query itself.
 */

export const APP_ROLES = [
  "CUSTOMER",
  "MERCHANT_OWNER",
  "MERCHANT_STAFF",
  "DRIVER",
  "SUPPORT",
  "OPERATIONS_ADMIN",
  "FINANCE_ADMIN",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export interface AuthenticatedActor {
  userId: string;
  roles: readonly AppRole[];
  /** Active merchant memberships loaded from the database for this actor. */
  merchantIds: readonly string[];
  /** Per-merchant permissions derived from the persisted membership role. */
  merchantPermissions?: Readonly<Record<string, readonly MerchantPermission[]>>;
  /** Driver profile ID loaded from the database, if the actor is a driver. */
  driverProfileId?: string;
  /** Order IDs covered by active, assigned support cases. Omitted means no case access. */
  supportCaseOrderIds?: readonly string[];
  /** Set only after the authentication layer has verified an MFA challenge. */
  mfaVerified: boolean;
}

export type MerchantPermission = "catalog:read" | "catalog:manage" | "orders:read" | "orders:manage" | "team:manage";

const merchantRolePermissions: Readonly<Record<string, readonly MerchantPermission[]>> = {
  OWNER: ["catalog:read", "catalog:manage", "orders:read", "orders:manage", "team:manage"],
  MANAGER: ["catalog:read", "catalog:manage", "orders:read", "orders:manage"],
  CATALOG_EDITOR: ["catalog:read", "catalog:manage"],
  ORDER_MANAGER: ["orders:read", "orders:manage"],
  VIEWER: ["catalog:read", "orders:read"],
};

export function permissionsForMerchantRole(role: string): readonly MerchantPermission[] {
  return merchantRolePermissions[role] ?? [];
}

export function hasMerchantPermission(actor: AuthenticatedActor, merchantId: string, permission: MerchantPermission): boolean {
  if (!merchantId || !actor.merchantIds.includes(merchantId)) return false;
  return actor.merchantPermissions?.[merchantId]?.includes(permission) === true;
}

export type Permission =
  | "catalog:read"
  | "profile:write:self"
  | "address:write:self"
  | "order:create:self"
  | "order:cancel:self"
  | "order:read:self"
  | "order:read:operations"
  | "order:read:support-limited"
  | "order:read:finance-limited"
  | "order:read:merchant"
  | "order:manage:merchant"
  | "order:read:assigned"
  | "order:manage:assigned"
  | "merchant:catalog:manage"
  | "merchant:approve"
  | "merchant:suspend"
  | "finance:read"
  | "finance:write"
  | "audit:read"
  | "support:manage"
  | "user:suspend";

const rolePermissions: Record<AppRole, readonly Permission[]> = {
  CUSTOMER: ["catalog:read", "profile:write:self", "address:write:self", "order:create:self", "order:read:self", "order:cancel:self"],
  MERCHANT_OWNER: ["catalog:read", "profile:write:self", "order:read:merchant", "order:manage:merchant", "merchant:catalog:manage"],
  MERCHANT_STAFF: ["catalog:read", "profile:write:self", "order:read:merchant", "order:manage:merchant", "merchant:catalog:manage"],
  DRIVER: ["catalog:read", "profile:write:self", "order:read:assigned", "order:manage:assigned"],
  SUPPORT: ["catalog:read", "profile:write:self", "audit:read", "order:read:support-limited", "support:manage"],
  OPERATIONS_ADMIN: [
    "catalog:read", "profile:write:self", "order:read:merchant", "order:manage:merchant",
    "order:read:assigned", "order:manage:assigned", "order:read:operations", "merchant:catalog:manage", "merchant:approve",
    "merchant:suspend", "user:suspend", "audit:read", "support:manage",
  ],
  FINANCE_ADMIN: ["catalog:read", "profile:write:self", "finance:read", "finance:write", "audit:read", "order:read:finance-limited"],
};

export function hasPermission(actor: AuthenticatedActor, permission: Permission): boolean {
  if (!actor.userId || !actor.roles || actor.roles.length === 0) return false;
  const privilegedPermission =
    ((actor.roles.includes("OPERATIONS_ADMIN") || actor.roles.includes("FINANCE_ADMIN")) &&
      permission !== "catalog:read") ||
    permission === "merchant:approve" ||
    permission === "merchant:suspend" ||
    permission === "user:suspend" ||
    permission === "finance:read" ||
    permission === "finance:write";
  if (privilegedPermission && !actor.mfaVerified) return false;
  return actor.roles.some((role) => rolePermissions[role]?.includes(permission) === true);
}

export function canAccessMerchant(actor: AuthenticatedActor, merchantId: string): boolean {
  if (!merchantId) return false;
  if (actor.roles.includes("OPERATIONS_ADMIN")) return actor.mfaVerified && hasPermission(actor, "merchant:catalog:manage");
  return (actor.roles.includes("MERCHANT_OWNER") || actor.roles.includes("MERCHANT_STAFF")) &&
    hasPermission(actor, "merchant:catalog:manage") && hasMerchantPermission(actor, merchantId, "catalog:manage");
}

export interface OrderAccessTarget {
  id?: string;
  customerId: string;
  merchantId: string;
  assignedDriverProfileId?: string | null;
}

export type OrderReadScope =
  | { allowed: true; view: "customer" | "merchant" | "driver" | "operations" | "support_limited" | "finance_limited" }
  | { allowed: false; reason: "NO_ROLE" | "NOT_OWNER" | "NOT_ASSIGNED" | "MFA_REQUIRED" };

export function resolveOrderReadScope(
  actor: AuthenticatedActor,
  order: OrderAccessTarget,
): OrderReadScope {
  if (actor.roles.includes("OPERATIONS_ADMIN")) {
    return hasPermission(actor, "order:read:operations")
      ? { allowed: true, view: "operations" }
      : { allowed: false, reason: "MFA_REQUIRED" };
  }

  // Users may legitimately hold more than one role; test every applicable
  // tenant/assignment scope before denying access.
  if (actor.roles.includes("CUSTOMER") && actor.userId === order.customerId && hasPermission(actor, "order:read:self")) {
    return { allowed: true, view: "customer" };
  }

  if (
    (actor.roles.includes("MERCHANT_OWNER") || actor.roles.includes("MERCHANT_STAFF")) &&
    hasMerchantPermission(actor, order.merchantId, "orders:read") && hasPermission(actor, "order:read:merchant")
  ) {
    return { allowed: true, view: "merchant" };
  }

  if (
    actor.roles.includes("DRIVER") &&
    actor.driverProfileId &&
    actor.driverProfileId === order.assignedDriverProfileId && hasPermission(actor, "order:read:assigned")
  ) {
    return { allowed: true, view: "driver" };
  }

  if (
    actor.roles.includes("SUPPORT") &&
    order.id !== undefined && actor.supportCaseOrderIds?.includes(order.id) &&
    hasPermission(actor, "order:read:support-limited")
  ) {
    return { allowed: true, view: "support_limited" };
  }
  if (actor.roles.includes("FINANCE_ADMIN")) {
    return hasPermission(actor, "order:read:finance-limited")
      ? { allowed: true, view: "finance_limited" }
      : { allowed: false, reason: "MFA_REQUIRED" };
  }

  const hasScopedRole = actor.roles.some((role) =>
    role === "CUSTOMER" || role === "MERCHANT_OWNER" ||
    role === "MERCHANT_STAFF" || role === "DRIVER" || role === "SUPPORT"
  );
  return hasScopedRole
    ? { allowed: false, reason: "NOT_OWNER" }
    : { allowed: false, reason: "NO_ROLE" };
}

/**
 * Sensitive customer fields must not be returned to support by default.
 * This is a projection helper; callers should still apply case-based access
 * controls and audit logging before revealing any additional personal data.
 */
export function projectSupportOrder<T extends {
  id: string;
  publicCode: string;
  status: string;
  createdAt: Date | string;
  customerNote?: string | null;
}>(order: T) {
  return {
    id: order.id,
    publicCode: order.publicCode,
    status: order.status,
    createdAt: order.createdAt,
    customerNote: order.customerNote ?? null,
  };
}

export function requireMfaForPrivilegedRole(actor: AuthenticatedActor): boolean {
  const privileged = actor.roles.some((role) =>
    role === "OPERATIONS_ADMIN" || role === "FINANCE_ADMIN"
  );
  return !privileged || actor.mfaVerified;
}
