CREATE TYPE "VerificationChannel" AS ENUM ('EMAIL', 'PHONE');

ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

CREATE TABLE "VerificationChallenge" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "channel" "VerificationChannel" NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VerificationChallenge_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VerificationChallenge_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "VerificationChallenge_tokenHash_key"
  ON "VerificationChallenge"("tokenHash");
CREATE INDEX "VerificationChallenge_userId_channel_consumedAt_idx"
  ON "VerificationChallenge"("userId", "channel", "consumedAt");
CREATE INDEX "VerificationChallenge_expiresAt_idx"
  ON "VerificationChallenge"("expiresAt");
