# Public catalog API

These read-only endpoints expose only active merchants and active products.

- `GET /api/v1/merchants?page=1&pageSize=20&q=`
  - Page size is capped at 50.
  - Search requires at least two characters and is capped at 80.
  - Only public merchant fields are returned.
- `GET /api/v1/merchants/:merchantId/catalog`
  - Requires a UUID merchant ID.
  - Returns active products only, with prices serialized as integer minor-unit strings.
  - Returns only categories represented by active products.

The endpoints do not expose draft/paused merchants, hidden products, user data,
merchant membership, stock counts, or internal records. Results are cached briefly
at the edge. This API does not establish geographic serviceability: the platform
must separately validate the customer address against a configured service area
before accepting delivery orders. Public catalog visibility is not a promise that
a merchant currently accepts orders.
