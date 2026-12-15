const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(overrides, request)) return overrides[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  try { loaded._compile(compiled.outputText, filename); }
  finally { Module._load = originalLoad; }
  return loaded.exports;
}

const verification = loadTs("../auth/verification-service.ts", {
  "@prisma/client": { Prisma: { TransactionIsolationLevel: { Serializable: "Serializable" } } },
});

test("verification rejects malformed and non-URL-safe tokens before database access", async () => {
  let touched = false;
  const database = { $transaction: async () => { touched = true; } };
  assert.deepEqual(await verification.consumeVerificationChallenge(database, "bad"), {
    ok: false, code: "INVALID_OR_EXPIRED",
  });
  assert.equal(touched, false);
});

test("verification service keeps challenges short-lived and one-time", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../auth/verification-service.ts"), "utf8");
  assert.match(source, /randomBytes\(32\)/);
  assert.match(source, /createHash\("sha256"\)/);
  assert.match(source, /CHALLENGE_LIFETIME_MS = 15 \* 60 \* 1000/);
  assert.match(source, /consumedAt: null, expiresAt: \{ gt: now \}/);
  assert.match(source, /TransactionIsolationLevel\.Serializable/);
  assert.doesNotMatch(source, /console\.(log|info|debug)/);
});

test("verification migration adds only additive contact-verification objects", () => {
  const sql = fs.readFileSync(path.resolve(__dirname, "../prisma/migrations/20261215090000_account_verification/migration.sql"), "utf8");
  assert.match(sql, /CREATE TABLE "VerificationChallenge"/);
  assert.match(sql, /ADD COLUMN "emailVerifiedAt"/);
  assert.match(sql, /ADD COLUMN "phoneVerifiedAt"/);
  assert.match(sql, /ON DELETE CASCADE/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});
