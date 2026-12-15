import { createHash, randomBytes } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { hashPassword } from "./password-crypto";
import { normalizeEmail, normalizeEgyptianPhone, validatePasswordPolicy } from "./auth-input";

const RESET_LIFETIME_MS = 15 * 60 * 1000;

function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export type ResetChannel = "EMAIL" | "PHONE";

export type IssuedPasswordReset = {
  ok: true;
  channel: ResetChannel;
  destination: string;
  token: string;
  expiresAt: Date;
};

export type ResetIssueResult =
  | IssuedPasswordReset
  | { ok: false; code: "NOT_ELIGIBLE" | "TEMPORARY_UNAVAILABLE" };

/**
 * Internal-only service. The raw token may be passed only to a trusted delivery
 * adapter; never serialize it in an HTTP response or write it to logs.
 */
export async function issuePasswordReset(
  database: PrismaClient,
  input: { identifier?: unknown },
  now: Date = new Date(),
): Promise<ResetIssueResult> {
  const raw = typeof input.identifier === "string" ? input.identifier.trim() : "";
  const emailInput = raw.includes("@") ? normalizeEmail(raw) : null;
  const phoneInput = raw.includes("@") ? null : normalizeEgyptianPhone(raw);
  const email = emailInput?.valid ? emailInput.value : null;
  const phone = phoneInput?.valid ? phoneInput.value : null;
  if (!email && !phone) return { ok: false, code: "NOT_ELIGIBLE" };

  try {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + RESET_LIFETIME_MS);
    const target = await database.$transaction(async (tx) => {
      const user = await tx.user.findFirst({
        where: email ? { email } : { phone },
        select: {
          id: true, email: true, phone: true, status: true,
          emailVerifiedAt: true, phoneVerifiedAt: true,
        },
      });
      if (!user || user.status !== "ACTIVE") return null;

      const channel: ResetChannel = email ? "EMAIL" : "PHONE";
      const verified = channel === "EMAIL" ? user.emailVerifiedAt : user.phoneVerifiedAt;
      const destination = channel === "EMAIL" ? user.email : user.phone;
      if (!verified || !destination) return null;

      await tx.passwordResetChallenge.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.passwordResetChallenge.create({
        data: { userId: user.id, tokenHash: tokenHash(token), expiresAt },
      });
      return { channel, destination };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!target) return { ok: false, code: "NOT_ELIGIBLE" };
    return { ok: true, ...target, token, expiresAt };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export type ConsumeResetResult =
  | { ok: true }
  | { ok: false; code: "INVALID_OR_EXPIRED" | "INVALID_PASSWORD" | "TEMPORARY_UNAVAILABLE" };

export async function consumePasswordReset(
  database: PrismaClient,
  input: { token?: unknown; newPassword?: unknown },
  now: Date = new Date(),
): Promise<ConsumeResetResult> {
  if (typeof input.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(input.token)) {
    return { ok: false, code: "INVALID_OR_EXPIRED" };
  }
  const password = validatePasswordPolicy(input.newPassword);
  if (!password.valid) return { ok: false, code: "INVALID_PASSWORD" };

  let newHash: string;
  try {
    newHash = await hashPassword(password.value);
  } catch {
    return { ok: false, code: "INVALID_PASSWORD" };
  }

  try {
    return await database.$transaction(async (tx) => {
      const challenge = await tx.passwordResetChallenge.findUnique({
        where: { tokenHash: tokenHash(input.token as string) },
        include: { user: { select: { id: true, status: true } } },
      });
      if (!challenge || challenge.consumedAt || challenge.expiresAt <= now ||
          challenge.user.status !== "ACTIVE") {
        return { ok: false as const, code: "INVALID_OR_EXPIRED" as const };
      }

      const claimed = await tx.passwordResetChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) return { ok: false as const, code: "INVALID_OR_EXPIRED" as const };

      await tx.user.update({
        where: { id: challenge.user.id },
        data: { passwordHash: newHash },
      });
      await tx.refreshToken.updateMany({
        where: { userId: challenge.user.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.passwordResetChallenge.updateMany({
        where: { userId: challenge.user.id, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.auditLog.create({
        data: {
          action: "CUSTOMER_PASSWORD_RESET",
          entityType: "User",
          entityId: challenge.user.id,
          metadata: { sessionsRevoked: true },
        },
      });
      return { ok: true as const };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

/** Delivery adapter boundary. Raw tokens must never be returned by public routes or logged. */
export interface PasswordResetDelivery {
  send(input: { channel: ResetChannel; destination: string; token: string; expiresAt: Date }): Promise<void>;
}
