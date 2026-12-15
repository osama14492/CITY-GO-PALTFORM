# Customer authentication and session services

Status: server-side services and security helpers are implemented. Public HTTP routes are intentionally not enabled yet.

## Registration

- Accepts a normalized Egyptian mobile number and/or normalized email address.
- Requires a display name and a 12–128 character password.
- Creates a CUSTOMER user in PENDING status with a customer profile and an audit event, in one serializable transaction.
- Duplicate email/phone responses are deliberately generic.
- PENDING accounts cannot authenticate or receive sessions. Activation requires a future verified email/SMS challenge.

## Passwords and credential checks

- Passwords are hashed with Node.js scrypt (N=32768, r=8, p=1, 64-byte key, random 32-byte salt).
- Hash records include fixed, validated parameters and base64url salt/key; plaintext is never persisted.
- Credential checks return generic invalid-credentials responses and perform a dummy KDF for malformed/unknown identities.
- Only ACTIVE users can authenticate.
- Add IP/account rate limiting and abuse monitoring at the HTTP boundary before enabling public login.

## Sessions

- Access tokens are signed and expire in 10 minutes.
- Refresh tokens are 32 random bytes; only SHA-256 hashes are persisted, with a 30-day lifetime.
- Refresh rotation consumes the old token and creates its replacement in one serializable transaction.
- Reuse of a consumed token revokes its entire family.
- Logout revokes the token family.
- User status is rechecked before issuing or rotating sessions.

## Browser cookie and CSRF policy

- Access and refresh cookies are Secure, HttpOnly, SameSite=Lax and Path=/.
- CSRF token is a separate random cookie, compared against a request header in constant time.
- Mutating browser requests must also pass exact HTTPS Origin allow-list validation.
- Cookie values are URL encoded; logout clears all three cookies.

## Not yet enabled

No route currently invokes these services. Before enabling endpoints:
1. Integrate email/SMS verification and a controlled account-activation workflow.
2. Add persistent distributed rate limiting for login, registration, refresh and recovery.
3. Add CSRF + Origin checks to every state-changing cookie-authenticated route.
4. Add MFA enrollment, challenge, recovery and recent-authentication enforcement for privileged roles.
5. Add integration tests against PostgreSQL for concurrent refresh rotation, replay-family revocation and logout.
6. Apply and review a Prisma migration in a non-production environment.
7. Configure ACCESS_TOKEN_SECRET and DATABASE_URL in the deployment secret manager only.

No real customer can register, log in, or submit orders through these service files alone.
