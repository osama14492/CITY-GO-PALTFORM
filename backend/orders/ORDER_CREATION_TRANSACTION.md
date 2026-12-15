# Transactional order creation

The createOrder service is the only approved application service for creating a customer order. It is intentionally not exposed through an HTTP route yet.

- The actor must come from a verified, active server-side session and must hold CUSTOMER plus order:create:self.
- The customer is reloaded as an active user; the merchant must be active.
- Delivery addresses are loaded by both address ID and customer ID. A customer cannot submit another user's address.
- Delivery requires saved latitude and longitude; delivery is rejected if coordinates are missing. The injected resolver must perform the actual point-in-boundary check and server-side fee calculation.
- Product IDs, names, status, currency and prices are loaded from the database. Prices are integer minor units. Mixed currencies are rejected by the pricing domain rule.
- The existing Product schema has no inventory/stock quantity. The service can verify ACTIVE status but cannot promise stock reservation until inventory is modelled.
- Delivery is disabled unless an injected delivery resolver exists. That resolver must verify the address point against an active ServiceArea boundary and calculate the fee from server policy. The service independently verifies that the returned area is active and matches the address city. It never trusts client fees.
- Discounts are fixed to zero until a server-side promotion/discount policy is implemented; no client discount is accepted.
- The actor-scoped idempotency row, order, item snapshots, initial history, audit event and cached 201 response commit in one Serializable transaction.
- A duplicate on the actor+idempotency-key constraint is resolved by replaying the committed response, reporting a key conflict, or reporting an active request. Unrelated unique-constraint violations are rethrown instead of being mislabeled as idempotency conflicts.
- Serializable transaction conflicts return `TRANSACTION_RETRY_REQUIRED` unless a committed idempotency record proves replay, conflict, or in-progress state. Clients retry with the same key.
- Order item names/prices are snapshots. The initial status is PENDING_MERCHANT.
- No payment capture, driver assignment, stock deduction, database migration, or live HTTP route is enabled by this service.
