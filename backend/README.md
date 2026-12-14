# Backend foundation

This folder contains the initial backend contract and database model for CITY GO.

## Current contents
- `prisma/schema.prisma`: PostgreSQL data model draft.
- `API_CONTRACT.md`: versioned REST endpoint contract.
- `RBAC.md`: deny-by-default role and tenant authorization matrix.

## Status
This is a source foundation, not a running API. No database has been provisioned, no migration has been applied, and no user accounts or live orders exist yet. The schema must be reviewed and validated with the selected Prisma version before migration.

## Safety and launch gates
- Never commit `.env`, credentials, private keys, tokens or real customer data.
- Use separate development, staging and production secrets.
- Do not expose this public repository to production data.
- Keep payments, payouts, CITY RIDE and CITY EXPRESS disabled until providers, permits, insurance, contracts and compliance are approved.
- Financial entries and order status history are append-only; corrections use reversal entries.
- Validate authorization and tenant ownership on the server for every resource.
