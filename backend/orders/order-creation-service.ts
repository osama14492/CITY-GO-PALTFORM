import { randomUUID } from "node:crypto";
import { Prisma, PrismaClient, FulfillmentType } from "@prisma/client";
import type { AuthenticatedActor } from "../auth/authorization";
import { hasPermission } from "../auth/authorization";
import { validateCreateOrderInput, validateIdempotencyKey, type CreateOrderInput } from "./order-rules";
import { calculateAuthoritativeOrderPrice } from "./order-pricing";
import { evaluateIdempotencyRecord } from "./idempotency-policy";
import { hashOrderRequest, toMinorUnitString } from "./order-creation-policy";

export type DeliveryResolution =
  | { ok: true; serviceAreaId: string; feeMinor: bigint }
  | { ok: false; code: "DELIVERY_UNAVAILABLE" | "OUTSIDE_SERVICE_AREA" };

export type DeliveryResolver = (input: {
  tx: Prisma.TransactionClient;
  address: { id: string; area: string; city: string; latitude: Prisma.Decimal | null; longitude: Prisma.Decimal | null };
  merchantId: string;
}) => Promise<DeliveryResolution>;

export type CreateOrderResult =
  | { ok: true; replayed: boolean; statusCode: 201; body: { orderId: string; publicCode: string; status: "PENDING_MERCHANT"; currency: string; totalMinor: string } }
  | { ok: false; code: string; statusCode: 400 | 403 | 404 | 409 | 422 };

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function failed(code: string, statusCode: 400 | 403 | 404 | 409 | 422): CreateOrderResult {
  return { ok: false, code, statusCode };
}

function replayResult(record: { responseStatus: number | null; responseBody: Prisma.JsonValue | null }): CreateOrderResult | null {
  if (record.responseStatus !== 201 || !record.responseBody || typeof record.responseBody !== "object" || Array.isArray(record.responseBody)) return null;
  const body = record.responseBody as Record<string, unknown>;
  if (typeof body.orderId !== "string" || typeof body.publicCode !== "string" ||
      body.status !== "PENDING_MERCHANT" || typeof body.currency !== "string" ||
      typeof body.totalMinor !== "string") return null;
  return { ok: true, replayed: true, statusCode: 201, body: {
    orderId: body.orderId, publicCode: body.publicCode,
    status: "PENDING_MERCHANT", currency: body.currency, totalMinor: body.totalMinor,
  } };
}

/** Creates an order atomically. Actor must originate from a verified server session. */
export async function createOrder(
  db: PrismaClient,
  actor: AuthenticatedActor,
  input: CreateOrderInput,
  idempotencyKey: string | null | undefined,
  resolveDelivery?: DeliveryResolver,
): Promise<CreateOrderResult> {
  if (!hasPermission(actor, "order:create:self") || !actor.roles.includes("CUSTOMER")) return failed("NOT_AUTHORIZED", 403);
  if (typeof idempotencyKey !== "string" || !validateIdempotencyKey(idempotencyKey)) return failed("INVALID_IDEMPOTENCY_KEY", 400);
  const key = idempotencyKey;
  const validation = validateCreateOrderInput(input);
  if (!validation.valid) return failed(validation.code, 422);
  if (input.customerNote && input.customerNote.trim().length > 1000) return failed("CUSTOMER_NOTE_TOO_LONG", 422);
  if (input.fulfillmentType === "DELIVERY" && !resolveDelivery) return failed("DELIVERY_POLICY_NOT_CONFIGURED", 422);

  const requestHash = hashOrderRequest(input);
  const now = new Date();

  try {
    return await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const user = await tx.user.findFirst({ where: { id: actor.userId, status: "ACTIVE" }, select: { id: true, isGuest: true } });
      if (!user) return failed("CUSTOMER_NOT_ACTIVE", 403);
      if (user.isGuest !== Boolean(input.guestContact)) return failed("GUEST_CONTACT_REQUIRED", 422);

      const prior = await tx.idempotencyRecord.findUnique({
        where: { actorId_key: { actorId: actor.userId, key } },
      });
      const decision = evaluateIdempotencyRecord(prior ? {
        requestHash: prior.requestHash, state: prior.state, expiresAt: prior.expiresAt,
        responseStatus: prior.responseStatus, responseBody: prior.responseBody,
      } : null, requestHash, now);
      if (decision.kind === "CONFLICT") return failed("IDEMPOTENCY_KEY_REUSED", 409);
      if (decision.kind === "IN_PROGRESS") return failed("REQUEST_IN_PROGRESS", 409);
      if (decision.kind === "REPLAY") {
        return replayResult({ responseStatus: decision.statusCode, responseBody: decision.body as Prisma.JsonValue }) ?? failed("IDEMPOTENCY_RECORD_INVALID", 409);
      }
      if (decision.kind !== "EXECUTE") return failed("IDEMPOTENCY_RECORD_INVALID", 409);

      const merchant = await tx.merchant.findFirst({ where: { id: input.merchantId, status: "ACTIVE" }, select: { id: true } });
      if (!merchant) return failed("MERCHANT_UNAVAILABLE", 404);

      let address: { id: string; area: string; city: string; latitude: Prisma.Decimal | null; longitude: Prisma.Decimal | null } | null = null;
      if (input.fulfillmentType === "DELIVERY") {
        address = await tx.address.findFirst({
          where: { id: input.addressId!, userId: actor.userId },
          select: { id: true, area: true, city: true, latitude: true, longitude: true },
        });
        if (!address) return failed("ADDRESS_NOT_FOUND", 404);
        // Never silently fall back to city/area text for a point-in-polygon decision.
        if (address.latitude === null || address.longitude === null) {
          return failed("DELIVERY_ADDRESS_LOCATION_REQUIRED", 422);
        }
      }

      const products = await tx.product.findMany({
        where: { id: { in: input.items.map((line) => line.productId) }, merchantId: merchant.id },
        select: { id: true, merchantId: true, nameAr: true, nameEn: true, currency: true, priceMinor: true, status: true },
      });
      if (products.length !== input.items.length) return failed("PRODUCT_NOT_FOUND_OR_WRONG_MERCHANT", 422);
      const currency = products[0]?.currency;
      if (!currency) return failed("INVALID_CATALOG_CURRENCY", 422);

      const delivery = input.fulfillmentType === "DELIVERY"
        ? await resolveDelivery!({ tx, address: address!, merchantId: merchant.id })
        : { ok: true as const, serviceAreaId: null, feeMinor: BigInt(0) };
      if (!delivery.ok) return failed(delivery.code, 422);
      if (delivery.feeMinor < BigInt(0)) return failed("INVALID_DELIVERY_FEE", 422);

      if (input.fulfillmentType === "DELIVERY") {
        if (!delivery.serviceAreaId) return failed("DELIVERY_POLICY_INVALID", 422);
        const area = await tx.serviceArea.findFirst({
          where: { id: delivery.serviceAreaId, isActive: true, city: address!.city },
          select: { id: true },
        });
        if (!area) return failed("DELIVERY_AREA_INACTIVE_OR_MISMATCHED", 422);
      }

      const priced = calculateAuthoritativeOrderPrice({
        merchantId: merchant.id, currency, requestedLines: input.items,
        catalogProducts: products.map((product) => ({
          id: product.id, merchantId: product.merchantId,
          name: product.nameEn.trim() || product.nameAr,
          currency: product.currency, priceMinor: product.priceMinor,
          status: product.status, available: product.status === "ACTIVE",
        })),
        deliveryFeeMinor: delivery.feeMinor, discountMinor: BigInt(0),
      });
      if (!priced.valid) return failed(priced.code, 422);

      // Reserve only after policy checks; validation failures must not strand PROCESSING keys.
      const expiresAt = new Date(now.getTime() + IDEMPOTENCY_TTL_MS);
      if (prior) {
        await tx.idempotencyRecord.update({ where: { id: prior.id }, data: {
          requestHash, state: "PROCESSING", resourceType: "ORDER", resourceId: null,
          responseStatus: null, responseBody: Prisma.DbNull, expiresAt,
        } });
      } else {
        await tx.idempotencyRecord.create({ data: {
          actorId: actor.userId, key, requestHash,
          state: "PROCESSING", resourceType: "ORDER", expiresAt,
        } });
      }

      const orderId = randomUUID();
      const publicCode = `CG-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
      const body = {
        orderId, publicCode, status: "PENDING_MERCHANT" as const,
        currency: priced.currency, totalMinor: toMinorUnitString(priced.totalMinor),
      };
      const order = await tx.order.create({
        data: {
          id: orderId, publicCode, customerId: actor.userId, merchantId: merchant.id,
          addressId: address?.id ?? null,
          serviceAreaId: input.fulfillmentType === "DELIVERY" ? delivery.serviceAreaId : null,
          fulfillmentType: input.fulfillmentType as FulfillmentType,
          status: "PENDING_MERCHANT", currency: priced.currency,
          subtotalMinor: priced.subtotalMinor, deliveryFeeMinor: priced.deliveryFeeMinor,
          discountMinor: priced.discountMinor, totalMinor: priced.totalMinor,
          customerNote: input.customerNote?.trim() || null,
          guestName: input.guestContact?.name.trim() ?? null,
          guestPhone: input.guestContact?.phone.replace(/[\\s()-]/g, "") ?? null,
          items: { create: priced.items.map((item) => ({
            productId: item.productId, productName: item.productName,
            quantity: item.quantity, unitPriceMinor: item.unitPriceMinor, lineTotalMinor: item.lineTotalMinor,
          })) },
        },
        select: { id: true },
      });
      if (input.fulfillmentType === "DELIVERY") {
        await tx.deliveryTask.create({ data: { orderId: order.id, status: "OFFERED" } });
      }
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, fromStatus: null, toStatus: "PENDING_MERCHANT", changedById: actor.userId },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId, action: "ORDER_CREATED", entityType: "ORDER", entityId: order.id,
          metadata: { merchantId: merchant.id, fulfillmentType: input.fulfillmentType, itemCount: priced.items.length, currency: priced.currency },
        },
      });
      await tx.idempotencyRecord.update({
        where: { actorId_key: { actorId: actor.userId, key } },
        data: { state: "COMPLETED", resourceId: order.id, responseStatus: 201, responseBody: body },
      });
      return { ok: true as const, replayed: false, statusCode: 201 as const, body };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
        (error.code !== "P2002" && error.code !== "P2034")) {
      throw error;
    }

    // Only the actor+key unique constraint is an idempotency race. Do not hide
    // unrelated uniqueness violations (for example, an unexpected public-code collision).
    if (error.code === "P2002") {
      const target = error.meta?.target;
      const isIdempotencyConstraint = Array.isArray(target)
        ? target.includes("actorId") && target.includes("key")
        : typeof target === "string" && /actorId.*key|key.*actorId/i.test(target);
      if (!isIdempotencyConstraint) throw error;
    }

    const concurrent = await db.idempotencyRecord.findUnique({
      where: { actorId_key: { actorId: actor.userId, key } },
    });
    if (concurrent) {
      const decision = evaluateIdempotencyRecord({
        requestHash: concurrent.requestHash, state: concurrent.state, expiresAt: concurrent.expiresAt,
        responseStatus: concurrent.responseStatus, responseBody: concurrent.responseBody,
      }, requestHash, new Date());
      if (decision.kind === "REPLAY") {
        const replay = replayResult({ responseStatus: decision.statusCode, responseBody: decision.body as Prisma.JsonValue });
        if (replay) return replay;
        return failed("IDEMPOTENCY_RECORD_INVALID", 409);
      }
      if (decision.kind === "CONFLICT") return failed("IDEMPOTENCY_KEY_REUSED", 409);
      if (decision.kind === "IN_PROGRESS") return failed("REQUEST_IN_PROGRESS", 409);
      if (decision.kind === "INVALID_RECORD" || decision.kind === "INVALID_REQUEST_HASH") {
        return failed("IDEMPOTENCY_RECORD_INVALID", 409);
      }
      // An expired record may be retried, but a failed transaction has not
      // completed the request. Let the client retry with the same key.
      if (decision.kind === "EXECUTE" && error.code === "P2034") {
        return failed("TRANSACTION_RETRY_REQUIRED", 409);
      }
    }

    if (error.code === "P2034") return failed("TRANSACTION_RETRY_REQUIRED", 409);
    // P2002 on the idempotency constraint must have a committed competing row.
    throw error;
  }
}
