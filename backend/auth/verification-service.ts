import { createHash, randomBytes } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

const CHALLENGE_LIFETIME_MS = 15 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export type VerificationChannel = "EMAIL" | "PHONE";

export type IssuedVerification = {
  ok: true;
  channel: VerificationChannel;
  destination: string;
  token: string;
  expiresAt: Date;
};

export type VerificationResult =
  | { ok: true; activated: boolean }
  | { ok: false; code: "INVALID_OR_EXPIRED" | "TEMPORARY_UNAVAILABLE" };

export async function issueVerificationChallenge(
  database: PrismaClient,
  input: { userId: string; channel: VerificationChannel },
  now: Date = new Date(),
): Promise<IssuedVerification | { ok: false; code: "NOT_ELIGIBLE" | "TEMPORARY_UNAVAILABLE" }> {
  try {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(now.getTime() + CHALLENGE_LIFETIME_MS);

    const destination = await database.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { id: true, email: true, phone: true, status: true },
      });
      if (!user || (user.status !== "PENDING" && user.status !== "ACTIVE")) return null;
      const target = input.channel === "EMAIL" ? user.email : user.phone;
      if (!target) return null;

      await tx.verificationChallenge.updateMany({
        where: { userId: user.id, channel: input.channel, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.verificationChallenge.create({
        data: { userId: user.id, channel: input.channel, tokenHash, expiresAt },
      });
      return target;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!destination) return { ok: false, code: "NOT_ELIGIBLE" };
    return { ok: true, channel: input.channel, destination, token, expiresAt };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export async function consumeVerificationChallenge(
  database: PrismaClient,
  rawToken: unknown,
  now: Date = new Date(),
): Promise<VerificationResult> {
  if (typeof rawToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(rawToken)) {
    return { ok: false, code: "INVALID_OR_EXPIRED" };
  }

  try {
    const tokenHash = hashToken(rawToken);
    return await database.$transaction(async (tx) => {
      const challenge = await tx.verificationChallenge.findUnique({
        where: { tokenHash },
        include: { user: { select: { id: true, status: true } } },
      });
      if (!challenge || challenge.consumedAt || challenge.expiresAt <= now ||
          (challenge.user.status !== "PENDING" && challenge.user.status !== "ACTIVE")) {
        return { ok: false as const, code: "INVALID_OR_EXPIRED" as const };
      }

      const claimed = await tx.verificationChallenge.updateMany({
        where: { id: challenge.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) return { ok: false as const, code: "INVALID_OR_EXPIRED" as const };

      if (challenge.channel === "EMAIL") {
        await tx.user.update({
          where: { id: challenge.user.id },
          data: challenge.user.status === "PENDING"
            ? { emailVerifiedAt: now, status: "ACTIVE" }
            : { emailVerifiedAt: now },
        });
      } else {
        await tx.user.update({
          where: { id: challenge.user.id },
          data: challenge.user.status === "PENDING"
            ? { phoneVerifiedAt: now, status: "ACTIVE" }
            : { phoneVerifiedAt: now },
        });
      }
      await tx.auditLog.create({
        data: {
          action: challenge.channel === "EMAIL" ? "CUSTOMER_EMAIL_VERIFIED" : "CUSTOMER_PHONE_VERIFIED",
          entityType: "User",
          entityId: challenge.user.id,
          metadata: { channel: challenge.channel },
        },
      });
      return { ok: true as const, activated: challenge.user.status === "PENDING" };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

/** Delivery providers must implement this boundary; raw tokens must never be logged or returned by HTTP routes. */
export interface VerificationDelivery {
  send(input: { channel: VerificationChannel; destination: string; token: string; expiresAt: Date }): Promise<void>;
}
