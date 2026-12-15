# CITY GO — YOUR CITY. ONE APP.

CITY GO is a city-services platform starting in Hurghada, Red Sea, Egypt.

## Product modules
- CITY FOOD — restaurant and café ordering
- CITY MART — groceries and daily essentials
- CITY SHOP — local retail
- CITY EXPRESS — parcels and documents (subject to applicable approvals)
- CITY RIDE — ride booking (separate licensing workstream required)
- CITY PLUS — memberships, rewards and offers

## Repository structure
- `app/` — Next.js App Router pages and API route handlers
- `backend/` — Prisma schema, migrations, auth, order and domain services
- `lib/` — shared server-side utilities, including Prisma client
- `docs/` — product, architecture, security and delivery documentation

## Current implementation
The root Next.js application includes a responsive customer-web prototype and a demo workspace for customer, merchant, driver and admin roles. The backend includes a PostgreSQL/Prisma schema, ordered migrations, authentication/session foundations, merchant catalog APIs and order/driver workflow APIs.

The workspace screens still use demo data and are not yet connected to these APIs. No production database, real customer records, payment provider, SMS/email delivery provider, push notifications or live dispatch operations are connected.

## Run locally
Requirements: Node.js 20.9+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment
Copy `.env.example` to `.env.local` only for local development. Real secrets belong in the deployment secret manager and must never be committed.

See [free-first PostgreSQL rollout](docs/free-database-rollout.md) for the development database setup and safeguards.

## Safety and launch gates
- Do not enable live payments until a payment provider account, merchant agreement, webhook verification and reconciliation are implemented.
- Do not launch CITY RIDE or regulated transport/courier activities until the required Egyptian approvals and operating model are confirmed by counsel and the relevant authorities.
- Keep production credentials out of source control.
- Use separate development, staging and production environments.
- Financial events must be immutable/auditable; payment and order endpoints must be idempotent.
- Backups must have tested restore procedures.

## Deployment
The existing Railway project `CITY GO` contains the development service `city-go-web`. Its preview is a prototype and the API foundation fails closed when required database/secrets are absent. No Railway PostgreSQL resource has been provisioned. The free-first database candidate is Neon; do not create paid infrastructure without an explicit cost review.
