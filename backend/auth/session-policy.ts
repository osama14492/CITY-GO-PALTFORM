/**
 * Pure refresh-session policy decisions. The caller must enforce these rules
 * inside a serializable/appropriately locked database transaction.
 */

export interface RefreshSessionState {
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
}

export type RefreshSessionDecision =
  | { allowed: true }
  | { allowed: false; reason: "REPLAY_DETECTED" | "REVOKED" | "EXPIRED" | "INVALID_STATE" };

export function evaluateRefreshSession(
  session: RefreshSessionState,
  now: Date = new Date(),
): RefreshSessionDecision {
  if (!Number.isFinite(session.expiresAt.getTime()) || !Number.isFinite(now.getTime())) {
    return { allowed: false, reason: "INVALID_STATE" };
  }
  // Reuse of a consumed token is a replay signal, even if it has since expired.
  if (session.consumedAt !== null) return { allowed: false, reason: "REPLAY_DETECTED" };
  if (session.revokedAt !== null) return { allowed: false, reason: "REVOKED" };
  if (session.expiresAt.getTime() <= now.getTime()) return { allowed: false, reason: "EXPIRED" };
  return { allowed: true };
}

export function shouldRevokeRefreshFamily(decision: RefreshSessionDecision): boolean {
  return !decision.allowed && decision.reason === "REPLAY_DETECTED";
}

export function isValidRefreshTokenSecret(value: unknown): value is string {
  // 32 random bytes encoded as base64url produce 43 characters.
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
