import type { Prisma } from "@prisma/client";
import type { DeliveryResolution, DeliveryResolver } from "./order-creation-service";
import { isPointInsideGeoJsonBoundary } from "./delivery-geofence";

export interface DeliveryFeeContext {
  serviceArea: { id: string; name: string; city: string };
  merchantId: string;
}

/**
 * The fee policy must be supplied by trusted server configuration. It must
 * never be built from request-body values. Returning null disables delivery.
 */
export type ServerDeliveryFeePolicy = (context: DeliveryFeeContext) => Promise<bigint | null> | bigint | null;

/**
 * Builds a fail-closed resolver for the transactional order service.
 * It checks the customer's already ownership-scoped address against active
 * GeoJSON areas and requires exactly one matching area and a server fee.
 */
export function createDatabaseDeliveryResolver(
  feePolicy: ServerDeliveryFeePolicy,
): DeliveryResolver {
  return async ({ tx, address, merchantId }) => {
    if (!address || !merchantId || !feePolicy ||
        address.latitude === null || address.longitude === null) {
      return { ok: false, code: "OUTSIDE_SERVICE_AREA" };
    }

    const latitude = address.latitude.toNumber();
    const longitude = address.longitude.toNumber();
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return { ok: false, code: "OUTSIDE_SERVICE_AREA" };
    }

    let areas: Array<{ id: string; name: string; city: string; boundary: Prisma.JsonValue | null }>;
    try {
      areas = await tx.serviceArea.findMany({
        where: { isActive: true, city: address.city, merchants: { some: { id: merchantId } } },
        select: { id: true, name: true, city: true, boundary: true },
        orderBy: { id: "asc" },
      });
    } catch {
      return { ok: false, code: "DELIVERY_UNAVAILABLE" };
    }

    const matches = areas.filter((area) =>
      isPointInsideGeoJsonBoundary(area.boundary, latitude, longitude),
    );
    // Overlapping active zones are an operations/configuration error. Do not
    // guess which fee applies.
    if (matches.length !== 1) {
      return { ok: false, code: matches.length === 0 ? "OUTSIDE_SERVICE_AREA" : "DELIVERY_UNAVAILABLE" };
    }

    let feeMinor: bigint | null;
    try {
      feeMinor = await feePolicy({
        serviceArea: { id: matches[0].id, name: matches[0].name, city: matches[0].city },
        merchantId,
      });
    } catch {
      return { ok: false, code: "DELIVERY_UNAVAILABLE" };
    }
    if (feeMinor === null || feeMinor < BigInt(0)) {
      return { ok: false, code: "DELIVERY_UNAVAILABLE" };
    }

    return { ok: true, serviceAreaId: matches[0].id, feeMinor };
  };
}
