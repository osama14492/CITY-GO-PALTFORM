# CITY GO access-token and request-identity foundation

Status: implemented and tested as reusable server-side primitives. Login, token issuance endpoints, refresh rotation endpoints, cookie-setting routes, CSRF protections and MFA enrollment/challenge are not enabled yet.

## Access token

- HS256 signed JWT with a secret of at least 32 UTF-8 bytes.
- Fixed issuer and audience (city-go-api, city-go-clients by default).
- Lifetime is restricted to 5–10 minutes.
- Required claims: subject, issuer, audience, issued-at, expiry and random token ID.
- Signature comparison is constant-time; malformed, expired, future-issued, wrong-audience, wrong-issuer and overlong tokens are rejected.
- Configure ACCESS_TOKEN_SECRET only in the deployment secret manager. Never commit it or expose it to browser bundles.

## Request identity

resolveRequestActor reads only the citygo_access cookie, rejects duplicate cookie names, verifies the signature and then reloads the active user, role codes, merchant memberships and driver profile from PostgreSQL.

- Suspended, pending or missing users are rejected.
- Unknown role codes are rejected rather than silently granted partial access.
- Only memberships whose merchant is ACTIVE are included.
- Suspended driver profiles are not attached to the actor.
- Roles, tenant IDs, driver IDs and MFA state are never accepted from token claims.
- MFA remains false until a dedicated server-side challenge flow is implemented.
- Database errors fail closed.

## Required integration gates

Before any protected business endpoint uses this module:
1. Implement credential verification with Argon2id and generic login errors.
2. Implement email/phone verification and account activation.
3. Issue the access cookie with HttpOnly, Secure, SameSite=Lax (or stricter), Path=/, and a 5–10 minute Max-Age.
4. Implement CSRF protection for state-changing cookie-authenticated requests.
5. Implement transactional refresh rotation, replay-family revocation and logout.
6. Add rate limiting, monitoring, MFA enrollment/recovery and integration tests.
7. Apply a reviewed Prisma migration to a non-production database before production rollout.

No user can log in or place a real order through these helpers alone.
