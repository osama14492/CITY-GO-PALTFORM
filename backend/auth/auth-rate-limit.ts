import { createHash, randomUUID } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

export type AuthRateLimitState = {
  attempts: number;
  blockedUntil: Date | null;
};

export type AuthRateLimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export function evaluateAuthRateLimit(
  state: AuthRateLimitState,
  now: Date = new Date(),
): AuthRateLimitDecision {
  if (!Number.isSafeInteger(state.attempts) || state.attempts < 0) {
    return { allowed: false, retryAfterSeconds: 60 };
  }
  if (state.blockedUntil && state.blockedUntil.getTime() > now.getTime()) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((state.blockedUntil.getTime() - now.getTime()) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Atomically consumes one attempt in PostgreSQL. The unique key and ON
 * CONFLICT update make this safe across multiple app replicas; process-local
 * memory is deliberately not used. If the table is missing or unavailable,
 * the caller must fail closed and not execute the protected operation.
 */
export async function consumeAuthRateLimit(
  database: PrismaClient,
  scope: string,
  options: {
    maxAttempts: number;
    windowSeconds: number;
    blockSeconds: number;
  },
  now: Date = new Date(),
): Promise<AuthRateLimitDecision & { available: boolean }> {
  if (
    typeof scope !== "string" || scope.length < 1 || scope.length > 1024 ||
    !Number.isInteger(options.maxAttempts) || options.maxAttempts < 1 || options.maxAttempts > 1000 ||
    !Number.isInteger(options.windowSeconds) || options.windowSeconds < 1 || options.windowSeconds > 86400 ||
    !Number.isInteger(options.blockSeconds) || options.blockSeconds < 1 || options.blockSeconds > 86400
  ) {
    return { allowed: false, retryAfterSeconds: 60, available: false };
  }

  const keyHash = createHash("sha256").update(scope, "utf8").digest("hex");
  try {
    const rows = await database.$queryRaw<Array<{ attempts: number; blockedUntil: Date | null }>>(
      Prisma.sql`
        INSERT INTO "AuthRateLimitBucket"
          ("id", "keyHash", "windowStartedAt", "attempts", "blockedUntil", "expiresAt", "createdAt", "updatedAt")
        VALUES
          (${randomUUID()}::uuid, ${keyHash}, ${now}, 1, NULL,
           ${now} + (${options.windowSeconds + options.blockSeconds} * INTERVAL '1 second'),
           ${now}, ${now})
        ON CONFLICT ("keyHash") DO UPDATE SET
          "attempts" = CASE
            WHEN "AuthRateLimitBucket"."windowStartedAt" <= ${now} - (${options.windowSeconds} * INTERVAL '1 second')
            THEN 1
            ELSE "AuthRateLimitBucket"."attempts" + 1
          END,
          "windowStartedAt" = CASE
            WHEN "AuthRateLimitBucket"."windowStartedAt" <= ${now} - (${options.windowSeconds} * INTERVAL '1 second')
            THEN ${now}
            ELSE "AuthRateLimitBucket"."windowStartedAt"
          END,
          "blockedUntil" = CASE
            WHEN "AuthRateLimitBucket"."blockedUntil" IS NOT NULL
              AND "AuthRateLimitBucket"."blockedUntil" > ${now}
            THEN "AuthRateLimitBucket"."blockedUntil"
            WHEN (
              CASE
                WHEN "AuthRateLimitBucket"."windowStartedAt" <= ${now} - (${options.windowSeconds} * INTERVAL '1 second')
                THEN 1
                ELSE "AuthRateLimitBucket"."attempts" + 1
              END
            ) > ${options.maxAttempts}
            THEN ${now} + (${options.blockSeconds} * INTERVAL '1 second')
            ELSE NULL
          END,
          "expiresAt" = ${now} + (${options.windowSeconds + options.blockSeconds} * INTERVAL '1 second'),
          "updatedAt" = ${now}
        RETURNING "attempts", "blockedUntil"
      `,
    );
    const row = rows[0];
    if (!row) return { allowed: false, retryAfterSeconds: 60, available: false };
    return { ...evaluateAuthRateLimit(row, now), available: true };
  } catch {
    return { allowed: false, retryAfterSeconds: 60, available: false };
  }
}
