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

const password = loadTs("../auth/password-crypto.ts");
const cookies = loadTs("../auth/cookie-security.ts");

test("password hashes use salted scrypt and verify without storing plaintext", async () => {
  const first = await password.hashPassword("A-long-and-unique-passphrase-42");
  const second = await password.hashPassword("A-long-and-unique-passphrase-42");
  assert.match(first, /^scrypt\$32768\$8\$1\$/);
  assert.notEqual(first, second);
  assert.equal(await password.verifyPassword("A-long-and-unique-passphrase-42", first), true);
  assert.equal(await password.verifyPassword("incorrect-password", first), false);
  assert.equal(await password.verifyPassword("A-long-and-unique-passphrase-42", null), false);
  await assert.rejects(() => password.hashPassword("short"), /Password/);
});

test("password verifier rejects malformed or unsupported scrypt parameters", async () => {
  assert.equal(await password.verifyPassword("some-password", "scrypt$999999$8$1$bad$bad"), false);
  assert.equal(await password.verifyPassword("some-password", "not-a-hash"), false);
});

test("CSRF token is random, format checked and compared safely", () => {
  const token = cookies.createCsrfToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(cookies.verifyCsrfToken(token, token), true);
  const differentToken = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
  assert.equal(cookies.verifyCsrfToken(token, differentToken), false);
  assert.equal(cookies.verifyCsrfToken(token, null), false);
});

test("cookie policy uses Secure, HttpOnly and SameSite=Lax correctly", () => {
  const result = cookies.buildSessionCookies({
    accessToken: "access.token.signature",
    refreshToken: "refresh_secret",
    csrfToken: "a".repeat(43),
  });
  assert.equal(result.length, 3);
  assert.match(result[0], /HttpOnly/);
  assert.match(result[1], /HttpOnly/);
  assert.doesNotMatch(result[2], /HttpOnly/);
  for (const item of result) {
    assert.match(item, /Secure/);
    assert.match(item, /SameSite=Lax/);
    assert.ok(item.includes("Path=/"));
  }
  assert.equal(cookies.clearSessionCookies().length, 3);
});

test("request origin validation requires exact allow-listed HTTPS origins", () => {
  const allowed = ["https://citygo.example", "https://admin.citygo.example"];
  assert.equal(cookies.isTrustedRequestOrigin("https://citygo.example", allowed), true);
  assert.equal(cookies.isTrustedRequestOrigin("http://citygo.example", allowed), false);
  assert.equal(cookies.isTrustedRequestOrigin("https://citygo.example.evil", allowed), false);
  assert.equal(cookies.isTrustedRequestOrigin("https://citygo.example/path", allowed), false);
  assert.equal(cookies.isTrustedRequestOrigin(null, allowed), false);
});
