# CITY GO API contract — draft v1

Base path: `/api/v1`. JSON over HTTPS. All timestamps are ISO-8601 UTC.
Money is integer minor units plus ISO-4217 currency; clients never calculate authoritative totals.

## Identity
- POST /auth/register — create a pending customer account.
- POST /auth/login — issue short-lived access token and rotating refresh token.
- POST /auth/refresh — rotate refresh token; revoke the previous token.
- POST /auth/logout — revoke the current refresh-token family.
- GET /me — current user profile, verified-contact flags, effective roles, active merchant memberships, driver profile status, and MFA enabled flag.
- PATCH /me — update display name only; email/phone changes remain blocked until a verified contact-change challenge is implemented. Requires CSRF and self-profile permission; operations/finance admins also require a valid MFA step-up proof.
- GET /me/addresses — list the authenticated customer's addresses.
- POST /me/addresses — create an address owned by the authenticated customer; normalizes Egyptian phone numbers and validates optional coordinate pairs.
- PATCH /me/addresses/:addressId — update an owned address only.
- DELETE /me/addresses/:addressId — delete an owned address only when no order references it; uses a serializable transaction.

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

Every state change must use the transactional transition service. It loads the current order and assigned driver, verifies the actor scope and permission, validates the state transition, then performs a compare-and-set update inside a Serializable transaction. The status-history record and audit event are committed in the same transaction. A stale concurrent transition returns a conflict; clients cannot PATCH order status directly.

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


## Transactional order transition service
The server-side `transitionOrder` service is the only approved path for order-state changes. It derives the transition actor from verified session context plus database-loaded order ownership/assignment, requires MFA for operations overrides, and checks the specific permission. A compare-and-set update guards against concurrent state changes. History and audit writes share the same Serializable transaction, so a failed write rolls back the status change. No public route is enabled by this module yet.


## Account profile and address API implementation notes

- Profile reads are available to every active authenticated role. Responses never include password hashes, access/refresh tokens, MFA secrets, or recovery codes.
- Profile writes are self-scoped and audited. Only `displayName` is currently mutable; email and phone remain immutable until the verified contact-change flow is implemented.
- Customer address queries always include the authenticated `userId`; request bodies cannot select an owner.
- Address mutations require an allow-listed HTTPS origin, double-submit CSRF validation, persistent rate limits, and audit records.
- Address deletion is rejected while any order references the address, and the check/delete runs at Serializable isolation.
- These endpoints require the existing baseline and additive auth-rate-limit migrations. They do not provision a database or enable production registration/contact verification.
