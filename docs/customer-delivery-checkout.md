# Customer checkout and delivery readiness

## What changed
- The customer address form can request the browser's current GPS position with explicit user permission and save latitude/longitude with the address.
- The storefront offers pickup by default. Delivery is shown only when the selected merchant has an active service area with a GeoJSON boundary and the trusted server delivery-fee setting is configured.
- Delivery checkout requires a saved, customer-owned address with coordinates. The existing transactional order service still performs the authoritative service-area, merchant-area, and fee checks; client state is never trusted for pricing or eligibility.
- Customer notes are passed through the existing bounded order input and included in the order record.
- The confirmed order code and server-calculated total are shown after success.

## Safety and rollout
- No database schema or migration changes.
- No delivery fee is created or changed by this feature. If the server setting is absent or service-area geometry is incomplete, checkout remains pickup-only.
- GPS is optional when saving an address and is requested only after the customer presses the location button. The customer can continue with pickup without sharing location.
- The API response exposes only a delivery-available boolean; it does not expose GeoJSON boundaries or fee configuration.
- The order API remains authoritative and fails closed for missing coordinates, inactive/mismatched zones, overlapping zones, and missing delivery fee configuration.
