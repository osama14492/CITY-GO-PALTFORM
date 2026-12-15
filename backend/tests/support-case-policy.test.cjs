const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const filename = path.resolve(__dirname, "../support/support-case-policy.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
const loaded = new Module(filename, module); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename));
const originalLoad = Module._load; Module._load = function(request, parent, isMain) { if (request === "@prisma/client") return {}; return originalLoad.call(this, request, parent, isMain); };
try { loaded._compile(compiled.outputText, filename); } finally { Module._load = originalLoad; }
const { evaluateSupportCaseAction } = loaded.exports;

test("support cases require support or operations role", () => {
  assert.deepEqual(evaluateSupportCaseAction({ kind: "START", actorRoles: ["CUSTOMER"], currentStatus: "OPEN", assignedToActor: true }), { allowed: false, reason: "ROLE_REQUIRED" });
});
test("assigned support agent follows valid case transitions", () => {
  assert.deepEqual(evaluateSupportCaseAction({ kind: "START", actorRoles: ["SUPPORT"], currentStatus: "OPEN", assignedToActor: true }), { allowed: true, nextStatus: "IN_PROGRESS" });
  assert.deepEqual(evaluateSupportCaseAction({ kind: "RESOLVE", actorRoles: ["SUPPORT"], currentStatus: "IN_PROGRESS", assignedToActor: true }), { allowed: true, nextStatus: "RESOLVED" });
  assert.deepEqual(evaluateSupportCaseAction({ kind: "CLOSE", actorRoles: ["SUPPORT"], currentStatus: "RESOLVED", assignedToActor: true }), { allowed: true, nextStatus: "CLOSED" });
});
test("support agent cannot work an unassigned case; assignment is operations-only", () => {
  assert.deepEqual(evaluateSupportCaseAction({ kind: "START", actorRoles: ["SUPPORT"], currentStatus: "OPEN", assignedToActor: false }), { allowed: false, reason: "NOT_ASSIGNED" });
  assert.deepEqual(evaluateSupportCaseAction({ kind: "ASSIGN", actorRoles: ["SUPPORT"], currentStatus: "OPEN", assigneeActive: true }), { allowed: false, reason: "ROLE_REQUIRED" });
  assert.deepEqual(evaluateSupportCaseAction({ kind: "ASSIGN", actorRoles: ["OPERATIONS_ADMIN"], currentStatus: "OPEN", assigneeActive: false }), { allowed: false, reason: "ASSIGNEE_INACTIVE" });
});
