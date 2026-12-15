/**
 * GeoJSON Polygon/MultiPolygon containment for delivery-area checks.
 * GeoJSON positions are [longitude, latitude] in WGS84.
 * Returns false for malformed/unsupported boundaries and invalid coordinates.
 */
type Position = [number, number];
type Ring = Position[];
type PolygonCoordinates = Ring[];

function isPosition(value: unknown): value is Position {
  return Array.isArray(value) && value.length >= 2 &&
    typeof value[0] === "number" && Number.isFinite(value[0]) &&
    typeof value[1] === "number" && Number.isFinite(value[1]) &&
    value[0] >= -180 && value[0] <= 180 &&
    value[1] >= -90 && value[1] <= 90;
}

function isRing(value: unknown): value is Ring {
  if (!Array.isArray(value) || value.length < 4 || !value.every(isPosition)) return false;
  const first = value[0];
  const last = value[value.length - 1];
  return first[0] === last[0] && first[1] === last[1];
}

function isPolygonCoordinates(value: unknown): value is PolygonCoordinates {
  return Array.isArray(value) && value.length > 0 && value.every(isRing);
}

/** -1 outside, 0 on boundary, 1 inside. */
function classifyPointInRing(point: Position, ring: Ring): -1 | 0 | 1 {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
    const scale = Math.max(1, Math.abs(xj - xi), Math.abs(yj - yi));
    if (Math.abs(cross) <= Number.EPSILON * 16 * scale &&
        x >= Math.min(xi, xj) - 1e-12 && x <= Math.max(xi, xj) + 1e-12 &&
        y >= Math.min(yi, yj) - 1e-12 && y <= Math.max(yi, yj) + 1e-12) return 0;

    const intersects = ((yi > y) !== (yj > y)) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside ? 1 : -1;
}

function isPointInPolygon(point: Position, polygon: PolygonCoordinates): boolean {
  const outer = classifyPointInRing(point, polygon[0]);
  if (outer === -1) return false;
  // A point strictly inside a hole is excluded; the hole boundary remains polygon boundary.
  for (const hole of polygon.slice(1)) {
    if (classifyPointInRing(point, hole) === 1) return false;
  }
  return true;
}

/**
 * Tests a latitude/longitude point against a GeoJSON Polygon or MultiPolygon.
 * This is a planar containment check; production boundaries should be modest
 * local areas and must use valid WGS84 GeoJSON coordinates.
 */
export function isPointInsideGeoJsonBoundary(
  boundary: unknown,
  latitude: number,
  longitude: number,
): boolean {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return false;
  if (!boundary || typeof boundary !== "object" || Array.isArray(boundary)) return false;
  const geometry = boundary as { type?: unknown; coordinates?: unknown };
  const point: Position = [longitude, latitude];

  if (geometry.type === "Polygon" && isPolygonCoordinates(geometry.coordinates)) {
    return isPointInPolygon(point, geometry.coordinates);
  }
  if (geometry.type === "MultiPolygon" && Array.isArray(geometry.coordinates) &&
      geometry.coordinates.length > 0 && geometry.coordinates.every(isPolygonCoordinates)) {
    return geometry.coordinates.some((polygon) => isPointInPolygon(point, polygon));
  }
  return false;
}
