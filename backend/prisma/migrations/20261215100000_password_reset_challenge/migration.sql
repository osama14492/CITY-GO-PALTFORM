CREATE TABLE "PasswordResetChallenge" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PasswordResetChallenge_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PasswordResetChallenge_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PasswordResetChallenge_tokenHash_key"
  ON "PasswordResetChallenge"("tokenHash");
CREATE INDEX "PasswordResetChallenge_userId_consumedAt_idx"
  ON "PasswordResetChallenge"("userId", "consumedAt");
CREATE INDEX "PasswordResetChallenge_expiresAt_idx"
  ON "PasswordResetChallenge"("expiresAt");
