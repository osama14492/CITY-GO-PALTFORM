const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(__dirname, relativePath);
  const source = require("node:fs").readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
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

const geofence = loadTs("../orders/delivery-geofence.ts");
const { createDatabaseDeliveryResolver } = loadTs("../orders/database-delivery-resolver.ts", { "./delivery-geofence": geofence });
const square = {
  type: "Polygon",
  coordinates: [[
    [31, 27], [32, 27], [32, 28], [31, 28], [31, 27],
  ]],
};
const address = {
  id: "address-1", area: "Central", city: "Hurghada",
  latitude: { toNumber: () => 27.5 },
  longitude: { toNumber: () => 31.5 },
};
const area = { id: "area-1", name: "Central Hurghada", city: "Hurghada", boundary: square };
const txWith = (areas) => ({ serviceArea: { findMany: async () => areas } });

test("resolver selects one active containing area and obtains fee from server policy", async () => {
  let feeContext;
  const resolve = createDatabaseDeliveryResolver(({ serviceArea, merchantId }) => {
    feeContext = { serviceArea, merchantId };
    return 2500n;
  });
  const result = await resolve({ tx: txWith([area]), address, merchantId: "merchant-1" });
  assert.deepEqual(result, { ok: true, serviceAreaId: "area-1", feeMinor: 2500n });
  assert.deepEqual(feeContext, {
    serviceArea: { id: "area-1", name: "Central Hurghada", city: "Hurghada" },
    merchantId: "merchant-1",
  });
});

test("resolver rejects an address outside every active boundary", async () => {
  const resolve = createDatabaseDeliveryResolver(() => 100n);
  const result = await resolve({
    tx: txWith([area]),
    address: { ...address, latitude: { toNumber: () => 29 } },
    merchantId: "merchant-1",
  });
  assert.deepEqual(result, { ok: false, code: "OUTSIDE_SERVICE_AREA" });
});

test("resolver fails closed when coordinates are missing or invalid", async () => {
  const resolve = createDatabaseDeliveryResolver(() => 100n);
  assert.deepEqual(await resolve({
    tx: txWith([area]),
    address: { ...address, latitude: null },
    merchantId: "merchant-1",
  }), { ok: false, code: "OUTSIDE_SERVICE_AREA" });
  assert.deepEqual(await resolve({
    tx: txWith([area]),
    address: { ...address, longitude: { toNumber: () => 181 } },
    merchantId: "merchant-1",
  }), { ok: false, code: "OUTSIDE_SERVICE_AREA" });
});

test("resolver refuses overlapping service areas instead of guessing a fee", async () => {
  const resolve = createDatabaseDeliveryResolver(() => 100n);
  const result = await resolve({ tx: txWith([area, { ...area, id: "area-2" }]), address, merchantId: "merchant-1" });
  assert.deepEqual(result, { ok: false, code: "DELIVERY_UNAVAILABLE" });
});

test("resolver refuses missing, negative, or failed server fee policies", async () => {
  const missing = createDatabaseDeliveryResolver(() => null);
  assert.deepEqual(await missing({ tx: txWith([area]), address, merchantId: "merchant-1" }),
    { ok: false, code: "DELIVERY_UNAVAILABLE" });
  const negative = createDatabaseDeliveryResolver(() => -1n);
  assert.deepEqual(await negative({ tx: txWith([area]), address, merchantId: "merchant-1" }),
    { ok: false, code: "DELIVERY_UNAVAILABLE" });
  const failed = createDatabaseDeliveryResolver(() => { throw new Error("policy unavailable"); });
  assert.deepEqual(await failed({ tx: txWith([area]), address, merchantId: "merchant-1" }),
    { ok: false, code: "DELIVERY_UNAVAILABLE" });
});

test("resolver fails closed if active service-area lookup fails", async () => {
  const resolve = createDatabaseDeliveryResolver(() => 100n);
  const tx = { serviceArea: { findMany: async () => { throw new Error("database unavailable"); } } };
  assert.deepEqual(await resolve({ tx, address, merchantId: "merchant-1" }),
    { ok: false, code: "DELIVERY_UNAVAILABLE" });
});
