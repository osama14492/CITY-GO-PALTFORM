const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("password recovery service enforces hashed, short-lived, single-use tokens", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../auth/password-reset-service.ts"), "utf8");
  assert.match(source, /randomBytes\(32\)/);
  assert.match(source, /createHash\("sha256"\)/);
  assert.match(source, /RESET_LIFETIME_MS = 15 \* 60 \* 1000/);
  assert.match(source, /consumedAt: null, expiresAt: \{ gt: now \}/);
  assert.match(source, /TransactionIsolationLevel\.Serializable/);
  assert.match(source, /emailVerifiedAt/);
  assert.match(source, /phoneVerifiedAt/);
  assert.match(source, /status !== "ACTIVE"/);
  assert.match(source, /refreshToken\.updateMany/);
  assert.match(source, /CUSTOMER_PASSWORD_RESET/);
  assert.doesNotMatch(source, /console\.(log|info|debug)/);
});

test("password recovery migration is additive and protects token uniqueness", () => {
  const sql = fs.readFileSync(path.resolve(__dirname, "../prisma/migrations/20261215100000_password_reset_challenge/migration.sql"), "utf8");
  assert.match(sql, /CREATE TABLE "PasswordResetChallenge"/);
  assert.match(sql, /CREATE UNIQUE INDEX "PasswordResetChallenge_tokenHash_key"/);
  assert.match(sql, /ON DELETE CASCADE/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});
