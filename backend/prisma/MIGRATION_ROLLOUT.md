# PostgreSQL migration rollout

## Migration order

A fresh database must receive the complete migration history in timestamp order:

1. `20261215060000_baseline` — original application tables, enums, indexes, and foreign keys.
2. `20261215070000_auth_rate_limit` — persistent authentication rate-limit buckets.
3. `20261215090000_account_verification` — verified contact timestamps and one-time verification challenges.
4. `20261215100000_password_reset_challenge` — one-time password recovery challenges.
5. `20261215110000_support_cases` — support-case records and assignment relations.
6. `20261215120000_mfa_totp` — MFA credentials and single-use recovery-code records.
7. `20261215130000_driver_task_acceptance` — driver task acceptance timestamp and supporting schema changes.

The migration directory is the source of truth. Keep this list synchronized whenever a migration is added. The baseline deliberately excludes objects owned by later additive migrations. Do not cherry-pick an additive migration onto an empty database without the baseline.

## CI validation

CI provisions an ephemeral PostgreSQL 16 service, runs `prisma migrate deploy` against the complete migration history, seeds the seven system roles, and executes database-backed contact-verification and password-recovery tests. This checks actual PostgreSQL DDL and transaction behavior rather than relying only on Prisma schema validation.

## Production rollout safeguards

- This repository's CI database is disposable and contains test-only data.
- No production database is provisioned or modified by CI.
- Before production rollout, take and verify a restorable backup, apply the exact reviewed migration set to staging, run application smoke tests, and rehearse rollback/restore.
- Do not use `prisma db push` as a production migration substitute.
- Do not mark an existing database as having applied the baseline unless its schema has been independently compared and reconciled with every baseline object.
- Existing data must be preserved; migrations in this sequence are additive and do not drop or truncate application data.
