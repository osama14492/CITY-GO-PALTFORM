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
- `apps/customer-web` — customer-facing web experience (initial MVP)
- `apps/merchant` — merchant workspace (planned)
- `apps/driver` — courier/driver workspace (planned)
- `apps/admin` — central operations dashboard (planned)
- `backend/api` — API service (planned)
- `packages` — shared contracts, UI and translations
- `docs` — product, architecture and delivery documentation

## Current implementation
The root Next.js application is the first responsive customer-web prototype. Product listings, navigation and language switching are demo UI only. No real orders, payments, maps, accounts or customer data are connected.

## Run locally
Requirements: Node.js 20.9+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment
Copy `.env.example` to `.env.local` only when integrating approved services. Never commit secrets.

## Safety and launch gates
- Do not enable live payments until a payment provider account, merchant agreement, webhook verification and reconciliation are implemented.
- Do not launch CITY RIDE or regulated transport/courier activities until the required Egyptian approvals and operating model are confirmed by counsel and the relevant authorities.
- Keep production credentials out of source control.
- Use separate development, staging and production environments.
- Financial events must be immutable/auditable; payment and order endpoints must be idempotent.
- Backups must have tested restore procedures.

## Deployment
A Railway project named CITY GO already exists in the connected workspace. This repository has not been linked to a Railway service and no service/database has been provisioned. Link the repository only after reviewing the deployment plan and expected costs.
