const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const ts = require("typescript");
const { createPrismaClient } = require("../prisma/client.cjs");

require.extensions[".ts"] = function(module, filename) {
  const fs = require("node:fs");
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  module._compile(output, filename);
};

const prisma = createPrismaClient();
const { issueVerificationChallenge, consumeVerificationChallenge } =
  require("../auth/verification-service.ts");
const { issuePasswordReset, consumePasswordReset } =
  require("../auth/password-reset-service.ts");
const { hashPassword, verifyPassword } = require("../auth/password-crypto.ts");

test("PostgreSQL contact verification activates accounts and password recovery revokes sessions", async () => {
  const createdUserIds = [];
  try {
    const pending = await prisma.user.create({
      data: {
        email: `verify-${crypto.randomUUID()}@citygo.test`,
        passwordHash: await hashPassword("CITY-GO-Initial-Password-2026!"),
        displayName: "Verification Integration",
        status: "PENDING",
      },
      select: { id: true, email: true },
    });
    createdUserIds.push(pending.id);

    const issuedVerification = await issueVerificationChallenge(
      prisma, { userId: pending.id, channel: "EMAIL" },
    );
    assert.equal(issuedVerification.ok, true);
    if (!issuedVerification.ok) throw new Error("Could not issue test verification challenge");
    assert.equal(issuedVerification.destination, pending.email);

    const verified = await consumeVerificationChallenge(prisma, issuedVerification.token);
    assert.deepEqual(verified, { ok: true, activated: true });
    const activated = await prisma.user.findUnique({
      where: { id: pending.id },
      select: { status: true, emailVerifiedAt: true },
    });
    assert.equal(activated.status, "ACTIVE");
    assert.ok(activated.emailVerifiedAt);

    const active = await prisma.user.create({
      data: {
        email: `reset-${crypto.randomUUID()}@citygo.test`,
        passwordHash: await hashPassword("CITY-GO-Old-Password-2026!"),
        displayName: "Password Reset Integration",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
      select: { id: true },
    });
    createdUserIds.push(active.id);

    const familyId = crypto.randomUUID();
    await prisma.refreshToken.create({
      data: {
        userId: active.id,
        tokenHash: crypto.createHash("sha256").update(crypto.randomBytes(32)).digest("hex"),
        familyId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const issuedReset = await issuePasswordReset(prisma, {
      identifier: (await prisma.user.findUnique({ where: { id: active.id }, select: { email: true } })).email,
    });
    assert.equal(issuedReset.ok, true);
    if (!issuedReset.ok) throw new Error("Could not issue test password reset challenge");

    const reset = await consumePasswordReset(prisma, {
      token: issuedReset.token,
      newPassword: "CITY-GO-New-Strong-Password-2026!",
    });
    assert.deepEqual(reset, { ok: true });

    const updatedUser = await prisma.user.findUnique({
      where: { id: active.id },
      select: { passwordHash: true },
    });
    assert.equal(await verifyPassword("CITY-GO-New-Strong-Password-2026!", updatedUser.passwordHash), true);
    const session = await prisma.refreshToken.findFirst({
      where: { userId: active.id, familyId },
      select: { revokedAt: true },
    });
    assert.ok(session.revokedAt);

    const reused = await consumePasswordReset(prisma, {
      token: issuedReset.token,
      newPassword: "CITY-GO-Another-Strong-Password-2026!",
    });
    assert.deepEqual(reused, { ok: false, code: "INVALID_OR_EXPIRED" });
  } finally {
    if (createdUserIds.length) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  }
});

test.after(async () => {
  await prisma.$disconnect();
});
