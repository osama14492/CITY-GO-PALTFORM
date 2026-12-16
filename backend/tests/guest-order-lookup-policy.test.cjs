const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");

const filename = path.resolve(__dirname, "../orders/guest-order-lookup-policy.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
});
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled.outputText, filename);
const {
  parseGuestOrderLookupBody,
  normalizeGuestOrderCode,
  normalizeGuestOrderPhone,
  guestOrderLookupRateLimitScopes,
  toGuestOrderTrackingDto,
} = loaded.exports;


test("guest lookup request parser accepts only the two expected string fields", async () => {
  const stream = (value) => new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode(value)); controller.close(); },
  });
  const valid = await parseGuestOrderLookupBody(stream(JSON.stringify({
    publicCode: "CG-A1B2C3D4E5", phone: "01012345678",
  })));
  assert.deepEqual(valid, {
    ok: true, value: { publicCode: "CG-A1B2C3D4E5", phone: "01012345678" },
  });
  for (const value of [
    "not-json",
    "[]",
    "null",
    JSON.stringify({ publicCode: "CG-A1B2C3D4E5", phone: 1012345678 }),
    JSON.stringify({ publicCode: "CG-A1B2C3D4E5", phone: "01012345678", extra: "unexpected" }),
  ]) {
    assert.deepEqual(await parseGuestOrderLookupBody(stream(value)), { ok: false, reason: "INVALID" });
  }
});

test("guest lookup request parser rejects oversized streamed bodies even without content-length", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(2048));
      controller.enqueue(new Uint8Array(2049));
      controller.close();
    },
    cancel() { cancelled = true; },
  });
  assert.deepEqual(await parseGuestOrderLookupBody(stream, 4096), { ok: false, reason: "TOO_LARGE" });
  assert.equal(cancelled, true);
});

test("guest lookup normalizes valid order codes and rejects malformed input", () => {
  assert.equal(normalizeGuestOrderCode(" cg-a1b2c3d4e5 "), "CG-A1B2C3D4E5");
  for (const value of [null, 123, "", "CG-123", "CG-A1B2C3D4E5X", "CG-A1B2C3D4E5/"]) {
    assert.equal(normalizeGuestOrderCode(value), null);
  }
});

test("guest lookup normalizes Egyptian mobile formatting without accepting invalid numbers", () => {
  assert.equal(normalizeGuestOrderPhone("010 1234-5678"), "01012345678");
  assert.equal(normalizeGuestOrderPhone("+20 (10) 1234 5678"), "+201012345678");
  for (const value of [null, 1012345678, "01312345678", "0101234567", "010123456789", "abc"]) {
    assert.equal(normalizeGuestOrderPhone(value), null);
  }
});

test("lookup rate-limit scopes hash order code and phone but keep trusted IP scope", () => {
  const scopes = guestOrderLookupRateLimitScopes("203.0.113.4", "CG-A1B2C3D4E5", "01012345678");
  assert.equal(scopes.length, 3);
  assert.equal(scopes[0], "guest-order-lookup:ip:203.0.113.4");
  assert.match(scopes[1], /^guest-order-lookup:code:[a-f0-9]{64}$/);
  assert.match(scopes[2], /^guest-order-lookup:phone:[a-f0-9]{64}$/);
  assert.ok(scopes.every((scope) => !scope.includes("01012345678") && !scope.includes("CG-A1B2C3D4E5")));
});

test("public tracking DTO exposes only safe order fields and serializes money and dates", () => {
  const createdAt = new Date("2026-12-16T10:00:00.000Z");
  const updatedAt = new Date("2026-12-16T10:05:00.000Z");
  const dto = toGuestOrderTrackingDto({
    publicCode: "CG-A1B2C3D4E5",
    status: "ACCEPTED",
    fulfillmentType: "PICKUP",
    currency: "EGP",
    totalMinor: 12345n,
    createdAt,
    updatedAt,
    merchant: { displayName: "Test Store", phone: "01000000000" },
    items: [{ productName: "Coffee", quantity: 2, unitPriceMinor: 5000n }],
    history: [{ fromStatus: null, toStatus: "PENDING_MERCHANT", createdAt }],
    guestPhone: "01012345678",
    address: { addressLine: "Private address" },
    internalNote: "private",
  });
  assert.deepEqual(Object.keys(dto).sort(), [
    "createdAt", "currency", "fulfillmentType", "history", "items", "merchant",
    "publicCode", "status", "totalMinor", "updatedAt",
  ].sort());
  assert.deepEqual(dto.merchant, { displayName: "Test Store" });
  assert.deepEqual(dto.items, [{ productName: "Coffee", quantity: 2 }]);
  assert.equal(dto.totalMinor, "12345");
  assert.equal(dto.updatedAt, updatedAt.toISOString());
  assert.equal(JSON.stringify(dto).includes("01012345678"), false);
  assert.equal(JSON.stringify(dto).includes("Private address"), false);
  assert.equal(JSON.stringify(dto).includes("private"), false);
});
