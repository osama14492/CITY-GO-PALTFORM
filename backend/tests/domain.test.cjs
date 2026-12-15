const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(overrides, request)) return overrides[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    loaded._compile(compiled.outputText, filename);
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports;
}

const auth = loadTs("../auth/authorization.ts");
const order = loadTs("../orders/order-rules.ts");
const inputs = loadTs("../auth/auth-input.ts");
const sessions = loadTs("../auth/session-policy.ts");
const tokenCrypto = loadTs("../auth/refresh-token-crypto.ts", { "./session-policy": sessions });
const idempotency = loadTs("../orders/idempotency-policy.ts");
const profileInputs = loadTs("../profile/profile-input.ts", { "../auth/auth-input": inputs });
const productInputs = loadTs("../merchant/product-input.ts");

const targetOrder = {
  id: "order-1",
  customerId: "customer-1",
  merchantId: "merchant-1",
  assignedDriverProfileId: "driver-profile-1",
};
const actor = (overrides = {}) => ({
  userId: "user-1",
  roles: [],
  merchantIds: [],
  mfaVerified: false,
  ...overrides,
});

test("customer can read only their own order", () => {
  const owner = actor({ userId: "customer-1", roles: ["CUSTOMER"] });
  assert.deepEqual(auth.resolveOrderReadScope(owner, targetOrder), { allowed: true, view: "customer" });
  const stranger = actor({ roles: ["CUSTOMER"] });
  assert.equal(auth.resolveOrderReadScope(stranger, targetOrder).allowed, false);
});

test("merchant access is scoped to active merchant membership", () => {
  const member = actor({ roles: ["MERCHANT_OWNER"], merchantIds: ["merchant-1"], merchantPermissions: { "merchant-1": auth.permissionsForMerchantRole("OWNER") } });
  assert.equal(auth.canAccessMerchant(member, "merchant-1"), true);
  assert.equal(auth.canAccessMerchant(member, "merchant-2"), false);
  assert.equal(auth.resolveOrderReadScope(member, targetOrder).view, "merchant");
});

test("driver can read only an order assigned to their driver profile", () => {
  const assigned = actor({ roles: ["DRIVER"], driverProfileId: "driver-profile-1" });
  assert.equal(auth.resolveOrderReadScope(assigned, targetOrder).view, "driver");
  const otherDriver = actor({ roles: ["DRIVER"], driverProfileId: "driver-profile-2" });
  assert.equal(auth.resolveOrderReadScope(otherDriver, targetOrder).allowed, false);
});

test("support receives a limited projection and requires its explicit permission", () => {
  const support = actor({ roles: ["SUPPORT"], supportCaseOrderIds: ["order-1"] });
  assert.equal(auth.resolveOrderReadScope(support, targetOrder).view, "support_limited");
  const unassignedSupport = actor({ roles: ["SUPPORT"] });
  assert.deepEqual(auth.resolveOrderReadScope(unassignedSupport, targetOrder), { allowed: false, reason: "NOT_OWNER" });
  const projected = auth.projectSupportOrder({
    id: "o1", publicCode: "CG-1", status: "ACCEPTED", createdAt: new Date(),
    customerNote: "Leave at reception", phone: "01000000000", address: "private address",
  });
  assert.equal("phone" in projected, false);
  assert.equal("address" in projected, false);
});

test("operations and finance require MFA for privileged order reads", () => {
  const ops = actor({ roles: ["OPERATIONS_ADMIN"] });
  assert.equal(auth.resolveOrderReadScope(ops, targetOrder).allowed, false);
  assert.equal(auth.resolveOrderReadScope({ ...ops, mfaVerified: true }, targetOrder).view, "operations");
  const finance = actor({ roles: ["FINANCE_ADMIN"] });
  assert.equal(auth.resolveOrderReadScope(finance, targetOrder).allowed, false);
  assert.equal(auth.resolveOrderReadScope({ ...finance, mfaVerified: true }, targetOrder).view, "finance_limited");
});

test("dispatch controls assignment and drivers control pickup/delivery", () => {
  assert.equal(order.canTransitionOrder("READY_FOR_PICKUP", "ASSIGNED", "MERCHANT").allowed, false);
  assert.equal(order.canTransitionOrder("READY_FOR_PICKUP", "ASSIGNED", "OPERATIONS").allowed, true);
  assert.equal(order.canTransitionOrder("READY_FOR_PICKUP", "PICKED_UP", "MERCHANT").allowed, false);
  assert.equal(order.canTransitionOrder("ASSIGNED", "PICKED_UP", "DRIVER").allowed, true);
  assert.equal(order.canTransitionOrder("PICKED_UP", "DELIVERED", "DRIVER").allowed, true);
  assert.equal(order.canTransitionOrder("DELIVERED", "CANCELLED", "OPERATIONS").allowed, false);
});

test("cancellation and rejection require a concise audit reason", () => {
  assert.deepEqual(order.validateOrderTransitionRequest({
    from: "PENDING_MERCHANT", to: "CANCELLED", actor: "CUSTOMER",
  }), { valid: false, reason: "REASON_REQUIRED" });
  assert.deepEqual(order.validateOrderTransitionRequest({
    from: "PENDING_MERCHANT", to: "CANCELLED", actor: "CUSTOMER", reason: "Changed my mind",
  }), { valid: true });
  assert.deepEqual(order.validateOrderTransitionRequest({
    from: "PENDING_MERCHANT", to: "CANCELLED", actor: "CUSTOMER", reason: "x".repeat(501),
  }), { valid: false, reason: "REASON_TOO_LONG" });
});

test("order totals use integer minor units and reject invalid lines", () => {
  assert.equal(order.calculateOrderTotalMinor([
    { unitPriceMinor: 125n, quantity: 2 },
    { unitPriceMinor: 50n, quantity: 1 },
  ]), 300n);
  assert.throws(() => order.calculateOrderTotalMinor([
    { unitPriceMinor: -1n, quantity: 1 },
  ]), RangeError);
});

test("idempotency keys must be bounded and URL-safe", () => {
  assert.equal(order.validateIdempotencyKey("order:request:123456"), true);
  assert.equal(order.validateIdempotencyKey("short"), false);
  assert.equal(order.validateIdempotencyKey("invalid key with spaces"), false);
});

test("email and Egyptian phone inputs normalize consistently", () => {
  assert.deepEqual(inputs.normalizeEmail("  USER@Example.com "), { valid: true, value: "user@example.com" });
  assert.equal(inputs.normalizeEmail("not-an-email").valid, false);
  assert.deepEqual(inputs.normalizeEgyptianPhone("010 1234 5678"), { valid: true, value: "+201012345678" });
  assert.deepEqual(inputs.normalizeEgyptianPhone("+20 1012345678"), { valid: true, value: "+201012345678" });
  assert.equal(inputs.normalizeEgyptianPhone("12345").valid, false);
});

test("password and display-name policies reject unsafe inputs", () => {
  assert.equal(inputs.validatePasswordPolicy("A-long-and-unique-passphrase-42").valid, true);
  assert.equal(inputs.validatePasswordPolicy("123456").valid, false);
  assert.equal(inputs.validateDisplayName("  CITY   GO  ").value, "CITY GO");
  assert.equal(inputs.validateDisplayName("<script>").valid, false);
});

test("refresh sessions reject replay, revocation, expiry and invalid timestamps", () => {
  const now = new Date("2026-12-15T12:00:00.000Z");
  const active = { expiresAt: new Date("2026-12-16T12:00:00.000Z"), consumedAt: null, revokedAt: null };
  assert.deepEqual(sessions.evaluateRefreshSession(active, now), { allowed: true });
  assert.deepEqual(sessions.evaluateRefreshSession({ ...active, consumedAt: now }, now), {
    allowed: false, reason: "REPLAY_DETECTED",
  });
  assert.deepEqual(sessions.evaluateRefreshSession({ ...active, revokedAt: now }, now), {
    allowed: false, reason: "REVOKED",
  });
  assert.deepEqual(sessions.evaluateRefreshSession({ ...active, expiresAt: now }, now), {
    allowed: false, reason: "EXPIRED",
  });
  assert.deepEqual(sessions.evaluateRefreshSession({
    ...active, expiresAt: new Date("invalid"),
  }, now), { allowed: false, reason: "INVALID_STATE" });
  assert.equal(sessions.shouldRevokeRefreshFamily({ allowed: false, reason: "REPLAY_DETECTED" }), true);
});

test("refresh token secret format is strict", () => {
  assert.equal(sessions.isValidRefreshTokenSecret("a".repeat(43)), true);
  assert.equal(sessions.isValidRefreshTokenSecret("short"), false);
});


test("refresh token generation returns a one-time secret and a SHA-256 hash", () => {
  const first = tokenCrypto.createRefreshTokenSecret();
  const second = tokenCrypto.createRefreshTokenSecret();
  assert.equal(sessions.isValidRefreshTokenSecret(first.rawToken), true);
  assert.equal(first.tokenHash.length, 64);
  assert.match(first.tokenHash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.rawToken, first.tokenHash);
  assert.notEqual(first.rawToken, second.rawToken);
  assert.equal(tokenCrypto.hashRefreshTokenSecret(first.rawToken), first.tokenHash);
  assert.throws(() => tokenCrypto.hashRefreshTokenSecret("not-a-valid-token"), TypeError);
});


test("idempotency distinguishes new, replayed, conflicting and in-progress requests", () => {
  const now = new Date("2026-12-15T12:00:00.000Z");
  const requestHash = "a".repeat(64);
  const active = {
    requestHash,
    state: "COMPLETED",
    expiresAt: new Date("2026-12-16T12:00:00.000Z"),
    responseStatus: 201,
    responseBody: { orderId: "order-1" },
  };
  assert.deepEqual(idempotency.evaluateIdempotencyRecord(null, requestHash, now), { kind: "EXECUTE" });
  assert.deepEqual(idempotency.evaluateIdempotencyRecord(active, requestHash, now), {
    kind: "REPLAY", statusCode: 201, body: { orderId: "order-1" },
  });
  assert.deepEqual(idempotency.evaluateIdempotencyRecord({ ...active, requestHash: "b".repeat(64) }, requestHash, now), {
    kind: "CONFLICT",
  });
  assert.deepEqual(idempotency.evaluateIdempotencyRecord({ ...active, state: "PROCESSING" }, requestHash, now), {
    kind: "IN_PROGRESS",
  });
  assert.deepEqual(idempotency.evaluateIdempotencyRecord({ ...active, expiresAt: now }, requestHash, now), {
    kind: "EXECUTE",
  });
});

test("idempotency rejects malformed hashes and corrupt completed records", () => {
  const now = new Date("2026-12-15T12:00:00.000Z");
  assert.equal(idempotency.isValidRequestHash("f".repeat(64)), true);
  assert.equal(idempotency.isValidRequestHash("not-a-hash"), false);
  assert.deepEqual(idempotency.evaluateIdempotencyRecord(null, "bad", now), {
    kind: "INVALID_REQUEST_HASH",
  });
  assert.deepEqual(idempotency.evaluateIdempotencyRecord({
    requestHash: "c".repeat(64), state: "COMPLETED",
    expiresAt: new Date("2026-12-16T12:00:00.000Z"),
    responseStatus: null, responseBody: null,
  }, "c".repeat(64), now), { kind: "INVALID_RECORD" });
});

const pricing = loadTs("../orders/order-pricing.ts");

test("order pricing uses active server catalog prices and integer minor units", () => {
  const result = pricing.calculateAuthoritativeOrderPrice({
    merchantId: "merchant-1",
    currency: "EGP",
    requestedLines: [{ productId: "p1", quantity: 2 }, { productId: "p2", quantity: 1 }],
    catalogProducts: [
      { id: "p1", merchantId: "merchant-1", name: "Burger", currency: "EGP", priceMinor: 12500n, status: "ACTIVE", available: true },
      { id: "p2", merchantId: "merchant-1", name: "Water", currency: "EGP", priceMinor: 2000n, status: "ACTIVE", available: true },
    ],
    deliveryFeeMinor: 1500n,
    discountMinor: 1000n,
  });
  assert.equal(result.valid, true);
  assert.equal(result.subtotalMinor, 27000n);
  assert.equal(result.totalMinor, 27500n);
  assert.equal(result.items[0].lineTotalMinor, 25000n);
});

test("order pricing rejects unavailable, foreign and cross-currency products", () => {
  const base = {
    merchantId: "merchant-1", currency: "EGP",
    requestedLines: [{ productId: "p1", quantity: 1 }],
    deliveryFeeMinor: 0n, discountMinor: 0n,
  };
  const product = { id: "p1", merchantId: "merchant-1", name: "Meal", currency: "EGP", priceMinor: 100n, status: "ACTIVE", available: true };
  assert.deepEqual(pricing.calculateAuthoritativeOrderPrice({ ...base, catalogProducts: [{ ...product, available: false }] }), {
    valid: false, code: "PRODUCT_UNAVAILABLE",
  });
  assert.deepEqual(pricing.calculateAuthoritativeOrderPrice({ ...base, catalogProducts: [{ ...product, merchantId: "merchant-2" }] }), {
    valid: false, code: "WRONG_MERCHANT",
  });
  assert.deepEqual(pricing.calculateAuthoritativeOrderPrice({ ...base, catalogProducts: [{ ...product, currency: "USD" }] }), {
    valid: false, code: "CURRENCY_MISMATCH",
  });
});

test("order pricing rejects duplicate lines, invalid discounts and invalid quantities", () => {
  const product = { id: "p1", merchantId: "merchant-1", name: "Meal", currency: "EGP", priceMinor: 100n, status: "ACTIVE", available: true };
  const base = {
    merchantId: "merchant-1", currency: "EGP", catalogProducts: [product],
    deliveryFeeMinor: 0n, discountMinor: 0n,
  };
  assert.deepEqual(pricing.calculateAuthoritativeOrderPrice({ ...base, requestedLines: [{ productId: "p1", quantity: 1 }, { productId: "p1", quantity: 1 }] }), {
    valid: false, code: "DUPLICATE_PRODUCT",
  });
  assert.deepEqual(pricing.calculateAuthoritativeOrderPrice({ ...base, requestedLines: [{ productId: "p1", quantity: 100 }] }), {
    valid: false, code: "INVALID_QUANTITY",
  });
  assert.deepEqual(pricing.calculateAuthoritativeOrderPrice({ ...base, requestedLines: [{ productId: "p1", quantity: 1 }], discountMinor: 101n }), {
    valid: false, code: "DISCOUNT_EXCEEDS_TOTAL",
  });
});


test("order transition authorization enforces customer, merchant, driver and MFA scopes", () => {
  const target = { customerId: "customer-1", merchantId: "merchant-1", assignedDriverProfileId: "driver-1" };
  const base = { userId: "user-x", roles: [], merchantIds: [], mfaVerified: false };
  assert.deepEqual(order.authorizeOrderTransitionActor({
    actor: { ...base, userId: "customer-1", roles: ["CUSTOMER"] },
    order: target, from: "PENDING_MERCHANT", to: "CANCELLED",
  }), { allowed: true, transitionActor: "CUSTOMER" });
  assert.deepEqual(order.authorizeOrderTransitionActor({
    actor: { ...base, roles: ["MERCHANT_STAFF"], merchantIds: ["merchant-1"] },
    order: target, from: "PENDING_MERCHANT", to: "ACCEPTED",
  }), { allowed: true, transitionActor: "MERCHANT" });
  assert.deepEqual(order.authorizeOrderTransitionActor({
    actor: { ...base, roles: ["DRIVER"], driverProfileId: "driver-1" },
    order: target, from: "ASSIGNED", to: "PICKED_UP",
  }), { allowed: true, transitionActor: "DRIVER" });
  assert.deepEqual(order.authorizeOrderTransitionActor({
    actor: { ...base, roles: ["OPERATIONS_ADMIN"] },
    order: target, from: "PICKED_UP", to: "DELIVERED",
  }), { allowed: false, reason: "MFA_REQUIRED" });
  assert.deepEqual(order.authorizeOrderTransitionActor({
    actor: { ...base, roles: ["DRIVER"], driverProfileId: "driver-2" },
    order: target, from: "ASSIGNED", to: "PICKED_UP",
  }), { allowed: false, reason: "NOT_AUTHORIZED" });
});


test("merchant membership roles grant only their explicit tenant permissions", () => {
  const catalogEditor = actor({ roles: ["MERCHANT_STAFF"], merchantIds: ["merchant-1"], merchantPermissions: { "merchant-1": auth.permissionsForMerchantRole("CATALOG_EDITOR") } });
  const viewer = actor({ roles: ["MERCHANT_STAFF"], merchantIds: ["merchant-1"], merchantPermissions: { "merchant-1": auth.permissionsForMerchantRole("VIEWER") } });
  assert.equal(auth.hasMerchantPermission(catalogEditor, "merchant-1", "catalog:manage"), true);
  assert.equal(auth.hasMerchantPermission(catalogEditor, "merchant-1", "orders:manage"), false);
  assert.equal(auth.hasMerchantPermission(viewer, "merchant-1", "orders:read"), true);
  assert.equal(auth.hasMerchantPermission(viewer, "merchant-2", "orders:read"), false);
  assert.deepEqual(auth.permissionsForMerchantRole("UNKNOWN"), []);
});


test("self-profile permission is available to every role and privileged admins require MFA", () => {
  for (const role of auth.APP_ROLES.filter((value) => value !== "OPERATIONS_ADMIN" && value !== "FINANCE_ADMIN")) {
    assert.equal(auth.hasPermission(actor({ roles: [role] }), "profile:write:self"), true);
  }
  assert.equal(auth.hasPermission(actor({ roles: ["OPERATIONS_ADMIN"] }), "profile:write:self"), false);
  assert.equal(auth.hasPermission(actor({ roles: ["OPERATIONS_ADMIN"], mfaVerified: true }), "profile:write:self"), true);
  assert.equal(auth.hasPermission(actor({ roles: ["FINANCE_ADMIN"], mfaVerified: true }), "profile:write:self"), true);
});

test("profile patch accepts display name only and rejects contact changes before verification workflow", () => {
  assert.deepEqual(profileInputs.parseProfilePatch({ displayName: "  Osama   Ashraf " }), {
    valid: true, value: { displayName: "Osama Ashraf" },
  });
  assert.equal(profileInputs.parseProfilePatch({ displayName: "<script>" }).valid, false);
  assert.equal(profileInputs.parseProfilePatch({ email: "new@example.com" }).valid, false);
  assert.equal(profileInputs.parseProfilePatch({ displayName: "Valid Name", phone: "+201012345678" }).valid, false);
});

test("address creation normalizes Egyptian phone and validates coordinates", () => {
  const valid = profileInputs.parseAddressInput({
    label: "Home", recipient: "Osama Ashraf", phone: "010 1234 5678",
    addressLine: "Building 10, Street 5", area: "Sheraton", city: "Hurghada",
    latitude: 27.2, longitude: 33.8,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.value.phone, "+201012345678");
  assert.equal(profileInputs.parseAddressInput({
    recipient: "Osama", phone: "123", addressLine: "Main street 5", area: "Sheraton",
  }).valid, false);
  assert.deepEqual(profileInputs.parseAddressInput({
    recipient: "Osama", phone: "01012345678", addressLine: "Main street 5", area: "Sheraton",
    latitude: 27.2,
  }), { valid: false, reason: "INVALID_COORDINATES" });
  assert.deepEqual(profileInputs.parseAddressInput({
    recipient: "Osama", phone: "01012345678", addressLine: "Main street 5", area: "Sheraton",
    latitude: 91, longitude: 33.8,
  }), { valid: false, reason: "INVALID_COORDINATES" });
});

test("address partial updates reject unknown fields and empty patches", () => {
  assert.deepEqual(profileInputs.parseAddressInput({ area: "Sakala" }, true), {
    valid: true, value: { area: "Sakala" },
  });
  assert.equal(profileInputs.parseAddressInput({ admin: true }, true).valid, false);
  assert.equal(profileInputs.parseAddressInput({}, true).valid, false);
});

test("driver pickup requires explicit task acceptance", () => {
  assert.equal(order.canDriverPickUpTask("ACCEPTED"), true);
  for (const status of ["OFFERED", "ASSIGNED", "PICKED_UP", "DELIVERED", "FAILED", "CANCELLED", null, undefined]) {
    assert.equal(order.canDriverPickUpTask(status), false);
  }
});

test("merchant product creation validates bilingual names, minor-unit price and currency", () => {
  const valid = productInputs.parseMerchantProductInput({
    nameAr: "وجبة", nameEn: "Meal", priceMinor: "12500", currency: "EGP",
  });
  assert.deepEqual(valid, {
    valid: true,
    value: { nameAr: "وجبة", nameEn: "Meal", priceMinor: "12500", currency: "EGP" },
  });
  assert.equal(productInputs.parseMerchantProductInput({
    nameAr: "Meal", nameEn: "Meal", priceMinor: "0", currency: "EGP",
  }).valid, false);
  assert.equal(productInputs.parseMerchantProductInput({
    nameAr: "Meal", nameEn: "Meal", priceMinor: "1.25", currency: "EGP",
  }).valid, false);
  assert.equal(productInputs.parseMerchantProductInput({
    nameAr: "Meal", nameEn: "Meal", priceMinor: "100", currency: "egp",
  }).valid, false);
});

test("merchant product patch is partial but rejects unknown, empty and unsafe fields", () => {
  assert.deepEqual(productInputs.parseMerchantProductInput({ status: "OUT_OF_STOCK" }, true), {
    valid: true, value: { status: "OUT_OF_STOCK" },
  });
  assert.equal(productInputs.parseMerchantProductInput({}, true).valid, false);
  assert.equal(productInputs.parseMerchantProductInput({ merchantId: "attacker" }, true).valid, false);
  assert.equal(productInputs.parseMerchantProductInput({ nameEn: "<script>" }, true).valid, false);
  assert.equal(productInputs.parseMerchantProductInput({ status: "DELETED" }, true).valid, false);
});

const driverAvailability = loadTs("../orders/driver-availability-policy.ts");

test("drivers can go online and offline only when no active delivery is held", () => {
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "OFFLINE", targetStatus: "AVAILABLE", hasActiveTask: false,
  }), { allowed: true, idempotent: false });
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "AVAILABLE", targetStatus: "OFFLINE", hasActiveTask: false,
  }), { allowed: true, idempotent: false });
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "AVAILABLE", targetStatus: "OFFLINE", hasActiveTask: true,
  }), { allowed: false, reason: "ACTIVE_TASK_EXISTS" });
});

test("busy, suspended and invalid driver status transitions fail closed", () => {
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "BUSY", targetStatus: "OFFLINE", hasActiveTask: false,
  }), { allowed: false, reason: "DRIVER_BUSY" });
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "SUSPENDED", targetStatus: "AVAILABLE", hasActiveTask: false,
  }), { allowed: false, reason: "INVALID_CURRENT_STATUS" });
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "OFFLINE", targetStatus: "SUSPENDED", hasActiveTask: false,
  }), { allowed: false, reason: "INVALID_TARGET" });
});

test("driver availability changes are idempotent when already in requested state", () => {
  assert.deepEqual(driverAvailability.evaluateDriverAvailabilityChange({
    currentStatus: "AVAILABLE", targetStatus: "AVAILABLE", hasActiveTask: true,
  }), { allowed: true, idempotent: true });
});
