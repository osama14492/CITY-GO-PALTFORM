# CITY GO API contract — draft v1

Base path: `/api/v1`. JSON over HTTPS. All timestamps are ISO-8601 UTC.
Money is integer minor units plus ISO-4217 currency; clients never calculate authoritative totals.

## Identity
- POST /auth/register — create a pending customer account.
- POST /auth/login — issue short-lived access token and rotating refresh token.
- POST /auth/refresh — rotate refresh token; revoke the previous token.
- POST /auth/logout — revoke the current refresh-token family.
- GET /me — current user and effective roles.

## Customer and discovery
- GET /service-areas/available — active service areas only.
- GET /merchants?category=&area=&q= — active merchants in the selected area.
- GET /merchants/:merchantId/catalog — active products and categories.
- GET /me/addresses; POST /me/addresses; PATCH /me/addresses/:id; DELETE /me/addresses/:id.

## Orders
- POST /orders — requires an Idempotency-Key header (16–128 URL-safe characters), scoped to the authenticated actor. The server hashes a canonicalized request body and reserves the actor/key pair transactionally. Reusing the key with a different request hash returns a conflict; an in-flight request returns an in-progress response; a completed request replays its original status/body. Expired-key replacement, reservation, order creation, and completion must be atomic. Server validates merchant, product status, stock/availability, area, price and fees using authoritative catalog records, then snapshots line items. V1 rejects mixed-currency carts.
- GET /me/orders — customer's own orders only.
- GET /orders/:orderId — customer, assigned merchant staff, assigned driver (limited view), or authorized operations staff.
- POST /merchant/orders/:orderId/accept
- POST /merchant/orders/:orderId/reject
- POST /merchant/orders/:orderId/ready
- POST /driver/tasks/:taskId/accept
- POST /driver/tasks/:taskId/picked-up
- POST /driver/tasks/:taskId/delivered

Every state change must use a server-side transition rule, transaction, audit event and append-only status-history record. Clients cannot PATCH order status directly.

## Merchant workspace
- GET /merchant/me
- GET /merchant/orders?status=
- GET /merchant/products
- POST /merchant/products
- PATCH /merchant/products/:productId
- PATCH /merchant/availability

## Driver workspace
- GET /driver/tasks/available
- GET /driver/tasks/active
- POST /driver/availability

## Administration
- GET /admin/overview
- GET /admin/merchants?status=
- POST /admin/merchants/:merchantId/approve
- POST /admin/merchants/:merchantId/suspend
- GET /admin/audit-logs

## Deliberately excluded from v1
- Real payment capture, refunds, payouts and payment webhooks.
- CITY RIDE booking/dispatch.
- CITY EXPRESS parcel booking.
- Live location tracking and background location collection.
- Production SMS/WhatsApp integrations.

These require provider, legal, privacy, security and operating approvals before implementation.


## Idempotency and financial integrity
- Idempotency records are unique by authenticated actor and key, not globally by key. Never accept actor identity from the request body.
- Persist only a SHA-256 hash of the canonical request body; do not store authorization headers, cookies, payment credentials, or raw secrets in the response cache.
- The idempotency reservation, order and item creation, initial status-history entry, audit event, and cached response must commit or roll back together.
- A database unique constraint is the concurrency boundary. Application-level check-then-insert without handling unique conflicts is insufficient.
- Ledger entries are append-only. Corrections use compensating entries; never edit or delete a posted entry. The database role used by the application should not have UPDATE/DELETE privileges on ledger and audit tables.
