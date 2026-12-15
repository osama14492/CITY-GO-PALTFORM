# CITY GO persistence safety notes

## Idempotency lifecycle
1. Authenticate the actor and validate the idempotency key.
2. Canonicalize the validated request and calculate a SHA-256 request hash on the server.
3. In one database transaction, claim the (actorId, key) pair. The unique constraint is the concurrency guard.
4. If a live record exists, compare hashes: different hash = conflict; PROCESSING = request in progress; COMPLETED = replay the saved status and body.
5. If no record exists or the existing record is expired, reserve it and perform the order write in the same transaction.
6. Persist the initial order status history, audit event, response status/body, and resource ID before commit.
7. Never cache secrets or payment credentials. Apply a bounded retention period and clean up expired records in batches.

An expired record is not permission to execute outside a transaction. Replacement must be atomic; handle unique-key races by re-reading the winning row.

## Ledger and audit integrity
- LedgerEntry is an immutable journal. Refunds and corrections are new compensating entries, not updates to historical rows.
- AuditLog and OrderStatusHistory are append-only from application services.
- Use a dedicated database role with INSERT/SELECT but no UPDATE/DELETE on immutable journal tables. Add database triggers or equivalent controls in a reviewed SQL migration before production.
- Every money movement needs a stable unique reference and currency-specific account. Do not mix currencies in one ledger account.
- Reconcile ledger totals against payment-provider settlement and payout reports before enabling live money movement.

## Rollout boundary
This document and the Prisma schema are design-time changes only. No database has been created, migrated, or modified. The policy module is pure logic; no route or transaction service is enabled yet.
