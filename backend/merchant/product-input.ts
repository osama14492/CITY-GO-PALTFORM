export type MerchantProductInput = {
  nameAr?: string;
  nameEn?: string;
  description?: string | null;
  priceMinor?: string;
  currency?: string;
  categoryId?: string | null;
  status?: "DRAFT" | "ACTIVE" | "HIDDEN" | "OUT_OF_STOCK";
};

export type ProductInputResult =
  | { valid: true; value: MerchantProductInput }
  | { valid: false; reason: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = new Set(["DRAFT", "ACTIVE", "HIDDEN", "OUT_OF_STOCK"]);
const KEYS = new Set(["nameAr", "nameEn", "description", "priceMinor", "currency", "categoryId", "status"]);

export function parseMerchantProductInput(input: unknown, partial = false): ProductInputResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { valid: false, reason: "INVALID_BODY" };
  const raw = input as Record<string, unknown>;
  const keys = Object.keys(raw);
  if (keys.length === 0 || keys.some((key) => !KEYS.has(key))) return { valid: false, reason: "UNKNOWN_OR_EMPTY_FIELDS" };
  const value: MerchantProductInput = {};

  for (const key of ["nameAr", "nameEn"] as const) {
    if (!(key in raw)) continue;
    const item = raw[key];
    if (typeof item !== "string" || item.trim().length < 1 || item.trim().length > 120 || /[<>]/.test(item)) {
      return { valid: false, reason: "INVALID_" + key.toUpperCase() };
    }
    value[key] = item.trim();
  }
  if (!partial && (!value.nameAr || !value.nameEn)) return { valid: false, reason: "PRODUCT_NAMES_REQUIRED" };

  if ("description" in raw) {
    if (raw.description !== null && (typeof raw.description !== "string" || raw.description.length > 2000 || /<script/i.test(raw.description))) {
      return { valid: false, reason: "INVALID_DESCRIPTION" };
    }
    value.description = typeof raw.description === "string" ? raw.description.trim() || null : null;
  }
  if ("priceMinor" in raw) {
    if (typeof raw.priceMinor !== "string" || !/^[1-9]\d{0,14}$/.test(raw.priceMinor)) {
      return { valid: false, reason: "INVALID_PRICE" };
    }
    value.priceMinor = raw.priceMinor;
  } else if (!partial) return { valid: false, reason: "PRICE_REQUIRED" };

  if ("currency" in raw) {
    if (typeof raw.currency !== "string" || !/^[A-Z]{3}$/.test(raw.currency)) return { valid: false, reason: "INVALID_CURRENCY" };
    value.currency = raw.currency;
  } else if (!partial) return { valid: false, reason: "CURRENCY_REQUIRED" };

  if ("categoryId" in raw) {
    if (raw.categoryId !== null && (typeof raw.categoryId !== "string" || !UUID.test(raw.categoryId))) {
      return { valid: false, reason: "INVALID_CATEGORY" };
    }
    value.categoryId = raw.categoryId as string | null;
  }
  if ("status" in raw) {
    if (typeof raw.status !== "string" || !STATUSES.has(raw.status)) return { valid: false, reason: "INVALID_STATUS" };
    value.status = raw.status as MerchantProductInput["status"];
  }
  if (partial && Object.keys(value).length === 0) return { valid: false, reason: "EMPTY_PATCH" };
  return { valid: true, value };
}
