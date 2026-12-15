# Merchant and driver workspace APIs

All routes require a valid server-issued access session. Identity, roles, merchant memberships, granular merchant permissions and driver profile IDs are reloaded from PostgreSQL for each request. Responses are non-cacheable.

## Merchant
- GET /api/v1/merchant/me — active merchant memberships for the signed-in merchant owner/staff, including persisted member role, effective permissions and catalog/order counts.
- GET /api/v1/merchant/orders?merchantId=:id&page=1&pageSize=20&status=:status — paginated orders for one active merchant. Requires that merchant's `orders:read` permission. Monetary BigInt fields are serialized as decimal strings. Customer delivery details are returned only inside the authorized merchant scope.

## Driver
- GET /api/v1/driver/me — the signed-in driver's profile and availability status.
- GET /api/v1/driver/tasks?status=ASSIGNED|ACCEPTED|PICKED_UP — only tasks assigned to the authenticated driver's database profile. Defaults to all active task states and is capped at 50 records. Delivery contact/address details are returned only for the assigned driver's tasks.

These are read APIs. Driver availability changes, task acceptance, pickup and delivery remain disabled until the corresponding transactional state-change services and audit/dispatch policies are connected. No endpoint permits clients to submit user IDs, driver IDs, merchant IDs as identity claims, or order totals.

## Customer order creation

- POST /api/v1/orders — authenticated customer session, trusted Origin, CSRF token, persistent IP/user rate limits and required `Idempotency-Key`.
- The server loads merchant/products/prices and customer-owned address from PostgreSQL. The client cannot submit authoritative prices, fees, discounts or customer identity.
- Pickup orders can be created when the merchant and products are active.
- Delivery uses active service-area GeoJSON and requires exactly one matching area. The server fee is read from `CITYGO_DELIVERY_FEE_MINOR` (integer minor units); if unset/invalid, delivery fails closed. Configure this variable only after approving the launch delivery-fee policy.
- Order, item snapshots, initial status history, audit event and idempotency replay response are committed in one Serializable transaction.

## Customer order history

- GET /api/v1/me/orders?page=1&pageSize=20&status=:status — returns only orders whose customerId matches the authenticated actor. Includes item price snapshots, status history, merchant and the customer's own delivery address. BigInt monetary values are decimal strings; page size is capped at 50.
