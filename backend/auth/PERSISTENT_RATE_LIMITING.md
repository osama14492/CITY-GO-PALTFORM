# Persistent authentication rate limiting

## Storage and concurrency

- Authentication attempts are counted in PostgreSQL, not process memory.
- Each bucket key is SHA-256 hashed before persistence; raw IP addresses and account identifiers are not stored.
- An atomic `INSERT ... ON CONFLICT DO UPDATE` is the concurrency boundary across multiple app replicas.
- Login callers should consume both an IP bucket and an IP + normalized-identifier bucket.
- Registration callers should consume an IP bucket.
- If the table is missing or PostgreSQL is unavailable, the rate-limit helper fails closed. A route must return a temporary-unavailable response and must not continue with authentication.

## Defaults for the HTTP boundary

- Login: 5 attempts per 15-minute window per IP + identifier; 10 per 15-minute window per IP.
- Registration: 5 requests per hour per IP.
- Refresh: 20 attempts per 15-minute window per IP.
- Return HTTP 429 with Retry-After when a bucket is blocked. Avoid exposing whether an account exists.

## Database setup

The additive SQL is included at `backend/prisma/migrations/20261215070000_auth_rate_limit/migration.sql`, with a PostgreSQL migration lock file. It has **not** been applied to any database. Important: the repository does not yet contain a complete baseline migration for the existing platform tables. This migration is therefore **not a standalone database setup** and must not be applied to a fresh database. First generate and review a full baseline migration for the complete Prisma schema, then sequence this additive migration after it. Apply migrations only in a dedicated non-production database after the database service and backup/restore process have been approved.

Seed required role records after migrations with:

```bash
npm run db:seed
```

The seed is idempotent and creates the seven application roles required by registration and authorization.

## Operational safeguards

- Expired buckets may be removed by a scheduled maintenance job after confirming retention requirements.
- Do not log raw identifiers, passwords, access tokens, refresh tokens, cookies, or rate-limit scope strings.
- This helper does not itself enable public endpoints. Each HTTP route must apply the appropriate IP and identifier buckets and must still enforce origin/CSRF controls.
