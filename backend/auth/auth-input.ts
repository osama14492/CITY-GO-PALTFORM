/**
 * Input normalization and policy checks for the authentication boundary.
 * These helpers do not perform verification, persistence, or authentication.
 */

export type InputCheck =
  | { valid: true; value: string }
  | { valid: false; reason: "REQUIRED" | "INVALID_FORMAT" | "TOO_LONG" | "TOO_SHORT" | "WEAK_VALUE" };

export function normalizeEmail(value: unknown): InputCheck {
  if (typeof value !== "string") return { valid: false, reason: "REQUIRED" };
  const normalized = value.trim().toLowerCase();
  if (!normalized) return { valid: false, reason: "REQUIRED" };
  if (normalized.length > 254) return { valid: false, reason: "TOO_LONG" };
  // Deliberately pragmatic syntax check; confirmation email remains mandatory.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    return { valid: false, reason: "INVALID_FORMAT" };
  }
  return { valid: true, value: normalized };
}

export function normalizeEgyptianPhone(value: unknown): InputCheck {
  if (typeof value !== "string") return { valid: false, reason: "REQUIRED" };
  const compact = value.trim().replace(/[\s().-]/g, "");
  if (!compact) return { valid: false, reason: "REQUIRED" };

  let digits = compact;
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("0020")) digits = digits.slice(2);
  if (digits.startsWith("20")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);

  if (!/^1[0125]\d{8}$/.test(digits)) {
    return { valid: false, reason: "INVALID_FORMAT" };
  }
  return { valid: true, value: `+20${digits}` };
}

export function validatePasswordPolicy(value: unknown): InputCheck {
  if (typeof value !== "string" || value.length === 0) {
    return { valid: false, reason: "REQUIRED" };
  }
  if (value.length < 12) return { valid: false, reason: "TOO_SHORT" };
  if (value.length > 128) return { valid: false, reason: "TOO_LONG" };
  if (/^(.)\1+$/.test(value) || /^(password|qwerty|123456|letmein)/i.test(value)) {
    return { valid: false, reason: "WEAK_VALUE" };
  }
  return { valid: true, value };
}

export function validateDisplayName(value: unknown): InputCheck {
  if (typeof value !== "string") return { valid: false, reason: "REQUIRED" };
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized) return { valid: false, reason: "REQUIRED" };
  if (normalized.length < 2) return { valid: false, reason: "TOO_SHORT" };
  if (normalized.length > 80) return { valid: false, reason: "TOO_LONG" };
  if (/[<>\u0000-\u001f]/.test(normalized)) return { valid: false, reason: "INVALID_FORMAT" };
  return { valid: true, value: normalized };
}
