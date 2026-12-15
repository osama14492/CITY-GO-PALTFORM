import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1;

function decodeBase32(value: string): Buffer {
  let bits = "";
  for (const char of value.replace(/=+$/g, "").toUpperCase()) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error("Invalid base32 secret");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) bytes.push(parseInt(bits.slice(offset, offset + 8), 2));
  return Buffer.from(bytes);
}

function encodeBase32(buffer: Buffer): string {
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  let output = "";
  for (let offset = 0; offset < bits.length; offset += 5) {
    const chunk = bits.slice(offset, offset + 5);
    output += BASE32[parseInt(chunk.padEnd(5, "0"), 2)];
  }
  return output;
}

function encryptionKeyFromEnv(): Buffer {
  const raw = process.env.MFA_ENCRYPTION_KEY ?? "";
  let key: Buffer;
  try { key = Buffer.from(raw, "base64"); } catch { throw new Error("MFA_ENCRYPTION_KEY must be base64"); }
  if (key.length !== 32 || key.toString("base64").replace(/=+$/g, "") !== raw.replace(/=+$/g, "")) {
    throw new Error("MFA_ENCRYPTION_KEY must encode exactly 32 bytes");
  }
  return key;
}

function encryptSecret(secret: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

function decryptSecret(value: string, key: Buffer): string {
  const parts = value.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted MFA secret");
  const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, "base64url"));
  if (iv.length !== 12 || tag.length !== 16 || encrypted.length < 1) throw new Error("Invalid encrypted MFA secret");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

function totpAtStep(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return String(binary % (10 ** TOTP_DIGITS)).padStart(TOTP_DIGITS, "0");
}

function matchingTotpStep(secret: string, code: unknown, now: Date): number | null {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now.getTime() / 1000 / PERIOD_SECONDS);
  for (let delta = -TOTP_WINDOW; delta <= TOTP_WINDOW; delta++) {
    const step = current + delta;
    if (step < 0) continue;
    const expected = Buffer.from(totpAtStep(secret, step));
    const supplied = Buffer.from(code);
    if (expected.length === supplied.length && timingSafeEqual(expected, supplied)) return step;
  }
  return null;
}

function recoveryCodeHash(code: string): string {
  return createHash("sha256").update(code.replace(/-/g, "").toUpperCase(), "utf8").digest("hex");
}

function createRecoveryCodes(): string[] {
  return Array.from({ length: 10 }, () => randomBytes(8).toString("hex").toUpperCase().match(/.{1,4}/g)!.join("-"));
}

export type MfaEnrollmentResult =
  | { ok: true; secret: string; otpauthUri: string }
  | { ok: false; code: "ALREADY_ENABLED" | "TEMPORARY_UNAVAILABLE" };

export async function startMfaEnrollment(
  database: PrismaClient,
  userId: string,
  key?: Buffer,
): Promise<MfaEnrollmentResult> {
  try {
    const encryptionKey = key ?? encryptionKeyFromEnv();
    const current = await database.mfaCredential.findUnique({ where: { userId } });
    if (current?.enabledAt) return { ok: false, code: "ALREADY_ENABLED" };
    const secret = encodeBase32(randomBytes(20));
    const encrypted = encryptSecret(secret, encryptionKey);
    if (current) {
      await database.mfaCredential.update({
        where: { userId },
        data: { secretCiphertext: encrypted, lastUsedStep: null },
      });
    } else {
      await database.mfaCredential.create({ data: { userId, secretCiphertext: encrypted } });
    }
    const label = encodeURIComponent("CITY GO:" + userId);
    const issuer = encodeURIComponent("CITY GO");
    const otpauthUri = "otpauth://totp/" + label + "?secret=" + secret +
      "&issuer=" + issuer + "&algorithm=SHA1&digits=6&period=30";
    return { ok: true, secret, otpauthUri };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export type MfaConfirmResult =
  | { ok: true; recoveryCodes: string[] }
  | { ok: false; code: "INVALID_CODE" | "ENROLLMENT_NOT_FOUND" | "ALREADY_ENABLED" | "TEMPORARY_UNAVAILABLE" };

export async function confirmMfaEnrollment(
  database: PrismaClient,
  userId: string,
  code: unknown,
  key?: Buffer,
  now: Date = new Date(),
): Promise<MfaConfirmResult> {
  try {
    const encryptionKey = key ?? encryptionKeyFromEnv();
    const credential = await database.mfaCredential.findUnique({ where: { userId } });
    if (!credential) return { ok: false, code: "ENROLLMENT_NOT_FOUND" };
    if (credential.enabledAt) return { ok: false, code: "ALREADY_ENABLED" };
    const secret = decryptSecret(credential.secretCiphertext, encryptionKey);
    const step = matchingTotpStep(secret, code, now);
    if (step === null) return { ok: false, code: "INVALID_CODE" };
    const recoveryCodes = createRecoveryCodes();
    await database.$transaction(async (tx) => {
      const updated = await tx.mfaCredential.updateMany({
        where: { id: credential.id, enabledAt: null },
        data: { enabledAt: now, lastUsedStep: step },
      });
      if (updated.count !== 1) throw new Error("MFA enrollment changed");
      await tx.mfaRecoveryCode.createMany({
        data: recoveryCodes.map((value) => ({ credentialId: credential.id, codeHash: recoveryCodeHash(value) })),
      });
      await tx.auditLog.create({
        data: { actorId: userId, action: "MFA_ENABLED", entityType: "MfaCredential", entityId: credential.id },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { ok: true, recoveryCodes };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export async function verifyMfaCode(
  database: PrismaClient,
  userId: string,
  code: unknown,
  key?: Buffer,
  now: Date = new Date(),
): Promise<boolean> {
  if (typeof code !== "string" || code.length < 6 || code.length > 32) return false;
  try {
    const encryptionKey = key ?? encryptionKeyFromEnv();
    const credential = await database.mfaCredential.findUnique({ where: { userId } });
    if (!credential?.enabledAt) return false;
    const secret = decryptSecret(credential.secretCiphertext, encryptionKey);
    const step = matchingTotpStep(secret, code, now);
    if (step !== null) {
      const claimed = await database.mfaCredential.updateMany({
        where: { id: credential.id, enabledAt: { not: null }, OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }] },
        data: { lastUsedStep: step },
      });
      return claimed.count === 1;
    }
    if (!/^[A-Fa-f0-9]{4}(?:-[A-Fa-f0-9]{4}){3}$/.test(code)) return false;
    const codeHash = recoveryCodeHash(code);
    return await database.$transaction(async (tx) => {
      const match = await tx.mfaRecoveryCode.findUnique({ where: { codeHash } });
      if (!match || match.credentialId !== credential.id || match.consumedAt) return false;
      const consumed = await tx.mfaRecoveryCode.updateMany({
        where: { id: match.id, credentialId: credential.id, consumedAt: null },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) return false;
      await tx.auditLog.create({
        data: { actorId: userId, action: "MFA_RECOVERY_CODE_USED", entityType: "MfaCredential", entityId: credential.id },
      });
      return true;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch {
    return false;
  }
}

/** Exported only to support deterministic RFC 6238 tests. */
export const __mfaTest = { encodeBase32, decodeBase32, encryptSecret, decryptSecret, matchingTotpStep, totpAtStep };
