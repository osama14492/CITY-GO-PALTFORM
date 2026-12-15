CREATE TABLE "AuthRateLimitBucket" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "keyHash" VARCHAR(64) NOT NULL,
    "windowStartedAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "blockedUntil" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthRateLimitBucket_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthRateLimitBucket_keyHash_key"
    ON "AuthRateLimitBucket"("keyHash");

CREATE INDEX "AuthRateLimitBucket_expiresAt_idx"
    ON "AuthRateLimitBucket"("expiresAt");

CREATE INDEX "AuthRateLimitBucket_blockedUntil_idx"
    ON "AuthRateLimitBucket"("blockedUntil");
