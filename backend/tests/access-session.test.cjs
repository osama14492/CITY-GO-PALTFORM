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

const tokens = loadTs("../auth/access-token.ts");
const authz = loadTs("../auth/authorization.ts");
const requestActor = loadTs("../auth/request-actor.ts", {
  "./authorization": authz,
  "./access-token": tokens,
  "./mfa-proof": loadTs("../auth/mfa-proof.ts"),
});
const secret = "test-only-secret-with-at-least-32-bytes";
const now = new Date("2026-12-15T12:00:00.000Z");

test("access tokens are signed, short-lived and bind issuer/audience", () => {
  const token = tokens.createAccessToken("user-1", secret, { now });
  const claims = tokens.verifyAccessToken(token, secret, { now });
  assert.equal(claims.sub, "user-1");
  assert.equal(claims.exp - claims.iat, 600);
  assert.equal(tokens.verifyAccessToken(token, "different-secret-with-at-least-32-bytes", { now }), null);
  assert.equal(tokens.verifyAccessToken(token, secret, { now: new Date(now.getTime() + 601_000) }), null);
  assert.equal(tokens.verifyAccessToken(token, secret, { now, audience: "other-client" }), null);
});

test("access token rejects malformed signatures and unsafe lifetimes", () => {
  const token = tokens.createAccessToken("user-1", secret, { now });
  const [header, payload] = token.split(".");
  assert.equal(tokens.verifyAccessToken(header + "." + payload + ".AAAA", secret, { now }), null);
  assert.equal(tokens.verifyAccessToken("not.a.jwt", secret, { now }), null);
  assert.throws(() => tokens.createAccessToken("user-1", "short", { now }), /32 bytes/);
  assert.throws(() => tokens.createAccessToken("user-1", secret, { now, lifetimeSeconds: 3600 }), /5 and 10 minutes/);
});

test("cookie reader rejects duplicate names and malformed encoding", () => {
  assert.equal(requestActor.readUniqueCookie("theme=dark; citygo_access=abc.def.ghi", "citygo_access"), "abc.def.ghi");
  assert.equal(requestActor.readUniqueCookie("citygo_access=one; citygo_access=two", "citygo_access"), null);
  assert.equal(requestActor.readUniqueCookie("citygo_access=%E0%A4%A", "citygo_access"), null);
  assert.equal(requestActor.readUniqueCookie(null, "citygo_access"), null);
});

test("request actor is rebuilt from active database roles and memberships", async () => {
  const token = tokens.createAccessToken("user-1", secret, { now });
  let query;
  const database = { user: { findUnique: async (args) => {
    query = args;
    return {
      id: "user-1",
      status: "ACTIVE",
      roles: [{ role: { code: "CUSTOMER" } }, { role: { code: "MERCHANT_STAFF" } }],
      merchantMemberships: [
        { merchantId: "merchant-active", memberRole: "OWNER", merchant: { status: "ACTIVE" } },
        { merchantId: "merchant-paused", memberRole: "VIEWER", merchant: { status: "PAUSED" } },
      ],
      assignedSupportCases: [{ orderId: "order-open" }],
      mfaCredential: null,
      driver: null,
    };
  } } };
  const actor = await requestActor.resolveRequestActor({
    headers: { get: () => "citygo_access=" + token },
  }, database, secret, now);
  assert.deepEqual(actor, {
    userId: "user-1",
    roles: ["CUSTOMER", "MERCHANT_STAFF"],
    merchantIds: ["merchant-active"],
    merchantPermissions: { "merchant-active": authz.permissionsForMerchantRole("OWNER") },
    supportCaseOrderIds: ["order-open"],
    mfaVerified: false,
  });
  assert.equal(query.where.id, "user-1");
  assert.equal(query.select.roles.select.role.select.code, true);
});

test("request actor fails closed for suspended users, unknown roles and database errors", async () => {
  const token = tokens.createAccessToken("user-1", secret, { now });
  const request = { headers: { get: () => "citygo_access=" + token } };
  const dbWith = (user) => ({ user: { findUnique: async () => user } });
  const base = {
    id: "user-1", status: "ACTIVE", roles: [{ role: { code: "CUSTOMER" } }],
    merchantMemberships: [], assignedSupportCases: [], mfaCredential: null, driver: null,
  };
  assert.equal(await requestActor.resolveRequestActor(request, dbWith({ ...base, status: "SUSPENDED" }), secret, now), null);
  assert.equal(await requestActor.resolveRequestActor(request, dbWith({
    ...base, roles: [{ role: { code: "ROOT_ADMIN" } }],
  }), secret, now), null);
  assert.equal(await requestActor.resolveRequestActor(request, {
    user: { findUnique: async () => { throw new Error("database unavailable"); } },
  }, secret, now), null);
  assert.equal(await requestActor.resolveRequestActor(request, dbWith(null), secret, now), null);
});

test("request actor never trusts token claims for roles, tenant IDs or MFA", async () => {
  const token = tokens.createAccessToken("user-1", secret, { now });
  const database = { user: { findUnique: async () => ({
    id: "user-1", status: "ACTIVE", roles: [{ role: { code: "OPERATIONS_ADMIN" } }],
    merchantMemberships: [], assignedSupportCases: [], mfaCredential: null, driver: null,
  }) } };
  const actor = await requestActor.resolveRequestActor({
    headers: { get: () => "citygo_access=" + token },
  }, database, secret, now);
  assert.deepEqual(actor.roles, ["OPERATIONS_ADMIN"]);
  assert.deepEqual(actor.merchantIds, []);
  assert.equal(actor.mfaVerified, false);
});
