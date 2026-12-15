import { randomBytes, scrypt as scryptCallback, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 1 << 15;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 32;
const MAXMEM = 64 * 1024 * 1024;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, {
      N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: MAXMEM,
    }, (error, key) => error ? reject(error) : resolve(key as Buffer));
  });
}

function encodeHash(salt: Buffer, key: Buffer): string {
  return ["scrypt", SCRYPT_N, SCRYPT_R, SCRYPT_P,
    salt.toString("base64url"), key.toString("base64url")].join("$");
}

// One process-local dummy hash makes unknown-account login attempts perform
// the same expensive KDF operation as a normal password verification.
const DUMMY_SALT = Buffer.from("CITY-GO-login-dummy-salt-v1");
const DUMMY_HASH = encodeHash(DUMMY_SALT, scryptSync(
  "not-a-real-user-password", DUMMY_SALT, KEY_LENGTH,
  { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: MAXMEM },
));

export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length < 12 || password.length > 128 ||
      Buffer.byteLength(password, "utf8") > 512) {
    throw new TypeError("Password does not meet the password policy.");
  }
  const salt = randomBytes(SALT_LENGTH);
  return encodeHash(salt, await derive(password, salt));
}

export async function verifyPassword(password: unknown, encodedHash: unknown): Promise<boolean> {
  const candidate = typeof password === "string" && Buffer.byteLength(password, "utf8") <= 512
    ? password
    : "";
  const encoded = typeof encodedHash === "string" ? encodedHash : DUMMY_HASH;
  const parts = encoded.split("$");
  let salt = DUMMY_SALT;
  let expected = Buffer.from(DUMMY_HASH.split("$")[5], "base64url");
  let validFormat = false;

  if (parts.length === 6 && parts[0] === "scrypt" &&
      parts[1] === String(SCRYPT_N) && parts[2] === String(SCRYPT_R) &&
      parts[3] === String(SCRYPT_P)) {
    try {
      const parsedSalt = Buffer.from(parts[4], "base64url");
      const parsedKey = Buffer.from(parts[5], "base64url");
      if (parsedSalt.length === SALT_LENGTH && parsedKey.length === KEY_LENGTH &&
          parsedSalt.toString("base64url") === parts[4] &&
          parsedKey.toString("base64url") === parts[5]) {
        salt = parsedSalt;
        expected = parsedKey;
        validFormat = true;
      }
    } catch {
      validFormat = false;
    }
  }

  const actual = await derive(candidate, salt);
  const matches = actual.length === expected.length && timingSafeEqual(actual, expected);
  return validFormat && typeof password === "string" && matches;
}
