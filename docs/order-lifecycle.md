# CITY GO order lifecycle and invariants

This is the server-side lifecycle contract for the first food/merchant-order pilot. The UI must never be treated as the authority for a state transition.

## Allowed transitions

| Current state | Next state | Authorized actor |
|---|---|---|
| PENDING_MERCHANT | ACCEPTED | Merchant member for that merchant |
| PENDING_MERCHANT | REJECTED | Merchant member for that merchant |
| PENDING_MERCHANT | CANCELLED | Customer (only before merchant acceptance) or authorized operations admin |
| ACCEPTED | PREPARING | Merchant member for that merchant |
| ACCEPTED | CANCELLED | Authorized operations admin; customer cancellation follows a separately configured policy |
| PREPARING | READY_FOR_PICKUP | Merchant member for that merchant |
| READY_FOR_PICKUP | ASSIGNED | Dispatch service or authorized operations admin |
| ASSIGNED | PICKED_UP | Driver assigned to this task |
| PICKED_UP | DELIVERED | Driver assigned to this task, with proof-of-delivery policy |
| Any non-terminal state | CANCELLED | Authorized operations admin with reason and audit event |

REJECTED, DELIVERED and CANCELLED are terminal for this first version. Reopening a terminal order is not supported; create a replacement order and link it operationally if needed.

## Invariants
1. Every order belongs to exactly one customer and one merchant.
2. The server re-reads current product prices and availability during checkout; submitted client totals are ignored.
3. Each order item stores a product-name and price snapshot so later catalog edits do not rewrite history.
4. A unique idempotency key prevents duplicate order creation on retries. The same key with a different request body must return a conflict.
5. Order creation, item snapshots, initial history row and audit event are committed in one database transaction.
6. Each transition checks the current state and actor's resource scope inside a transaction, then writes history and audit records.
7. Currency is explicit on the order. Do not combine currencies in one order.
8. Money uses integer minor units. Never use floating-point arithmetic for prices or totals.
9. A driver may only update a task assigned to that driver's authenticated profile.
10. The server calculates service-area eligibility and delivery fees. Client-provided coordinates or fee estimates are untrusted inputs.

## Cancellation and refunds
Cancellation is an order operation, not a deletion. Preserve the order and history. Refunds and payment capture are not enabled by this schema contract; implement them only after a payment provider and legal/accounting workflow are approved.

## Pilot scope
Start with a small, manually configured delivery area in Hurghada and a controlled merchant cohort. CITY RIDE and CITY EXPRESS use separate legal and operational gates and are not part of this lifecycle.
