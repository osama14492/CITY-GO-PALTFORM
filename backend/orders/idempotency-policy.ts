/**
 * CITY GO — deterministic idempotency replay policy.
 *
 * Pure decision logic only. Claiming a key, writing the business resource,
 * and completing the record must happen atomically in the caller transaction.
 */
export type IdempotencyRecordSnapshot = {
  requestHash: string;
  state: "PROCESSING" | "COMPLETED";
  expiresAt: Date;
  responseStatus: number | null;
  responseBody: unknown | null;
};

export type IdempotencyDecision =
  | { kind: "EXECUTE" }
  | { kind: "CONFLICT" }
  | { kind: "IN_PROGRESS" }
  | { kind: "REPLAY"; statusCode: number; body: unknown }
  | { kind: "INVALID_REQUEST_HASH" | "INVALID_RECORD" };

const SHA256_HEX = /^[a-f0-9]{64}$/i;

export function isValidRequestHash(value: unknown): value is string {
  return typeof value === "string" && SHA256_HEX.test(value);
}

export function evaluateIdempotencyRecord(
  record: IdempotencyRecordSnapshot | null,
  requestHash: string,
  now: Date,
): IdempotencyDecision {
  if (!isValidRequestHash(requestHash)) return { kind: "INVALID_REQUEST_HASH" };
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return { kind: "INVALID_RECORD" };
  if (record === null) return { kind: "EXECUTE" };
  if (!isValidRequestHash(record.requestHash) || !(record.expiresAt instanceof Date) ||
      !Number.isFinite(record.expiresAt.getTime())) return { kind: "INVALID_RECORD" };
  if (record.expiresAt.getTime() <= now.getTime()) return { kind: "EXECUTE" };
  if (record.requestHash.toLowerCase() !== requestHash.toLowerCase()) return { kind: "CONFLICT" };
  if (record.state === "PROCESSING") return { kind: "IN_PROGRESS" };
  if (record.state === "COMPLETED") {
    if (!Number.isInteger(record.responseStatus) || (record.responseStatus as number) < 100 ||
        (record.responseStatus as number) > 599 || record.responseBody === null ||
        record.responseBody === undefined) return { kind: "INVALID_RECORD" };
    return { kind: "REPLAY", statusCode: record.responseStatus as number, body: record.responseBody };
  }
  return { kind: "INVALID_RECORD" };
}
