# Server-side delivery resolver

`database-delivery-resolver.ts` adapts the GeoJSON boundary helper to the
transactional order-creation service.

## Safety behavior

- Reads only active service areas matching the address city from the transaction.
- Uses the saved address coordinates and WGS84 GeoJSON order
  `[longitude, latitude]`.
- Requires exactly one matching active area. No match is outside coverage;
  overlapping matches fail closed instead of guessing.
- Gets the delivery fee only from an injected server-owned fee policy.
  Missing, negative, or failed fee policy results in delivery unavailable.
- Never accepts a service-area ID, coordinate, or fee from the order request.
- Database lookup and fee-policy failures fail closed.

## Integration gate

The order-creation service still requires a trusted server session and the route
must construct the fee policy from approved server configuration. Do not pass
this resolver a function or values originating from a client request. Before
enabling delivery, configure reviewed Hurghada boundaries and a documented
fee policy in a non-production environment, then test the complete route and
recovery behavior. This module alone does not enable delivery or create orders.
