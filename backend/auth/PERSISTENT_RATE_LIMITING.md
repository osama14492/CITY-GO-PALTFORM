# Persistent authentication rate limiting

## Storage and concurrency
- Authentication attempts are counted in PostgreSQL, not process memory.
- Each bucket key is SHA-256 hashed before persistence; raw IP addresses and account identifiers are not stored.
- An atomic `INSERT ... ON CONFLICT DO UPDATE` is the concurrency boundary across multiple app replicas.
- Login callers should consume both an IP bucket and an IP + normalized-identifier bucket.
- Registration callers should consume an IP bucket.
- If the table is missing or PostgreSQL is unavailable, the rate-limit helper fails closed. A route must return a temporary-unavailable response and must not continue with authentication.

## Defaults for the HTTP boundary
- Login: 5 attempts per 15-minute window per IP + identifier; the route also consumes an IP bucket.
- Registration: 5 requests per hour per IP where a registration endpoint is enabled.
- Refresh: 20 attempts per 15-minute window per IP where a refresh endpoint is enabled.
- Return HTTP 429 with Retry-After when a bucket is blocked. Avoid exposing whether an account exists.

## Database setup
The complete fresh-database migration history begins with `20261215060000_baseline`, followed by the additive migrations in timestamp order. The baseline creates the original platform tables; subsequent migrations add persistent auth rate limits, contact verification, password reset, support cases, TOTP MFA, and driver task acceptance.

A fresh database must receive the entire ordered history using `prisma migrate deploy`. Do not apply an additive migration alone and do not use `prisma db push` as a production substitute. The authoritative migration list is maintained in `backend/prisma/MIGRATION_ROLLOUT.md`.

After migrations, seed the seven system roles:

```bash
npm run db:seed
```

The seed is idempotent. CI validates the complete migration history against a disposable PostgreSQL 16 instance; this does not mean a production database has been provisioned or migrated.

## Operational safeguards
- Expired buckets may be removed by a scheduled maintenance job after confirming retention requirements.
- Do not log raw identifiers, passwords, access tokens, refresh tokens, cookies, or rate-limit scope strings.
- This helper does not itself enable public endpoints. Each HTTP route must apply the appropriate IP and identifier buckets and must still enforce origin/CSRF controls.
