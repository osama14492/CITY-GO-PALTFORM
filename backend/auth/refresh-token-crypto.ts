import { createHash, randomBytes } from "node:crypto";
import { isValidRefreshTokenSecret } from "./session-policy";

/**
 * Creates a bearer secret for one-time delivery to a secure cookie.
 * Persist only tokenHash; never persist or log rawToken.
 */
export function createRefreshTokenSecret(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashRefreshTokenSecret(rawToken) };
}

/** Hash a refresh bearer secret before any database lookup or persistence. */
export function hashRefreshTokenSecret(rawToken: string): string {
  if (!isValidRefreshTokenSecret(rawToken)) {
    throw new TypeError("Invalid refresh token secret.");
  }
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}
