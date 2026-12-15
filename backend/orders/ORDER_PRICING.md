# CITY GO server-authoritative order pricing

The client submits only product IDs and quantities. The order service loads the current product records and derives all money values on the server.

## Required checks
- Product exists, belongs to the selected merchant, is active, and is currently available.
- Every line uses the order currency; cross-currency carts are rejected in v1.
- Quantities are bounded integers and duplicate product lines are rejected.
- Unit prices, delivery fees, discounts, subtotals, and totals use integer minor units (BigInt in the domain layer), never floating-point arithmetic.
- Discount cannot exceed the item subtotal plus delivery fee.
- Persist the product name, quantity, and unit price snapshot on each OrderItem so later catalog edits do not rewrite order history.

The pure pricing function does not read the database and is not an API route. Production order creation must load catalog rows and compute this result inside the same transaction that reserves idempotency and creates the order.
