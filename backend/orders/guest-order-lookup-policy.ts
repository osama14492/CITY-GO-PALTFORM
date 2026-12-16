import { createHash } from "node:crypto";

const codePattern = /^CG-[A-F0-9]{10}$/;
const phonePattern = /^(?:0|\\+20)1[0125][0-9]{8}$/;

export function normalizeGuestOrderCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return codePattern.test(normalized) ? normalized : null;
}

export function normalizeGuestOrderPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/[\\s()-]/g, "");
  return phonePattern.test(normalized) ? normalized : null;
}

export function guestOrderLookupRateLimitScopes(ip: string, publicCode: string, phone: string): string[] {
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  return [
    "guest-order-lookup:ip:" + ip,
    "guest-order-lookup:code:" + hash(publicCode),
    "guest-order-lookup:phone:" + hash(phone),
  ];
}

type GuestOrderTrackingRecord = {
  publicCode: string;
  status: string;
  fulfillmentType: string;
  currency: string;
  totalMinor: bigint;
  createdAt: Date;
  updatedAt: Date;
  merchant: { displayName: string };
  items: Array<{ productName: string; quantity: number }>;
  history: Array<{ fromStatus: string | null; toStatus: string; createdAt: Date }>;
};

export function toGuestOrderTrackingDto(order: GuestOrderTrackingRecord) {
  return {
    publicCode: order.publicCode,
    status: order.status,
    fulfillmentType: order.fulfillmentType,
    currency: order.currency,
    totalMinor: order.totalMinor.toString(),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    merchant: { displayName: order.merchant.displayName },
    items: order.items.map((item) => ({ productName: item.productName, quantity: item.quantity })),
    history: order.history.map((entry) => ({
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      createdAt: entry.createdAt.toISOString(),
    })),
  };
}
