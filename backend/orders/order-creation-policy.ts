import { createHash } from "node:crypto";
import type { CreateOrderInput } from "./order-rules";

export function canonicalizeOrderRequest(input: CreateOrderInput): string {
  const normalized = {
    merchantId: input.merchantId.toLowerCase(),
    fulfillmentType: input.fulfillmentType,
    addressId: input.fulfillmentType === "DELIVERY" ? input.addressId?.toLowerCase() ?? null : null,
    customerNote: input.customerNote?.trim() || null,
    guestContact: input.guestContact ? { name: input.guestContact.name.trim(), phone: input.guestContact.phone.replace(/[\\s()-]/g, "") } : null,
    items: input.items.map((item) => ({ productId: item.productId.toLowerCase(), quantity: item.quantity })),
  };
  return JSON.stringify(normalized);
}

export function hashOrderRequest(input: CreateOrderInput): string {
  return createHash("sha256").update(canonicalizeOrderRequest(input), "utf8").digest("hex");
}

export function toMinorUnitString(value: bigint): string {
  if (value < BigInt(0)) throw new RangeError("Money cannot be negative.");
  return value.toString(10);
}
