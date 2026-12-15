const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTs(relativePath) {
  const filename = path.resolve(__dirname, relativePath);
  const source = require("node:fs").readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled.outputText, filename);
  return loaded.exports;
}

const policy = loadTs("../orders/order-creation-policy.ts");

test("canonical order payload is stable and normalizes identifiers and note whitespace", () => {
  const first = {
    merchantId: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA",
    fulfillmentType: "DELIVERY",
    addressId: "BBBBBBBB-BBBB-4BBB-8BBB-BBBBBBBBBBBB",
    customerNote: "  Ring the bell  ",
    items: [{ productId: "CCCCCCCC-CCCC-4CCC-8CCC-CCCCCCCCCCCC", quantity: 2 }],
  };
  const second = {
    merchantId: first.merchantId.toLowerCase(), fulfillmentType: "DELIVERY",
    addressId: first.addressId.toLowerCase(), customerNote: "Ring the bell",
    items: [{ productId: first.items[0].productId.toLowerCase(), quantity: 2 }],
  };
  assert.equal(policy.canonicalizeOrderRequest(first), policy.canonicalizeOrderRequest(second));
  assert.match(policy.hashOrderRequest(first), /^[a-f0-9]{64}$/);
  assert.equal(policy.hashOrderRequest(first), policy.hashOrderRequest(second));
});

test("pickup canonical hash ignores an unused delivery address", () => {
  const a = { merchantId: "a", fulfillmentType: "PICKUP", addressId: "address-1", items: [], customerNote: "" };
  const b = { ...a, addressId: "address-2" };
  assert.equal(policy.canonicalizeOrderRequest(a), policy.canonicalizeOrderRequest(b));
});

test("minor unit serialization is exact and rejects negative money", () => {
  assert.equal(policy.toMinorUnitString(900719925474099312345n), "900719925474099312345");
  assert.throws(() => policy.toMinorUnitString(-1n), RangeError);
});
