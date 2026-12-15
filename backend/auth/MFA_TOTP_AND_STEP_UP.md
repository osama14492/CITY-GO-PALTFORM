# Multi-factor authentication (TOTP)

This implementation supports authenticator apps using RFC 6238 TOTP (SHA-1, six digits, 30-second period).

## Setup
- Set `MFA_ENCRYPTION_KEY` to base64 encoding of exactly 32 random bytes. Keep it in the secret manager; never commit it.
- Set the existing `ACCESS_TOKEN_SECRET` to at least 32 bytes as already required.
- Run migrations in order, including `20261215120000_mfa_totp`, only after a staging rehearsal and verified backup.

## API
- `POST /api/v1/auth/mfa/enroll`: authenticated + CSRF protected; returns a one-time TOTP secret and otpauth URI. Add it to an authenticator app.
- `POST /api/v1/auth/mfa/confirm`: submit the first six-digit code; enables MFA, returns ten recovery codes once, and issues a 15-minute HttpOnly step-up proof.
- `POST /api/v1/auth/mfa/verify`: verifies a TOTP or one unused recovery code and issues a 15-minute HttpOnly step-up proof.

All endpoints require an allow-listed HTTPS origin, CSRF validation, trusted proxy IP and persistent database-backed rate limiting. Recovery codes are hashed and consumed once. TOTP steps are atomically claimed to prevent replay.

## Security boundaries
- TOTP secrets are encrypted at rest using AES-256-GCM; only ciphertext is stored.
- Step-up proof is signed, bound to the user and expires after 15 minutes. The request actor accepts it only while the user's MFA credential remains enabled in the database.
- Login/refresh clears stale step-up proof. Logout clears all session and MFA cookies.
- The current implementation does not provide MFA disable/reset or admin recovery workflow. Do not claim those are available. Lost-device recovery requires a separate audited identity-verification process.
