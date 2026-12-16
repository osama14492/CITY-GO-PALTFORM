const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const ts = require("typescript");
const { createPrismaClient } = require("../prisma/client.cjs");

require.extensions[".ts"] = function(module, filename) {
  const fs = require("node:fs");
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  module._compile(output, filename);
};

const prisma = createPrismaClient();
const { createOrder } = require("../orders/order-creation-service.ts");
const { transitionOrder } = require("../orders/order-transition-service.ts");
const { toGuestOrderTrackingDto } = require("../orders/guest-order-lookup-policy.ts");

test("PostgreSQL guest pickup order persists contact, server pricing, history, and idempotent replay", async () => {
  const suffix = crypto.randomUUID();
  let userId = null;
  let merchantId = null;
  try {
    const customerRole = await prisma.role.findUnique({ where: { code: "CUSTOMER" }, select: { id: true } });
    assert.ok(customerRole, "baseline CUSTOMER role must be seeded");

    const user = await prisma.user.create({
      data: {
        displayName: "Guest Order Integration",
        status: "ACTIVE",
        isGuest: true,
        roles: { create: { role: { connect: { id: customerRole.id } } } },
        customer: { create: {} },
      },
      select: { id: true },
    });
    userId = user.id;

    const merchant = await prisma.merchant.create({
      data: {
        legalName: "Guest Integration Merchant " + suffix,
        displayName: "Guest Integration Store",
        slug: "guest-integration-" + suffix,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    merchantId = merchant.id;

    const product = await prisma.product.create({
      data: {
        merchantId,
        nameAr: "قهوة اختبار",
        nameEn: "Integration Coffee",
        priceMinor: 1250n,
        currency: "EGP",
        status: "ACTIVE",
      },
      select: { id: true },
    });

    const actor = { userId, roles: ["CUSTOMER"], merchantIds: [], mfaVerified: false };
    const input = {
      merchantId,
      fulfillmentType: "PICKUP",
      guestContact: { name: "Guest Customer", phone: "01012345678" },
      items: [{ productId: product.id, quantity: 2 }],
    };
    const key = "guest-integration-" + suffix;

    const first = await createOrder(prisma, actor, input, key);
    assert.equal(first.ok, true);
    if (!first.ok) throw new Error("Guest order failed: " + first.code);
    assert.equal(first.replayed, false);
    assert.equal(first.body.totalMinor, "2500");
    assert.equal(first.body.currency, "EGP");

    const order = await prisma.order.findUnique({
      where: { id: first.body.orderId },
      include: { items: true, history: true, customer: { select: { isGuest: true } } },
    });
    assert.ok(order);
    assert.equal(order.guestName, "Guest Customer");
    assert.equal(order.guestPhone, "01012345678");
    assert.equal(order.customer.isGuest, true);
    assert.equal(order.subtotalMinor, 2500n);
    assert.equal(order.totalMinor, 2500n);
    assert.equal(order.items.length, 1);
    assert.equal(order.items[0].quantity, 2);
    assert.equal(order.items[0].unitPriceMinor, 1250n);
    assert.equal(order.items[0].lineTotalMinor, 2500n);
    assert.equal(order.history.length, 1);
    assert.equal(order.history[0].toStatus, "PENDING_MERCHANT");

    const replay = await createOrder(prisma, actor, input, key);
    assert.equal(replay.ok, true);
    if (!replay.ok) throw new Error("Idempotent replay failed: " + replay.code);
    assert.equal(replay.replayed, true);
    assert.equal(replay.body.orderId, first.body.orderId);
    assert.equal(await prisma.order.count({ where: { customerId: userId } }), 1);

    const changed = await createOrder(prisma, actor, {
      ...input,
      items: [{ productId: product.id, quantity: 3 }],
    }, key);
    assert.deepEqual(changed, { ok: false, code: "IDEMPOTENCY_KEY_REUSED", statusCode: 409 });

    const record = await prisma.idempotencyRecord.findUnique({
      where: { actorId_key: { actorId: userId, key } },
      select: { state: true, responseStatus: true, resourceId: true },
    });
    assert.equal(record.state, "COMPLETED");
    assert.equal(record.responseStatus, 201);
    assert.equal(record.resourceId, first.body.orderId);

    const stranger = {
      userId: crypto.randomUUID(), roles: ["CUSTOMER"], merchantIds: [], mfaVerified: false,
    };
    const denied = await transitionOrder(prisma, stranger, {
      orderId: first.body.orderId, to: "CANCELLED", reason: "Customer requested cancellation",
    });
    assert.deepEqual(denied, { ok: false, code: "NOT_AUTHORIZED" });

    const cancelled = await transitionOrder(prisma, actor, {
      orderId: first.body.orderId, to: "CANCELLED", reason: "Customer requested cancellation",
    });
    assert.equal(cancelled.ok, true);
    if (!cancelled.ok) throw new Error("Customer cancellation failed: " + cancelled.code);
    assert.equal(cancelled.from, "PENDING_MERCHANT");
    assert.equal(cancelled.to, "CANCELLED");

    const cancelledOrder = await prisma.order.findUnique({
      where: { id: first.body.orderId },
      include: { history: { orderBy: { createdAt: "asc" } } },
    });
    assert.equal(cancelledOrder.status, "CANCELLED");
    assert.equal(cancelledOrder.history.length, 2);
    assert.equal(cancelledOrder.history[1].fromStatus, "PENDING_MERCHANT");
    assert.equal(cancelledOrder.history[1].toStatus, "CANCELLED");
    assert.equal(cancelledOrder.history[1].note, "Customer requested cancellation");

    const cancellationAudit = await prisma.auditLog.findFirst({
      where: { actorId: userId, entityType: "ORDER", entityId: first.body.orderId, action: "ORDER_STATUS_CHANGED" },
      select: { metadata: true },
    });
    assert.equal(cancellationAudit.metadata.actorRole, "CUSTOMER");
    assert.equal(cancellationAudit.metadata.to, "CANCELLED");

    const lookupRecord = await prisma.order.findFirst({
      where: {
        publicCode: first.body.publicCode,
        guestPhone: "01012345678",
        customer: { is: { isGuest: true } },
      },
      select: {
        publicCode: true, status: true, fulfillmentType: true, currency: true,
        totalMinor: true, createdAt: true, updatedAt: true,
        merchant: { select: { displayName: true } },
        items: { select: { productName: true, quantity: true } },
        history: {
          select: { fromStatus: true, toStatus: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    assert.ok(lookupRecord, "guest order lookup must match both public code and phone");
    const trackingDto = toGuestOrderTrackingDto(lookupRecord);
    assert.equal(trackingDto.publicCode, first.body.publicCode);
    assert.equal(trackingDto.status, "CANCELLED");
    assert.equal(trackingDto.items[0].productName, "Integration Coffee");
    assert.equal(trackingDto.items[0].quantity, 2);
    assert.equal(trackingDto.history.length, 2);
    assert.deepEqual(Object.keys(trackingDto).sort(), [
      "createdAt", "currency", "fulfillmentType", "history", "items",
      "merchant", "publicCode", "status", "totalMinor", "updatedAt",
    ]);
    assert.equal("guestPhone" in trackingDto, false);
    assert.equal("guestName" in trackingDto, false);
    assert.equal("address" in trackingDto, false);

    const wrongPhoneLookup = await prisma.order.findFirst({
      where: {
        publicCode: first.body.publicCode,
        guestPhone: "01000000000",
        customer: { is: { isGuest: true } },
      },
      select: { id: true },
    });
    assert.equal(wrongPhoneLookup, null, "a wrong phone must not reveal the guest order");

  } finally {
    if (userId) {
      const orders = await prisma.order.findMany({ where: { customerId: userId }, select: { id: true } });
      const orderIds = orders.map((order) => order.id);
      if (orderIds.length) {
        await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.deliveryTask.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.ledgerEntry.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.supportCase.deleteMany({ where: { orderId: { in: orderIds } } });
        await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      }
      await prisma.auditLog.deleteMany({ where: { actorId: userId } });
      await prisma.idempotencyRecord.deleteMany({ where: { actorId: userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    if (merchantId) {
      await prisma.product.deleteMany({ where: { merchantId } });
      await prisma.merchant.deleteMany({ where: { id: merchantId } });
    }
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
