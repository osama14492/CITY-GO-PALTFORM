# Merchant and driver workspace APIs

All routes require a valid server-issued access session. Identity, roles, merchant memberships, granular merchant permissions and driver profile IDs are reloaded from PostgreSQL for each request. Responses are non-cacheable.

## Merchant
- POST /api/v1/merchant/catalog — creates a product for an active merchant membership with `catalog:manage`. Requires trusted Origin, CSRF, authenticated session and persistent rate limits. New products default to DRAFT; prices are integer minor-unit strings and currency is a three-letter uppercase code. Category references are validated against the category table. The product and audit event commit together.
- PATCH /api/v1/merchant/catalog/:productId — updates only the authenticated member's product, with the same security boundary and tenant-scoped permission check. Supported fields are bilingual names, description, price, currency, category and product status. Products are hidden from the public catalog by using HIDDEN or OUT_OF_STOCK; no hard-delete route is exposed, preserving order item snapshots and product history.
- GET /api/v1/merchant/me — active merchant memberships for the signed-in merchant owner/staff, including persisted member role, effective permissions and catalog/order counts.
- GET /api/v1/merchant/orders?merchantId=:id&page=1&pageSize=20&status=:status — paginated orders for one active merchant. Requires that merchant's `orders:read` permission. Monetary BigInt fields are serialized as decimal strings. Customer delivery details are returned only inside the authorized merchant scope.

## Driver
- GET /api/v1/driver/me — the signed-in driver's profile and availability status.
- PATCH /api/v1/driver/me/status — allows the authenticated driver to switch only between AVAILABLE and OFFLINE. BUSY and SUSPENDED cannot be set by the driver. Going OFFLINE is blocked while an ASSIGNED, ACCEPTED or PICKED_UP delivery task remains active. The change is transactional, audited, CSRF/origin protected and rate-limited.
- GET /api/v1/driver/tasks?status=ASSIGNED|ACCEPTED|PICKED_UP — only tasks assigned to the authenticated driver's database profile. Defaults to all active task states and is capped at 50 records. Delivery contact/address details are returned only for the assigned driver's tasks.

- POST /api/v1/driver/tasks/:taskId/decline — declines only a task still in ASSIGNED state and owned by the authenticated driver. The task returns to OFFERED with no driver, the order returns to READY_FOR_PICKUP, and the driver returns to AVAILABLE in one Serializable transaction with compare-and-set guards, order history and audit logging. Accepted or picked-up tasks cannot be declined through this route.

- POST /api/v1/driver/tasks/:taskId/accept — accepts only a task already assigned to the authenticated driver profile. The operation is transactional, rate-limited, CSRF/origin protected, audited and safely repeatable, with its acceptance timestamp persisted. It does not change the order status; the driver separately marks pickup through the order status endpoint.

Driver task reads are scoped to the authenticated driver. Order status changes use PATCH /api/v1/orders/:orderId/status and the serializable transition service; pickup/delivery updates synchronize the delivery task and release driver availability on completion/cancellation. Operations dispatch uses POST /api/v1/admin/orders/:orderId/assign-driver and requires an MFA-verified operations administrator. Assignment atomically claims an AVAILABLE driver, links the task, advances the order, and writes history/audit records. No endpoint permits clients to submit user IDs or merchant IDs as identity claims, or order totals.

## Customer order creation

- POST /api/v1/orders — authenticated customer session, trusted Origin, CSRF token, persistent IP/user rate limits and required `Idempotency-Key`.
- The server loads merchant/products/prices and customer-owned address from PostgreSQL. The client cannot submit authoritative prices, fees, discounts or customer identity.
- Pickup orders can be created when the merchant and products are active.
- Delivery uses active service-area GeoJSON and requires exactly one matching area. The server fee is read from `CITYGO_DELIVERY_FEE_MINOR` (integer minor units); if unset/invalid, delivery fails closed. Configure this variable only after approving the launch delivery-fee policy.
- Order, item snapshots, initial status history, audit event and idempotency replay response are committed in one Serializable transaction.

## Customer order history

- GET /api/v1/me/orders?page=1&pageSize=20&status=:status — returns only orders whose customerId matches the authenticated actor. Includes item price snapshots, status history, merchant and the customer's own delivery address. BigInt monetary values are decimal strings; page size is capped at 50.

## Order operations

- PATCH /api/v1/orders/:orderId/status — authenticated, CSRF/origin protected, rate-limited state transition. Customer, merchant, assigned driver and operations transitions are checked against domain rules and database ownership. Cancellation/rejection requires a reason. Status history and audit records commit atomically; delivery-task status follows pickup/delivery/cancellation.
- POST /api/v1/admin/orders/:orderId/assign-driver — MFA-verified operations only. Claims an AVAILABLE active driver and an OFFERED delivery task in one Serializable transaction, changes the order to ASSIGNED, and records audit/history. A delivery task is created atomically with every delivery order.
