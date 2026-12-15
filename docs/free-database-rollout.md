# Free-first PostgreSQL rollout (CITY GO)

## Decision

Use a free PostgreSQL tier for development and controlled integration testing first. Neon Free is the selected candidate; verify current quotas, sleep behavior, compute limits, retention, region availability and terms in the Neon dashboard before relying on it. Free tiers can change and are not an uptime or backup guarantee.

Keep the existing Railway `city-go-web` development service. Do not add a Railway database, paid plan, Redis, bucket or extra replica as part of this free-first setup.

## 1. Create the free database

1. Create a Neon account and a project named `city-go-db`.
2. Select PostgreSQL and a region reasonably close to the existing Railway deployment region (the current web service is in Amsterdam).
3. Copy both the pooled and direct connection strings from Neon. Keep them private; do not paste them into GitHub, issues, chat, screenshots or source files.
4. Start with a single development database. Do not put real customer, merchant, payment or identity data into this environment.

Console: https://console.neon.tech/

## 2. Configure secrets on the existing Railway web service

In Railway, open project `CITY GO` → environment `development` → service `city-go-web` → Variables.

Set these values in Railway's secret/environment variable UI:

| Variable | Required value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string (hostname includes `-pooler`) for normal Railway application traffic |
| `DATABASE_URL_UNPOOLED` | Neon direct/non-pooled connection string (hostname does not include `-pooler`), used by Prisma Migrate |
| `ACCESS_TOKEN_SECRET` | At least 32 cryptographically random bytes; use a unique value for each environment |
| `APP_ORIGINS` | Exact comma-separated HTTPS origins allowed to call authenticated APIs. For the current preview, use `https://city-go-web-development.up.railway.app`; update this if the domain changes |
| `MFA_ENCRYPTION_KEY` | Base64 encoding of exactly 32 random bytes; required for TOTP enrollment/verification |

Generate secrets on a trusted device, for example:

```bash
openssl rand -hex 32
openssl rand -base64 32
```

Use the first output for `ACCESS_TOKEN_SECRET` and the second for `MFA_ENCRYPTION_KEY`. Do not reuse them. The base64 key must decode to exactly 32 bytes.

Do not set `CITYGO_DELIVERY_FEE_MINOR` yet. Delivery orders must remain blocked until the business delivery-fee policy is approved and entered as integer minor units. Do not invent a fee.

Do not expose database credentials in `NEXT_PUBLIC_*` variables. Do not add real values to `.env.example`.

## 3. Apply migrations only to the new empty development database

The repository has a baseline plus additive migrations in `backend/prisma/migrations`. CI has already applied the complete migration history to disposable PostgreSQL 16 and run the database-backed integration tests.

Before using the new Neon database:

1. Confirm it is a new, empty development database.
2. Use the repository's current `main` commit and Node.js 20. Confirm the PR containing the `directUrl` Prisma datasource setting has been merged before running the migration commands.
3. Run `npm install` and `npx prisma generate --schema backend/prisma/schema.prisma`.
4. Set `DATABASE_URL` to the pooled Neon connection string and `DATABASE_URL_UNPOOLED` to the direct Neon connection string in the local environment. Prisma uses the direct URL for migrations; the app uses the pooled URL for runtime queries. Then run:

```bash
npx prisma migrate deploy --schema backend/prisma/schema.prisma
npm run db:seed
```

5. Verify `npx prisma migrate status --schema backend/prisma/schema.prisma` reports all migrations applied.
6. Never run `prisma db push` against a shared or production database. Never mark a baseline as applied without independently comparing the complete schema.

If the Neon project contains any existing data or schema objects, stop and reconcile first; do not run the fresh-database sequence blindly.

## 4. Smoke tests

After the Railway deployment has restarted with the variables:

- `GET /api/health` should return HTTP 200 and report database `connected`.
- Before database connection, the endpoint intentionally returns HTTP 503 with `not_ready`.
- Test login only with test accounts in the development database.
- Verify refresh rotation, logout, rate limits, CSRF/origin rejection, role scoping, MFA enrollment/confirmation and driver/order transaction paths.
- Confirm the public catalog returns only active products and no test/private data.
- Keep public registration and contact recovery disabled until a verified email/SMS provider is configured and tested.

The current `/workspace` screens remain demo UI until explicitly wired to the API. API implementation does not mean the demo interface is already using real records.

## 5. Free-tier operational limits

- Monitor provider usage and suspend unnecessary test workloads.
- Expect free-tier compute to sleep or have usage quotas; cold starts and temporary unavailability are possible.
- Do not promise production-grade uptime, point-in-time recovery, high availability or guaranteed backup retention on a free plan.
- Export and test restoration of development data before any destructive schema work.
- Do not store payment card data. No payment provider or live settlement flow is connected.

## 6. What remains before production

- A separate production database and approved paid/managed reliability plan if the business requires it.
- Tested backup and restore, monitoring and alerting.
- Verified secrets, HTTPS origins, trusted proxy/IP behavior and security review.
- Email/SMS provider integration for account verification and password recovery.
- MFA disable/reset and lost-device recovery.
- Payment provider onboarding, signed webhooks and reconciliation.
- Delivery-fee and service-area operating policies.
- Legal, tax, merchant, courier and transport launch approvals.
- Replace demo workspace UI with authenticated API-backed screens and test complete customer → merchant → driver journeys.

This guide is a controlled development rollout, not a declaration that CITY GO is production-ready.
