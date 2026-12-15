import type {
  HomeSummary,
  ListingStatus,
  PriceSource,
  ScoutCriteria,
} from "./types";

const EARTH_RADIUS_MILES = 3958.7613;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Resolve effective price: listPrice when for_sale and positive, else avm when positive, else null.
 */
export function resolveEffectivePrice(input: {
  status: ListingStatus;
  listPrice: number | null;
  avm: number | null;
}): { value: number; source: PriceSource } | null {
  if (input.status === "for_sale" && input.listPrice !== null && input.listPrice > 0) {
    return { value: input.listPrice, source: "list_price" };
  }
  if (input.avm !== null && input.avm > 0) {
    return { value: input.avm, source: "avm" };
  }
  return null;
}

/**
 * Compute straight-line great-circle distance in miles between two coordinates.
 */
export function haversineMiles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  if (a.lat === b.lat && a.lng === b.lng) {
    return 0;
  }
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

function inRange(
  value: number,
  min?: number,
  max?: number
): boolean {
  if (min !== undefined && value < min) {
    return false;
  }
  if (max !== undefined && value > max) {
    return false;
  }
  return true;
}

export function passesPrice(
  home: Pick<HomeSummary, "price">,
  criteria: ScoutCriteria
): boolean {
  if (criteria.minPrice === undefined && criteria.maxPrice === undefined) {
    return true;
  }
  if (home.price.effective === null) {
    return false;
  }
  return inRange(home.price.effective, criteria.minPrice, criteria.maxPrice);
}

export function passesSqft(
  home: Pick<HomeSummary, "sqft">,
  criteria: ScoutCriteria
): boolean {
  if (criteria.minSqft === undefined && criteria.maxSqft === undefined) {
    return true;
  }
  if (home.sqft === null || home.sqft <= 0) {
    return false;
  }
  return inRange(home.sqft, criteria.minSqft, criteria.maxSqft);
}

export function passesDistance(
  distanceMiles: number | null,
  criteria: ScoutCriteria
): boolean {
  if (criteria.maxDistanceMiles === undefined) {
    return true;
  }
  if (distanceMiles === null) {
    return false;
  }
  return distanceMiles <= criteria.maxDistanceMiles;
}

export function matchesCriteria(
  home: HomeSummary,
  criteria: ScoutCriteria
): boolean {
  return (
    passesPrice(home, criteria) &&
    passesSqft(home, criteria) &&
    passesDistance(home.distanceMiles, criteria)
  );
}

export function sortAndLimitHomes(
  homes: HomeSummary[],
  limit: number
): HomeSummary[] {
  if (limit <= 0) {
    return [];
  }
  const sorted = [...homes].sort((a, b) => {
    const distA = a.distanceMiles ?? Number.POSITIVE_INFINITY;
    const distB = b.distanceMiles ?? Number.POSITIVE_INFINITY;
    if (distA !== distB) {
      return distA - distB;
    }
    const priceA = a.price.effective ?? Number.POSITIVE_INFINITY;
    const priceB = b.price.effective ?? Number.POSITIVE_INFINITY;
    if (priceA !== priceB) {
      return priceA - priceB;
    }
    return a.id.localeCompare(b.id);
  });
  return sorted.slice(0, limit);
}
