export type GeoPoint = {
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
  source?: string;
};

const cache = new Map<string, string>();

/** ~1.1 m at equator — avoid city-wide cache collisions. */
function cacheKey(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

function formatCoords(lat: number, lng: number, accuracy?: number): string {
  const base = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
    return `${base} (±${Math.round(accuracy)}m)`;
  }
  return base;
}

function fromAddress(address: Record<string, string> | undefined, displayName?: string): string {
  if (address) {
    const streetLine = [address.house_number, address.road || address.pedestrian || address.footway || address.path]
      .filter(Boolean)
      .join(' ')
      .trim();
    const parts = [
      address.amenity || address.building || address.office || address.shop,
      streetLine || undefined,
      address.neighbourhood || address.suburb || address.quarter || address.residential,
      address.city_district || address.district || address.municipality,
      address.city || address.town || address.village || address.hamlet || address.county,
      address.state,
      address.postcode
    ].filter((p, i, arr) => Boolean(p) && arr.indexOf(p) === i);
    if (parts.length) return parts.join(', ');
  }
  if (displayName) {
    return displayName
      .split(',')
      .slice(0, 5)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
  }
  return '';
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const key = cacheKey(lat, lng);
  const cached = cache.get(key);
  if (cached) return cached;

  // zoom=18 asks Nominatim for building/street-level detail (not city-only).
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&format=jsonv2&zoom=18&addressdetails=1`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'VayuDesk/1.0 (attendance reverse geocode)'
      }
    });
    if (!res.ok) return '';
    const data = (await res.json()) as { display_name?: string; address?: Record<string, string> };
    const label = fromAddress(data.address, data.display_name);
    if (label) cache.set(key, label);
    return label;
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/** Great-circle distance in meters. */
export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export async function withPlaceName(
  point: { lat?: number; lng?: number; accuracy?: number; label?: string; source?: string } | null | undefined
): Promise<GeoPoint | null> {
  if (
    !point ||
    typeof point.lat !== 'number' ||
    typeof point.lng !== 'number' ||
    !Number.isFinite(point.lat) ||
    !Number.isFinite(point.lng)
  ) {
    return null;
  }
  const place = point.label || (await reverseGeocode(point.lat, point.lng));
  const coords = formatCoords(point.lat, point.lng, point.accuracy);
  // Always keep exact coordinates so admins can pinpoint the employee (city-only labels are not enough).
  const label = place ? `${place} · ${coords}` : coords;
  return {
    lat: point.lat,
    lng: point.lng,
    accuracy: typeof point.accuracy === 'number' && Number.isFinite(point.accuracy) ? point.accuracy : undefined,
    source: point.source,
    label
  };
}
