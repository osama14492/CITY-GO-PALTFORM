import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const MFA_PROOF_LIFETIME_SECONDS = 15 * 60;

export function createMfaProof(userId: string, secret: string, now: Date = new Date()): string {
  if (!userId || userId.length > 128 || Buffer.byteLength(secret, "utf8") < 32) throw new Error("Invalid MFA proof configuration");
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    purpose: "citygo:mfa-step-up",
    iat: Math.floor(now.getTime() / 1000),
    exp: Math.floor(now.getTime() / 1000) + MFA_PROOF_LIFETIME_SECONDS,
    nonce: randomBytes(16).toString("base64url"),
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function verifyMfaProof(token: unknown, userId: string, secret: string, now: Date = new Date()): boolean {
  if (typeof token !== "string" || token.length > 2048 || !userId || Buffer.byteLength(secret, "utf8") < 32) return false;
  const parts = token.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return false;
  const expected = createHmac("sha256", secret).update(parts[0]).digest();
  const supplied = Buffer.from(parts[1], "base64url");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as {
      sub?: unknown; purpose?: unknown; iat?: unknown; exp?: unknown; nonce?: unknown;
    };
    const current = Math.floor(now.getTime() / 1000);
    return payload.sub === userId && payload.purpose === "citygo:mfa-step-up" &&
      Number.isSafeInteger(payload.iat) && Number.isSafeInteger(payload.exp) &&
      (payload.iat as number) <= current + 30 && (payload.exp as number) > current &&
      (payload.exp as number) - (payload.iat as number) <= MFA_PROOF_LIFETIME_SECONDS &&
      typeof payload.nonce === "string" && /^[A-Za-z0-9_-]{20,32}$/.test(payload.nonce);
  } catch {
    return false;
  }
}
