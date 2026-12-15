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
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled.outputText, filename);
  return loaded.exports;
}

const totp = loadTs("../auth/mfa-totp-service.ts").__mfaTest;
const proof = loadTs("../auth/mfa-proof.ts");
const key = Buffer.from("0123456789abcdef0123456789abcdef", "utf8");
const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("TOTP follows RFC 6238 SHA-1 six-digit test vector", () => {
  assert.equal(totp.totpAtStep(secret, 1), "287082");
  assert.equal(totp.matchingTotpStep(secret, "287082", new Date(59_000)), 1);
  assert.equal(totp.matchingTotpStep(secret, "000000", new Date(59_000)), null);
});

test("MFA secret encryption uses authenticated AES-GCM ciphertext", () => {
  const encrypted = totp.encryptSecret(secret, key);
  assert.notEqual(encrypted, secret);
  assert.equal(totp.decryptSecret(encrypted, key), secret);
  assert.throws(() => totp.decryptSecret(encrypted, Buffer.alloc(32, 7)));
});

test("MFA proof is signed, user-bound and short-lived", () => {
  const now = new Date("2026-12-15T12:00:00.000Z");
  const token = proof.createMfaProof("user-1", "test-secret-with-at-least-32-bytes", now);
  assert.equal(proof.verifyMfaProof(token, "user-1", "test-secret-with-at-least-32-bytes", now), true);
  assert.equal(proof.verifyMfaProof(token, "user-2", "test-secret-with-at-least-32-bytes", now), false);
  assert.equal(proof.verifyMfaProof(token, "user-1", "different-secret-with-at-least-32-bytes", now), false);
  assert.equal(proof.verifyMfaProof(token, "user-1", "test-secret-with-at-least-32-bytes", new Date(now.getTime() + 16 * 60_000)), false);
  assert.equal(proof.verifyMfaProof(token + ".extra", "user-1", "test-secret-with-at-least-32-bytes", now), false);
});

test("missing encryption configuration fails closed without throwing", async () => {
  const previous = process.env.MFA_ENCRYPTION_KEY;
  delete process.env.MFA_ENCRYPTION_KEY;
  try {
    const service = loadTs("../auth/mfa-totp-service.ts");
    const unusedDatabase = {};
    const enrollment = await service.startMfaEnrollment(unusedDatabase, "user-1");
    assert.deepEqual(enrollment, { ok: false, code: "TEMPORARY_UNAVAILABLE" });
    assert.equal(await service.verifyMfaCode(unusedDatabase, "user-1", "123456"), false);
  } finally {
    if (previous === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = previous;
  }
});
