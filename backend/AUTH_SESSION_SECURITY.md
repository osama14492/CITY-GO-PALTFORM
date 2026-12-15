# CITY GO authentication and session security contract

Status: customer login, refresh, logout, and TOTP MFA enrollment/verification routes are implemented. Account verification and password recovery services are implemented internally, but public delivery endpoints remain disabled until providers and production database migrations are configured.

## Token rules

- Authenticate credentials only on the server over HTTPS.
- Store password hashes produced by a maintained password-hashing algorithm (Argon2id preferred); never store plaintext passwords.
- Issue short-lived access tokens (target 5–10 minutes) and opaque, cryptographically random refresh tokens.
- Generate opaque refresh tokens from 32 cryptographically secure random bytes; store only their SHA-256 hash in `RefreshToken.tokenHash`. The raw token is returned once to the cookie layer and is never persisted.
- Keep refresh tokens in Secure, HttpOnly, SameSite cookies for browser clients. Do not put tokens in localStorage, URLs, logs, analytics, or error messages.
- Refresh-token rotation must be one database transaction: verify the presented token hash, confirm it is unexpired and unconsumed and its family is not revoked, mark it consumed, and insert the replacement hash in the same family.
- If a consumed refresh token is presented again, revoke every token in that family and require a fresh login. This is replay detection.
- Logout revokes the current token family. Password reset and account suspension revoke all active families for that user.
- Use generic login errors to avoid account enumeration; rate-limit by account identifier and IP, with progressive delay and monitoring.
- Never trust roles, merchant IDs, driver IDs, MFA flags, or user IDs supplied in a request body. Load them from the verified session and database on each request.
- Privileged finance and operations actions require a recently verified MFA challenge, not merely a client-supplied boolean.

## Account lifecycle

- New customer accounts remain PENDING until the chosen verification process succeeds.
- Suspended or closed accounts cannot refresh sessions.
- Merchant membership and driver assignment are loaded from active database relations; a role alone does not grant access to every tenant.
- Password recovery service consumes a one-time verified-contact challenge, replaces the password hash, revokes all refresh-token sessions, and audits the action in one Serializable transaction. Public recovery HTTP routes remain disabled until a delivery provider is configured.
- Password changes, role changes, merchant membership changes, and MFA changes must be audited and revoke sessions where appropriate.

## Database rollout

The Prisma schema now contains `RefreshToken`, which stores hashes and revocation/rotation metadata. This is a schema change only. No migration has been applied and no production database has been created or modified. Before enabling auth, generate and review a migration in a controlled environment, back up existing data, apply it to a non-production database, and test rotation, replay detection, logout, suspension, and recovery.

## Launch blockers

Authentication must not be considered production-ready until reviewed baseline and additive migrations are applied to staging, provider delivery is configured and tested, PostgreSQL integration tests pass, MFA enrollment/recovery and monitoring are implemented, and the trusted reverse-proxy configuration is verified.

## Multi-factor authentication

- TOTP uses RFC 6238, SHA-1, six digits and a 30-second period.
- Encrypt TOTP seeds at rest with AES-256-GCM using `MFA_ENCRYPTION_KEY` (base64, exactly 32 random bytes). Store this key only in the deployment secret manager.
- Store recovery-code hashes only; reveal each recovery code once and consume it atomically.
- Enforce persistent rate limits on enrollment confirmation and step-up verification. Claim TOTP time steps atomically to prevent replay.
- The request actor accepts a signed, user-bound 15-minute MFA proof only while the credential remains enabled in PostgreSQL. Login and refresh clear stale proofs; logout clears the proof with the session.
- MFA disable/reset and lost-device recovery are not implemented. Use an audited manual identity-verification process until that workflow exists.

