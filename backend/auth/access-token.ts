import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export interface AccessTokenClaims {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
}

const TOKEN_LIFETIME_MAX_SECONDS = 10 * 60;
const TOKEN_LIFETIME_MIN_SECONDS = 5 * 60;

function encode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeJson(segment: string): unknown {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new TypeError("Invalid token segment.");
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as unknown;
}

function signingKey(secret: string): Buffer {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
    throw new TypeError("ACCESS_TOKEN_SECRET must contain at least 32 bytes.");
  }
  return Buffer.from(secret, "utf8");
}

function signature(input: string, secret: string): string {
  return createHmac("sha256", signingKey(secret)).update(input, "utf8").digest("base64url");
}

export function createAccessToken(
  userId: string,
  secret: string,
  options: { now?: Date; lifetimeSeconds?: number; issuer?: string; audience?: string } = {},
): string {
  if (typeof userId !== "string" || userId.length < 1 || userId.length > 128) {
    throw new TypeError("Invalid access-token subject.");
  }
  const now = options.now ?? new Date();
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const lifetime = options.lifetimeSeconds ?? TOKEN_LIFETIME_MAX_SECONDS;
  const issuer = options.issuer ?? "city-go-api";
  const audience = options.audience ?? "city-go-clients";
  if (!Number.isSafeInteger(nowSeconds) || nowSeconds < 0) throw new TypeError("Invalid token issue time.");
  if (!Number.isInteger(lifetime) || lifetime < TOKEN_LIFETIME_MIN_SECONDS || lifetime > TOKEN_LIFETIME_MAX_SECONDS) {
    throw new TypeError("Access-token lifetime must be between 5 and 10 minutes.");
  }
  if (!issuer || !audience) throw new TypeError("Token issuer and audience are required.");

  const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload: AccessTokenClaims = {
    sub: userId,
    iss: issuer,
    aud: audience,
    iat: nowSeconds,
    exp: nowSeconds + lifetime,
    jti: randomUUID(),
  };
  const body = encode(JSON.stringify(payload));
  const signingInput = header + "." + body;
  return signingInput + "." + signature(signingInput, secret);
}

export function verifyAccessToken(
  token: unknown,
  secret: string,
  options: { now?: Date; issuer?: string; audience?: string } = {},
): AccessTokenClaims | null {
  try {
    if (typeof token !== "string" || token.length > 4096) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [encodedHeader, encodedPayload, suppliedSignature] = parts;
    const header = decodeJson(encodedHeader) as Record<string, unknown>;
    if (header.alg !== "HS256" || header.typ !== "JWT") return null;
    const expected = Buffer.from(signature(encodedHeader + "." + encodedPayload, secret), "base64url");
    const supplied = Buffer.from(suppliedSignature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;

    const claims = decodeJson(encodedPayload) as Partial<AccessTokenClaims>;
    const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
    if (
      typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 128 ||
      claims.iss !== (options.issuer ?? "city-go-api") ||
      claims.aud !== (options.audience ?? "city-go-clients") ||
      !Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.exp) ||
      typeof claims.iat !== "number" || typeof claims.exp !== "number" ||
      claims.iat > nowSeconds + 60 || claims.exp <= nowSeconds ||
      claims.exp <= claims.iat || claims.exp - claims.iat > TOKEN_LIFETIME_MAX_SECONDS ||
      typeof claims.jti !== "string" || claims.jti.length < 16 || claims.jti.length > 64
    ) return null;
    return claims as AccessTokenClaims;
  } catch {
    return null;
  }
}
