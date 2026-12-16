const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const ts = require("typescript");
const { createPrismaClient } = require("../prisma/client.cjs");
require.extensions[".ts"] = function(module, filename) {
  const fs = require("node:fs");
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  module._compile(output, filename);
};
const prisma = createPrismaClient();
const { transitionOrder } = require("../orders/order-transition-service.ts");
const { assignDeliveryDriver } = require("../orders/driver-assignment-service.ts");
const { acceptDriverTask } = require("../orders/driver-task-acceptance-service.ts");
const { changeDriverAvailability } = require("../orders/driver-availability-service.ts");

test("PostgreSQL delivery lifecycle enforces merchant, operations and assigned-driver boundaries", async () => {
  const suffix = crypto.randomUUID();
  const userIds = [];
  let merchantId = null, orderId = null, taskId = null, driverId = null;
  const roleId = async (code) => {
    const role = await prisma.role.findUnique({ where: { code }, select: { id: true } });
    assert.ok(role, "baseline role missing: " + code);
    return role.id;
  };
  const makeUser = async (name, code) => {
    const user = await prisma.user.create({
      data: { displayName: name, status: "ACTIVE", roles: { create: { role: { connect: { id: await roleId(code) } } } } },
      select: { id: true },
    });
    userIds.push(user.id);
    return user.id;
  };
  try {
    const merchantUserId = await makeUser("Lifecycle Merchant", "MERCHANT_OWNER");
    const driverUserId = await makeUser("Lifecycle Driver", "DRIVER");
    const operationsUserId = await makeUser("Lifecycle Operations", "OPERATIONS_ADMIN");
    const customerUserId = await makeUser("Lifecycle Customer", "CUSTOMER");
    const merchant = await prisma.merchant.create({
      data: { legalName: "Lifecycle Merchant " + suffix, displayName: "Lifecycle Test Store", slug: "lifecycle-" + suffix, status: "ACTIVE" },
      select: { id: true },
    });
    merchantId = merchant.id;
    await prisma.merchantMember.create({ data: { merchantId, userId: merchantUserId, memberRole: "OWNER" } });
    const driver = await prisma.driverProfile.create({ data: { userId: driverUserId, status: "AVAILABLE" }, select: { id: true } });
    driverId = driver.id;
    const order = await prisma.order.create({
      data: {
        publicCode: "CG-" + suffix.replaceAll("-", "").slice(0, 10).toUpperCase(),
        customerId: customerUserId, merchantId, status: "PENDING_MERCHANT", fulfillmentType: "DELIVERY",
        currency: "EGP", subtotalMinor: 1200n, deliveryFeeMinor: 0n, discountMinor: 0n, totalMinor: 1200n,
      },
      select: { id: true },
    });
    orderId = order.id;
    const task = await prisma.deliveryTask.create({ data: { orderId, status: "OFFERED" }, select: { id: true } });
    taskId = task.id;

    const merchantActor = { userId: merchantUserId, roles: ["MERCHANT_OWNER"], merchantIds: [merchantId], merchantPermissions: { [merchantId]: ["orders:manage"] }, mfaVerified: false };
    const wrongTenant = await transitionOrder(prisma, { ...merchantActor, merchantIds: [], merchantPermissions: {} }, { orderId, to: "ACCEPTED" });
    assert.deepEqual(wrongTenant, { ok: false, code: "NOT_AUTHORIZED" });
    for (const to of ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"]) {
      const result = await transitionOrder(prisma, merchantActor, { orderId, to });
      assert.equal(result.ok, true, "merchant transition " + to);
    }

    const operationsActor = { userId: operationsUserId, roles: ["OPERATIONS_ADMIN"], merchantIds: [], mfaVerified: true };
    const noMfa = await assignDeliveryDriver(prisma, { ...operationsActor, mfaVerified: false }, orderId, driverId);
    assert.deepEqual(noMfa, { ok: false, code: "MFA_REQUIRED" });
    const assigned = await assignDeliveryDriver(prisma, operationsActor, orderId, driverId);
    assert.equal(assigned.ok, true);
    if (!assigned.ok) throw new Error("dispatch failed: " + assigned.code);
    assert.equal(assigned.taskId, taskId);

    const earlyPickup = await transitionOrder(prisma, {
      userId: driverUserId, roles: ["DRIVER"], merchantIds: [], driverProfileId: driverId, mfaVerified: false,
    }, { orderId, to: "PICKED_UP" });
    assert.deepEqual(earlyPickup, { ok: false, code: "INVALID_TRANSITION" });

    const driverActor = { userId: driverUserId, roles: ["DRIVER"], merchantIds: [], driverProfileId: driverId, mfaVerified: false };
    const wrongDriver = await acceptDriverTask(prisma, { ...driverActor, driverProfileId: crypto.randomUUID() }, taskId);
    assert.deepEqual(wrongDriver, { ok: false, code: "INVALID_ASSIGNMENT" });
    const accepted = await acceptDriverTask(prisma, driverActor, taskId);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) throw new Error("accept failed: " + accepted.code);
    assert.equal(accepted.replayed, false);

    const prematureDelivery = await transitionOrder(prisma, driverActor, { orderId, to: "DELIVERED" });
    assert.deepEqual(prematureDelivery, { ok: false, code: "INVALID_TRANSITION" });
    const goOfflineWhileBusy = await changeDriverAvailability(prisma, driverActor, "OFFLINE");
    assert.deepEqual(goOfflineWhileBusy, { ok: false, code: "DRIVER_BUSY" });

    const replay = await acceptDriverTask(prisma, driverActor, taskId);
    assert.equal(replay.ok, true);
    if (!replay.ok) throw new Error("accept replay failed: " + replay.code);
    assert.equal(replay.replayed, true);

    const picked = await transitionOrder(prisma, driverActor, { orderId, to: "PICKED_UP" });
    assert.equal(picked.ok, true);
    const delivered = await transitionOrder(prisma, driverActor, { orderId, to: "DELIVERED" });
    assert.equal(delivered.ok, true);

    const reopen = await transitionOrder(prisma, merchantActor, { orderId, to: "PREPARING" });
    assert.deepEqual(reopen, { ok: false, code: "INVALID_TRANSITION" });

    const final = await prisma.order.findUnique({ where: { id: orderId }, include: { deliveryTask: true, history: { orderBy: { createdAt: "asc" } } } });
    assert.equal(final.status, "DELIVERED");
    assert.equal(final.deliveryTask.status, "DELIVERED");
    assert.equal(final.deliveryTask.driverId, driverId);
    assert.deepEqual(final.history.map(x => x.toStatus), ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "ASSIGNED", "PICKED_UP", "DELIVERED"]);
    const driverFinal = await prisma.driverProfile.findUnique({ where: { id: driverId }, select: { status: true } });
    assert.equal(driverFinal.status, "AVAILABLE");
    const audits = await prisma.auditLog.findMany({
      where: { OR: [{ actorId: operationsUserId, entityId: orderId }, { actorId: driverUserId, entityId: taskId }, { actorId: driverUserId, entityId: orderId }] },
      select: { action: true },
    });
    const actions = audits.map(x => x.action);
    assert.ok(actions.includes("DELIVERY_DRIVER_ASSIGNED"));
    assert.ok(actions.includes("DELIVERY_TASK_ACCEPTED"));
    assert.ok(actions.filter(x => x === "ORDER_STATUS_CHANGED").length >= 2);
  } finally {
    if (orderId) {
      await prisma.orderStatusHistory.deleteMany({ where: { orderId } });
      await prisma.deliveryTask.deleteMany({ where: { orderId } });
      await prisma.order.deleteMany({ where: { id: orderId } });
      await prisma.auditLog.deleteMany({ where: { entityType: "ORDER", entityId: orderId } });
    }
    if (taskId) await prisma.auditLog.deleteMany({ where: { entityType: "DELIVERY_TASK", entityId: taskId } });
    if (driverId) await prisma.driverProfile.deleteMany({ where: { id: driverId } });
    if (merchantId) {
      await prisma.merchantMember.deleteMany({ where: { merchantId } });
      await prisma.merchant.deleteMany({ where: { id: merchantId } });
    }
    if (userIds.length) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
  }
});
test.after(async () => { await prisma.$disconnect(); });
