# Delivery geofence policy

The order-creation service deliberately receives a server-only `DeliveryResolver`.
A resolver must load an active service area, validate the address coordinates against
its stored GeoJSON boundary, and calculate the delivery fee from server-owned rules.
The customer must never supply a service-area ID or fee.

`backend/orders/delivery-geofence.ts` provides a fail-closed point-in-geometry
helper for GeoJSON `Polygon` and `MultiPolygon` boundaries. GeoJSON coordinates
must be WGS84 `[longitude, latitude]`; the address model stores separate latitude
and longitude values, so the resolver must pass them in the correct order.

Required resolver sequence:
1. Load the address with ownership constrained to the authenticated customer.
2. Reject missing or out-of-range coordinates.
3. Load candidate active service areas from server configuration.
4. Use `isPointInsideGeoJsonBoundary(boundary, latitude, longitude)` to check
   the point against the stored geometry.
5. Reject if no active area contains the point; never fall back to city/area text.
6. Calculate the fee from server policy and return the matching service-area ID.

This helper is not a geodesic engine or a substitute for PostGIS at scale. Validate
and review operational boundaries before launch. No delivery route is enabled merely
by adding this helper; a trusted server-side resolver must be wired into the API.
