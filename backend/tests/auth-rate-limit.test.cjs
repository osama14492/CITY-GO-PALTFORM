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

const rateLimit = loadTs("../auth/auth-rate-limit.ts", {
  "@prisma/client": { Prisma: { sql: (strings, ...values) => ({ strings, values }) } },
});
const now = new Date("2026-12-15T12:00:00.000Z");

test("rate-limit policy allows attempts until a future block is set", () => {
  assert.deepEqual(rateLimit.evaluateAuthRateLimit({ attempts: 1, blockedUntil: null }, now), {
    allowed: true, retryAfterSeconds: 0,
  });
  assert.deepEqual(rateLimit.evaluateAuthRateLimit({
    attempts: 6, blockedUntil: new Date(now.getTime() + 30_000),
  }, now), { allowed: false, retryAfterSeconds: 30 });
});

test("expired blocks no longer deny access", () => {
  assert.deepEqual(rateLimit.evaluateAuthRateLimit({
    attempts: 100, blockedUntil: new Date(now.getTime() - 1),
  }, now), { allowed: true, retryAfterSeconds: 0 });
});

test("invalid state fails closed", () => {
  assert.deepEqual(rateLimit.evaluateAuthRateLimit({ attempts: -1, blockedUntil: null }, now), {
    allowed: false, retryAfterSeconds: 60,
  });
});

test("database failure and invalid configuration fail closed", async () => {
  const options = { maxAttempts: 5, windowSeconds: 900, blockSeconds: 900 };
  const unavailable = await rateLimit.consumeAuthRateLimit({
    $queryRaw: async () => { throw new Error("missing migration"); },
  }, "login:ip:identifier", options, now);
  assert.equal(unavailable.allowed, false);
  assert.equal(unavailable.available, false);

  const invalid = await rateLimit.consumeAuthRateLimit({
    $queryRaw: async () => [],
  }, "", options, now);
  assert.equal(invalid.allowed, false);
  assert.equal(invalid.available, false);
});

test("database-backed rate limit returns the evaluated database decision", async () => {
  const database = {
    $queryRaw: async () => [{ attempts: 6, blockedUntil: new Date(now.getTime() + 60_000) }],
  };
  const result = await rateLimit.consumeAuthRateLimit(database, "registration:ip:127.0.0.1", {
    maxAttempts: 5, windowSeconds: 900, blockSeconds: 900,
  }, now);
  assert.equal(result.allowed, false);
  assert.equal(result.retryAfterSeconds, 60);
  assert.equal(result.available, true);
});
