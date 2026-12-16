const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const filename = path.resolve(__dirname, "../orders/order-rules.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled.outputText, filename);
const { canAdvanceDeliveryTask } = loaded.exports;

test("pickup can only follow driver acceptance for delivery orders", () => {
  assert.equal(canAdvanceDeliveryTask({
    fulfillmentType: "DELIVERY", taskStatus: "ACCEPTED", targetOrderStatus: "PICKED_UP",
  }), true);
  for (const taskStatus of [null, "OFFERED", "ASSIGNED", "PICKED_UP", "DELIVERED"]) {
    assert.equal(canAdvanceDeliveryTask({
      fulfillmentType: "DELIVERY", taskStatus, targetOrderStatus: "PICKED_UP",
    }), false);
  }
});

test("delivery completion can only follow recorded pickup", () => {
  assert.equal(canAdvanceDeliveryTask({
    fulfillmentType: "DELIVERY", taskStatus: "PICKED_UP", targetOrderStatus: "DELIVERED",
  }), true);
  for (const taskStatus of [null, "OFFERED", "ASSIGNED", "ACCEPTED", "DELIVERED", "CANCELLED"]) {
    assert.equal(canAdvanceDeliveryTask({
      fulfillmentType: "DELIVERY", taskStatus, targetOrderStatus: "DELIVERED",
    }), false);
  }
});

test("pickup-only orders cannot enter courier pickup or delivery states", () => {
  for (const targetOrderStatus of ["PICKED_UP", "DELIVERED"]) {
    assert.equal(canAdvanceDeliveryTask({
      fulfillmentType: "PICKUP", taskStatus: null, targetOrderStatus,
    }), false);
  }
});

test("unrelated order transitions are unaffected", () => {
  assert.equal(canAdvanceDeliveryTask({
    fulfillmentType: "PICKUP", taskStatus: null, targetOrderStatus: "CANCELLED",
  }), true);
});
