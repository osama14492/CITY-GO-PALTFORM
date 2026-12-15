const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const filename = path.resolve(__dirname, "../orders/driver-task-decline-policy.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled.outputText, filename);
const { evaluateDriverTaskDecline } = loaded.exports;

const valid = {
  taskStatus: "ASSIGNED",
  assignedDriverId: "driver-1",
  actorDriverId: "driver-1",
  driverStatus: "BUSY",
  orderStatus: "ASSIGNED",
  fulfillmentType: "DELIVERY",
};

test("assigned delivery task can be declined before acceptance", () => {
  assert.deepEqual(evaluateDriverTaskDecline(valid), { allowed: true });
});

test("accepted or picked-up tasks cannot be declined", () => {
  for (const taskStatus of ["ACCEPTED", "PICKED_UP", "DELIVERED", "CANCELLED", "OFFERED"]) {
    assert.deepEqual(
      evaluateDriverTaskDecline({ ...valid, taskStatus }),
      { allowed: false, reason: "TASK_NOT_DECLINABLE" },
    );
  }
});

test("another driver's task cannot be declined", () => {
  assert.deepEqual(
    evaluateDriverTaskDecline({ ...valid, assignedDriverId: "driver-2" }),
    { allowed: false, reason: "NOT_ASSIGNED_TO_DRIVER" },
  );
});

test("decline requires a busy driver and assigned delivery order", () => {
  assert.deepEqual(
    evaluateDriverTaskDecline({ ...valid, driverStatus: "AVAILABLE" }),
    { allowed: false, reason: "DRIVER_NOT_BUSY" },
  );
  assert.deepEqual(
    evaluateDriverTaskDecline({ ...valid, orderStatus: "PICKED_UP" }),
    { allowed: false, reason: "ORDER_NOT_ASSIGNED" },
  );
  assert.deepEqual(
    evaluateDriverTaskDecline({ ...valid, fulfillmentType: "PICKUP" }),
    { allowed: false, reason: "NOT_DELIVERY" },
  );
});
