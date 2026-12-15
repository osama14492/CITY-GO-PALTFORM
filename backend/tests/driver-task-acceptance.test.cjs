const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadTs(relativePath) {
  const filename = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled.outputText, filename);
  return loaded.exports;
}

const policy = loadTs("../orders/driver-task-acceptance-policy.ts");

test("only the assigned busy driver can accept an assigned task", () => {
  assert.deepEqual(policy.evaluateDriverTaskAcceptance({
    taskStatus: "ASSIGNED", assignedDriverId: "driver-1",
    actorDriverId: "driver-1", driverStatus: "BUSY",
  }), { allowed: true, idempotent: false });
  assert.deepEqual(policy.evaluateDriverTaskAcceptance({
    taskStatus: "ASSIGNED", assignedDriverId: "driver-1",
    actorDriverId: "driver-2", driverStatus: "BUSY",
  }), { allowed: false, reason: "INVALID_ASSIGNMENT" });
});

test("acceptance is idempotent and does not reopen terminal tasks", () => {
  assert.deepEqual(policy.evaluateDriverTaskAcceptance({
    taskStatus: "ACCEPTED", assignedDriverId: "driver-1",
    actorDriverId: "driver-1", driverStatus: "BUSY",
  }), { allowed: true, idempotent: true });
  for (const taskStatus of ["OFFERED", "PICKED_UP", "DELIVERED", "FAILED", "CANCELLED"]) {
    assert.deepEqual(policy.evaluateDriverTaskAcceptance({
      taskStatus, assignedDriverId: "driver-1",
      actorDriverId: "driver-1", driverStatus: "BUSY",
    }), { allowed: false, reason: "TASK_NOT_ACCEPTABLE" });
  }
});

test("driver must remain busy while accepting an assigned task", () => {
  assert.deepEqual(policy.evaluateDriverTaskAcceptance({
    taskStatus: "ASSIGNED", assignedDriverId: "driver-1",
    actorDriverId: "driver-1", driverStatus: "AVAILABLE",
  }), { allowed: false, reason: "DRIVER_NOT_BUSY" });
});

test("missing or mismatched driver assignment fails closed", () => {
  assert.deepEqual(policy.evaluateDriverTaskAcceptance({
    taskStatus: "ASSIGNED", assignedDriverId: null,
    actorDriverId: "driver-1", driverStatus: "BUSY",
  }), { allowed: false, reason: "INVALID_ASSIGNMENT" });
  assert.deepEqual(policy.evaluateDriverTaskAcceptance({
    taskStatus: "ASSIGNED", assignedDriverId: "driver-1",
    actorDriverId: null, driverStatus: "BUSY",
  }), { allowed: false, reason: "INVALID_ASSIGNMENT" });
});
