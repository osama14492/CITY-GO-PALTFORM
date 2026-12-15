# Authentication HTTP endpoints

Implemented server-side Node.js routes:

- `POST /api/v1/auth/login`: verifies credentials, applies PostgreSQL-backed IP and IP+identifier limits, then issues Secure HttpOnly access/refresh cookies and a readable CSRF cookie.
- `POST /api/v1/auth/refresh`: requires exact allow-listed HTTPS Origin and double-submit CSRF token, rate-limits by IP, rotates the refresh token transactionally, and rotates the CSRF token.
- `POST /api/v1/auth/logout`: requires exact allow-listed HTTPS Origin and CSRF token, revokes the refresh-token family, and clears all session cookies.

## Required environment

- `ACCESS_TOKEN_SECRET`: at least 32 random bytes; server-only.
- `APP_ORIGINS`: comma-separated exact HTTPS origins, e.g. `https://app.example.com,https://admin.example.com`.
- `DATABASE_URL`: PostgreSQL connection string after a reviewed full baseline migration and the additive rate-limit migration have been applied.

Never add these values to Git or expose them with a `NEXT_PUBLIC_` prefix.

## Proxy and rate-limit requirements

The app must run behind a trusted reverse proxy that overwrites `X-Forwarded-For`. The login and refresh routes fail closed if a valid client IP cannot be resolved. Do not expose the app directly with client-controlled forwarded headers. Rate-limit keys are hashed before persistence.

## Deliberately not enabled

- Registration endpoint is withheld because no email/SMS verification delivery and activation flow exists yet. New users remain PENDING and cannot log in.
- Password recovery is implemented as an internal service only; public request/consume routes remain withheld until a verified email/SMS delivery provider and enumeration-resistant HTTP boundary are configured.
- Contact verification and activation are implemented as internal services only; public delivery routes remain withheld until a provider is configured.
- Password change while authenticated, MFA, and merchant/driver onboarding remain unavailable.
- No migration has been applied; no live database is provisioned.
- These routes are not a production launch approval. Complete baseline migration, staging DB integration tests, email/phone verification, observability, proxy validation, and security review first.
