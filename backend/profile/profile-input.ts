import { normalizeEgyptianPhone, validateDisplayName } from "../auth/auth-input";

export type ProfilePatch =
  | { valid: true; value: { displayName: string } }
  | { valid: false; reason: "INVALID_BODY" | "INVALID_FIELDS" | "INVALID_DISPLAY_NAME" };

export function parseProfilePatch(input: unknown): ProfilePatch {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { valid: false, reason: "INVALID_BODY" };
  const record = input as Record<string, unknown>;
  if (Object.keys(record).length !== 1 || !Object.prototype.hasOwnProperty.call(record, "displayName")) {
    return { valid: false, reason: "INVALID_FIELDS" };
  }
  const displayName = validateDisplayName(record.displayName);
  if (!displayName.valid) return { valid: false, reason: "INVALID_DISPLAY_NAME" };
  return { valid: true, value: { displayName: displayName.value } };
}

export interface AddressInput {
  label?: string | null;
  recipient?: string;
  phone?: string;
  addressLine?: string;
  area?: string;
  city?: string;
  instructions?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export type AddressInputResult =
  | { valid: true; value: AddressInput }
  | { valid: false; reason: "INVALID_BODY" | "INVALID_FIELDS" | "MISSING_REQUIRED" | "INVALID_VALUE" | "INVALID_COORDINATES" };

const ADDRESS_FIELDS = new Set([
  "label", "recipient", "phone", "addressLine", "area", "city", "instructions", "latitude", "longitude",
]);

function cleanText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim().replace(/\\s+/g, " ");
  if (result.length < min || result.length > max || /[\\u0000-\\u001f<>]/.test(result)) return null;
  return result;
}

export function parseAddressInput(input: unknown, partial = false): AddressInputResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { valid: false, reason: "INVALID_BODY" };
  const record = input as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0 || keys.some((key) => !ADDRESS_FIELDS.has(key))) return { valid: false, reason: "INVALID_FIELDS" };

  const value: AddressInput = {};
  const required = ["recipient", "phone", "addressLine", "area"] as const;
  for (const field of required) {
    if (!partial && !(field in record)) return { valid: false, reason: "MISSING_REQUIRED" };
    if (field in record) {
      if (field === "phone") {
        const phone = normalizeEgyptianPhone(record.phone);
        if (!phone.valid) return { valid: false, reason: "INVALID_VALUE" };
        value.phone = phone.value;
      } else {
        const limits = field === "addressLine" ? [5, 240] as const : [2, 80] as const;
        const normalized = cleanText(record[field], limits[0], limits[1]);
        if (!normalized) return { valid: false, reason: "INVALID_VALUE" };
        if (field === "recipient") value.recipient = normalized;
        if (field === "addressLine") value.addressLine = normalized;
        if (field === "area") value.area = normalized;
      }
    }
  }

  if ("label" in record) {
    if (record.label === null || record.label === "") value.label = null;
    else {
      const label = cleanText(record.label, 1, 40);
      if (!label) return { valid: false, reason: "INVALID_VALUE" };
      value.label = label;
    }
  }
  if ("city" in record) {
    const city = cleanText(record.city, 2, 80);
    if (!city) return { valid: false, reason: "INVALID_VALUE" };
    value.city = city;
  }
  if ("instructions" in record) {
    if (record.instructions === null || record.instructions === "") value.instructions = null;
    else {
      const instructions = cleanText(record.instructions, 1, 300);
      if (!instructions) return { valid: false, reason: "INVALID_VALUE" };
      value.instructions = instructions;
    }
  }

  const hasLatitude = Object.prototype.hasOwnProperty.call(record, "latitude");
  const hasLongitude = Object.prototype.hasOwnProperty.call(record, "longitude");
  if (hasLatitude !== hasLongitude) return { valid: false, reason: "INVALID_COORDINATES" };
  if (hasLatitude) {
    const latitude = record.latitude === null ? null : Number(record.latitude);
    const longitude = record.longitude === null ? null : Number(record.longitude);
    if ((latitude === null) !== (longitude === null)) return { valid: false, reason: "INVALID_COORDINATES" };
    if (latitude !== null && longitude !== null &&
        (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
         latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180)) {
      return { valid: false, reason: "INVALID_COORDINATES" };
    }
    value.latitude = latitude;
    value.longitude = longitude;
  }

  if (partial && Object.keys(value).length === 0) return { valid: false, reason: "INVALID_FIELDS" };
  return { valid: true, value };
}
