import { createHash } from "node:crypto";


export type GuestOrderLookupBodyResult =
  | { ok: true; value: { publicCode: string; phone: string } }
  | { ok: false; reason: "TOO_LARGE" | "INVALID" };

export async function parseGuestOrderLookupBody(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes = 4096,
): Promise<GuestOrderLookupBodyResult> {
  if (!stream || !Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    return { ok: false, reason: "INVALID" };
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { ok: false, reason: "TOO_LARGE" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "INVALID" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, reason: "INVALID" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "INVALID" };
  }

  const input = parsed as Record<string, unknown>;
  if (
    Object.keys(input).some((key) => key !== "publicCode" && key !== "phone") ||
    typeof input.publicCode !== "string" ||
    typeof input.phone !== "string"
  ) {
    return { ok: false, reason: "INVALID" };
  }
  return { ok: true, value: { publicCode: input.publicCode, phone: input.phone } };
}

const codePattern = /^CG-[A-F0-9]{10}$/;
const phonePattern = /^(?:0|\+20)1[0125][0-9]{8}$/;

export function normalizeGuestOrderCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return codePattern.test(normalized) ? normalized : null;
}

export function normalizeGuestOrderPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/[\s()-]/g, "");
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
