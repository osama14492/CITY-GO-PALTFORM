import { Prisma, PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { createAccessToken } from "./access-token";
import { createRefreshTokenSecret, hashRefreshTokenSecret } from "./refresh-token-crypto";
import { evaluateRefreshSession } from "./session-policy";

const REFRESH_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export type IssuedSession = {
  ok: true;
  userId: string;
  accessToken: string;
  refreshToken: string;
  accessMaxAgeSeconds: 600;
  refreshMaxAgeSeconds: 30 * 24 * 60 * 60;
};

export type SessionFailure = {
  ok: false;
  code: "INVALID_SESSION" | "REPLAY_DETECTED" | "TEMPORARY_UNAVAILABLE";
};

export async function startSession(
  database: PrismaClient,
  userId: string,
  accessSecret: string,
  now: Date = new Date(),
): Promise<IssuedSession | SessionFailure> {
  try {
    const secret = createRefreshTokenSecret();
    const familyId = randomUUID();
    const user = await database.$transaction(async (tx) => {
      const activeUser = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, status: true },
      });
      if (!activeUser || activeUser.status !== "ACTIVE") return null;
      await tx.refreshToken.create({
        data: {
          userId: activeUser.id,
          tokenHash: secret.tokenHash,
          familyId,
          expiresAt: new Date(now.getTime() + REFRESH_LIFETIME_MS),
        },
      });
      return activeUser;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!user) return { ok: false, code: "INVALID_SESSION" };
    return {
      ok: true,
      userId: user.id,
      accessToken: createAccessToken(user.id, accessSecret, { now }),
      refreshToken: secret.rawToken,
      accessMaxAgeSeconds: 600,
      refreshMaxAgeSeconds: 30 * 24 * 60 * 60,
    };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export async function rotateRefreshSession(
  database: PrismaClient,
  rawRefreshToken: unknown,
  accessSecret: string,
  now: Date = new Date(),
): Promise<IssuedSession | SessionFailure> {
  let tokenHash: string;
  try {
    if (typeof rawRefreshToken !== "string") return { ok: false, code: "INVALID_SESSION" };
    tokenHash = hashRefreshTokenSecret(rawRefreshToken);
  } catch {
    return { ok: false, code: "INVALID_SESSION" };
  }

  try {
    const result = await database.$transaction(async (tx) => {
      const current = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: { select: { id: true, status: true } } },
      });
      if (!current) return { ok: false as const, code: "INVALID_SESSION" as const };

      const decision = evaluateRefreshSession({
        expiresAt: current.expiresAt,
        consumedAt: current.consumedAt,
        revokedAt: current.revokedAt,
      }, now);

      if (!decision.allowed && decision.reason === "REPLAY_DETECTED") {
        await tx.refreshToken.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { ok: false as const, code: "REPLAY_DETECTED" as const };
      }
      if (!decision.allowed || current.user.status !== "ACTIVE") {
        await tx.refreshToken.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { ok: false as const, code: "INVALID_SESSION" as const };
      }

      const claimed = await tx.refreshToken.updateMany({
        where: {
          id: current.id,
          consumedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { ok: false as const, code: "REPLAY_DETECTED" as const };
      }

      const replacement = createRefreshTokenSecret();
      await tx.refreshToken.create({
        data: {
          userId: current.user.id,
          tokenHash: replacement.tokenHash,
          familyId: current.familyId,
          expiresAt: new Date(now.getTime() + REFRESH_LIFETIME_MS),
        },
      });
      return {
        ok: true as const,
        userId: current.user.id,
        refreshToken: replacement.rawToken,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!result.ok) return result;
    return {
      ok: true,
      userId: result.userId,
      accessToken: createAccessToken(result.userId, accessSecret, { now }),
      refreshToken: result.refreshToken,
      accessMaxAgeSeconds: 600,
      refreshMaxAgeSeconds: 30 * 24 * 60 * 60,
    };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2034" || error.code === "P2002")) {
      return { ok: false, code: "INVALID_SESSION" };
    }
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export async function revokeRefreshFamily(
  database: PrismaClient,
  rawRefreshToken: unknown,
  now: Date = new Date(),
): Promise<{ ok: true } | SessionFailure> {
  try {
    if (typeof rawRefreshToken !== "string") return { ok: true };
    const tokenHash = hashRefreshTokenSecret(rawRefreshToken);
    const current = await database.refreshToken.findUnique({
      where: { tokenHash },
      select: { familyId: true },
    });
    if (!current) return { ok: true };
    await database.refreshToken.updateMany({
      where: { familyId: current.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    return { ok: true };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}
