import { AppError } from "../domain/errors";
import {
  haversineMiles,
  matchesCriteria,
  sortAndLimitHomes,
} from "../domain/scouting";
import type {
  HomeDetails,
  HomeSummary,
  PropertyProvider,
  ScoutCriteria,
  WorkLocation,
} from "../domain/types";
import { HomeHarvestProvider } from "../providers/homeharvest";
import { parseOrGeocodeLocation } from "../providers/nominatim";

export interface ScoutDeps {
  provider?: PropertyProvider;
  geocode?: (query: string) => Promise<WorkLocation>;
}

export interface ScoutInput {
  location?: string;
  work?: string;
  maxDistanceMiles?: number;
  minPrice?: number;
  maxPrice?: number;
  minSqft?: number;
  maxSqft?: number;
  includeOffMarket?: boolean;
  limit?: number;
}

export interface ScoutResult {
  query: {
    location: string;
    includeOffMarket: boolean;
    minPrice?: number;
    maxPrice?: number;
    minSqft?: number;
    maxSqft?: number;
    maxDistanceMiles?: number;
    limit: number;
  };
  workLocation: WorkLocation | null;
  count: number;
  homes: HomeSummary[];
}

export interface InspectInput {
  idOrUrl?: string;
  work?: string;
}

export type ValidationResult = "valid" | "invalid_args";

export type ToolOutcome =
  | "ok"
  | "invalid_args"
  | "not_found"
  | "provider_error"
  | "unknown_error";

export type ToolErrorCode =
  | "INVALID_ARGS"
  | "NOT_FOUND"
  | "PROVIDER_ERROR"
  | "UNKNOWN_ERROR";

export interface MappedToolOutcome {
  isError: boolean;
  code: ToolErrorCode | null;
}

export function checkScoutArgs(
  hasLocation: boolean,
  hasWork: boolean,
  hasMaxDistance: boolean
): ValidationResult {
  if (!hasLocation && !hasWork) {
    return "invalid_args";
  }
  if (hasMaxDistance && !hasWork) {
    return "invalid_args";
  }
  return "valid";
}

export function checkInspectArgs(hasIdOrUrl: boolean): ValidationResult {
  return hasIdOrUrl ? "valid" : "invalid_args";
}

export function computeFetchLimit(limit: number): number {
  return Math.max(limit * 5, 100);
}

export function mapToolOutcome(outcome: ToolOutcome): MappedToolOutcome {
  switch (outcome) {
    case "ok":
      return { isError: false, code: null };
    case "invalid_args":
      return { isError: true, code: "INVALID_ARGS" };
    case "not_found":
      return { isError: true, code: "NOT_FOUND" };
    case "provider_error":
      return { isError: true, code: "PROVIDER_ERROR" };
    case "unknown_error":
      return { isError: true, code: "UNKNOWN_ERROR" };
  }
}

export function mapErrorToOutcome(err: unknown): {
  outcome: ToolOutcome;
  code: string;
  message: string;
} {
  if (err instanceof AppError) {
    switch (err.code) {
      case "INVALID_ARGS":
        return { outcome: "invalid_args", code: err.code, message: err.message };
      case "NOT_FOUND":
        return { outcome: "not_found", code: err.code, message: err.message };
      case "PROVIDER_UNAVAILABLE":
      case "UPSTREAM_ERROR":
        return { outcome: "provider_error", code: err.code, message: err.message };
      default:
        return { outcome: "unknown_error", code: err.code, message: err.message };
    }
  }
  const message = err instanceof Error ? err.message : String(err);
  return { outcome: "unknown_error", code: "UNKNOWN_ERROR", message };
}

export function withDistance<T extends HomeSummary>(
  home: T,
  workLocation: WorkLocation | null
): T {
  if (!workLocation || home.lat === null || home.lng === null) {
    return home;
  }
  const miles = Number(
    haversineMiles({ lat: home.lat, lng: home.lng }, workLocation).toFixed(2)
  );
  return { ...home, distanceMiles: miles };
}

export async function executeScout(
  input: ScoutInput,
  deps: ScoutDeps = {}
): Promise<ScoutResult> {
  const provider = deps.provider ?? new HomeHarvestProvider();
  const geocode = deps.geocode ?? ((q: string) => parseOrGeocodeLocation(q));

  const location = input.location && input.location.length > 0 ? input.location : undefined;
  const work = input.work && input.work.length > 0 ? input.work : undefined;
  const hasMaxDistance = input.maxDistanceMiles !== undefined;
  const includeOffMarket = input.includeOffMarket ?? true;
  const limit = input.limit ?? 20;

  if (checkScoutArgs(Boolean(location), Boolean(work), hasMaxDistance) === "invalid_args") {
    if (!location && !work) {
      throw new AppError(
        "INVALID_ARGS",
        "Provide at least --location or --work.",
        2
      );
    }
    throw new AppError(
      "INVALID_ARGS",
      "--max-distance requires --work.",
      2
    );
  }

  const workLocation = work ? await geocode(work) : null;
  const searchLocation = location ?? work!;
  const fetchLimit = computeFetchLimit(limit);
  const rawHomes = await provider.scout({
    location: searchLocation,
    includeOffMarket,
    limit: fetchLimit,
  });

  const criteria: ScoutCriteria = {
    ...(input.minPrice !== undefined ? { minPrice: input.minPrice } : {}),
    ...(input.maxPrice !== undefined ? { maxPrice: input.maxPrice } : {}),
    ...(input.minSqft !== undefined ? { minSqft: input.minSqft } : {}),
    ...(input.maxSqft !== undefined ? { maxSqft: input.maxSqft } : {}),
    ...(input.maxDistanceMiles !== undefined
      ? { maxDistanceMiles: input.maxDistanceMiles }
      : {}),
  };

  const enriched = rawHomes.map((h) => withDistance(h, workLocation));
  const filtered = enriched.filter((h) => matchesCriteria(h, criteria));
  const homes = sortAndLimitHomes(filtered, limit);

  return {
    query: {
      location: searchLocation,
      includeOffMarket,
      minPrice: input.minPrice,
      maxPrice: input.maxPrice,
      minSqft: input.minSqft,
      maxSqft: input.maxSqft,
      maxDistanceMiles: input.maxDistanceMiles,
      limit,
    },
    workLocation,
    count: homes.length,
    homes,
  };
}

export async function executeInspect(
  input: InspectInput,
  deps: ScoutDeps = {}
): Promise<HomeDetails> {
  const provider = deps.provider ?? new HomeHarvestProvider();
  const geocode = deps.geocode ?? ((q: string) => parseOrGeocodeLocation(q));

  const idOrUrl = input.idOrUrl && input.idOrUrl.length > 0 ? input.idOrUrl : undefined;
  if (checkInspectArgs(Boolean(idOrUrl)) === "invalid_args") {
    throw new AppError("INVALID_ARGS", "idOrUrl is required.", 2);
  }

  const work = input.work && input.work.length > 0 ? input.work : undefined;
  const workLocation = work ? await geocode(work) : null;
  const details = await provider.inspect(idOrUrl!);
  if (!details) {
    throw new AppError("NOT_FOUND", `No property found for "${idOrUrl}"`, 1);
  }
  return withDistance(details, workLocation);
}
