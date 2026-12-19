import ky, { isHTTPError, isTimeoutError, type KyInstance } from "ky";
import { AppError } from "../domain/errors";
import type { ListingStatus } from "../domain/types";
import {
  DEFAULT_HEADERS,
  HOME_DETAILS_QUERY,
  REALTOR_GRAPHQL_URL,
  SEARCH_SUGGESTIONS_QUERY,
  buildHomeSearchQuery,
  minifyQuery,
} from "./realtor-queries";

export type InspectTarget =
  | { kind: "direct_id"; propertyId: string }
  | { kind: "search"; query: string };

export interface GeoSuggestion {
  text: string;
  areaType: string | null;
  mprId: string | null;
  centroid: { lat: number; lng: number } | null;
}

export type RawRealtorHome = Record<string, unknown>;

export interface RealtorClientOptions {
  fetch?: typeof fetch;
  timeout?: number;
  retryLimit?: number;
  backoffLimit?: number;
  delay?: (attemptCount: number) => number;
}

interface GraphQLErrorItem {
  message?: unknown;
}

interface GraphQLResponse {
  data?: Record<string, unknown> | null;
  errors?: GraphQLErrorItem[];
}

interface RawGeoSuggestionResponse {
  geo_results?: Array<{
    text?: unknown;
    geo?: {
      _id?: unknown;
      mpr_id?: unknown;
      area_type?: unknown;
      centroid?: {
        lat?: unknown;
        lon?: unknown;
      } | null;
    } | null;
  }>;
}

interface RawHomeSearchResponse {
  count?: unknown;
  total?: unknown;
  results?: unknown;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_RETRY_LIMIT = 3;
const DEFAULT_BACKOFF_LIMIT_MS = 30_000;
const REALTOR_PAGE_SIZE = 200;
const RETRY_STATUS_CODES = [429, 500, 502, 503, 504] as const;

const NUMERIC_ID_RE = /^\d+$/;
const REALTOR_M_URL_RE =
  /^https?:\/\/(?:[^/]+\.)?realtor\.com\/.*?(?:_|\/)M(\d+(?:-\d+)*)(?:[/?#]|$)/i;

/** Resolves a Realtor.com listing status, prioritizing pending/contingent flags. */
export function resolveListingStatus(
  rawStatus: unknown,
  isPending: boolean,
  isContingent: boolean
): ListingStatus {
  if (isPending || isContingent) {
    return "pending";
  }
  const normalized = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
  if (normalized === "for_sale" || normalized === "for sale") return "for_sale";
  if (normalized === "pending" || normalized === "contingent") return "pending";
  if (normalized === "sold") return "sold";
  return "off_market";
}

/** Classifies an inspect target into either a direct property ID lookup or a search query. */
export function resolveInspectTarget(idOrUrl: string): InspectTarget {
  const cleaned = idOrUrl.trim().replace(/^homeharvest:/, "").trim();
  if (NUMERIC_ID_RE.test(cleaned)) {
    return { kind: "direct_id", propertyId: cleaned };
  }
  const urlMatch = REALTOR_M_URL_RE.exec(cleaned);
  if (urlMatch?.[1]) {
    return { kind: "direct_id", propertyId: urlMatch[1].replace(/-/g, "") };
  }
  return { kind: "search", query: cleaned };
}

/** Returns how many items to take from the current page without exceeding limit. */
export function pageTakeCount(fetched: number, limit: number, pageLen: number): number {
  const remaining = Math.max(0, limit - fetched);
  return Math.max(0, Math.min(remaining, pageLen));
}

/** Returns whether another pagination request should be issued. */
export function shouldFetchNextPage(
  fetched: number,
  total: number,
  limit: number,
  pageSize: number,
  lastPageLen: number
): boolean {
  return fetched < limit && fetched < total && pageSize > 0 && lastPageLen > 0;
}

function extractMprId(geo: NonNullable<NonNullable<RawGeoSuggestionResponse["geo_results"]>[number]["geo"]>): string | null {
  if (typeof geo.mpr_id === "string" && geo.mpr_id.trim() !== "") {
    return geo.mpr_id.trim();
  }
  if (typeof geo.mpr_id === "number" && Number.isFinite(geo.mpr_id)) {
    return String(geo.mpr_id);
  }
  if (typeof geo._id === "string" && geo._id.startsWith("addr:")) {
    const stripped = geo._id.slice("addr:".length).trim();
    return stripped !== "" ? stripped : null;
  }
  return null;
}

/** GraphQL client for Realtor.com's frontdoor API built on ky. */
export class RealtorClient {
  private readonly http: KyInstance;

  constructor(options: RealtorClientOptions = {}) {
    const backoffLimit = options.backoffLimit ?? DEFAULT_BACKOFF_LIMIT_MS;
    this.http = ky.create({
      timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
      retry: {
        limit: options.retryLimit ?? DEFAULT_RETRY_LIMIT,
        methods: ["post"],
        statusCodes: [...RETRY_STATUS_CODES],
        retryOnTimeout: true,
        jitter: true,
        backoffLimit,
        maxRetryAfter: backoffLimit,
        ...(options.delay ? { delay: options.delay } : {}),
      },
      headers: DEFAULT_HEADERS,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    });
  }

  private async postGraphQL<T>(
    operationName: string,
    query: string,
    variables: Record<string, unknown>,
    dataFields: readonly string[]
  ): Promise<T | null> {
    let payload: GraphQLResponse;
    try {
      payload = await this.http
        .post(REALTOR_GRAPHQL_URL, {
          json: {
            operationName,
            query: minifyQuery(query),
            variables,
          },
        })
        .json<GraphQLResponse>();
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      if (isHTTPError(err)) {
        throw new AppError(
          "UPSTREAM_ERROR",
          `Realtor.com ${operationName} returned HTTP ${err.response.status}`
        );
      }
      if (isTimeoutError(err)) {
        throw new AppError(
          "UPSTREAM_ERROR",
          `Realtor.com ${operationName} timed out: ${err.message}`
        );
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new AppError(
        "UPSTREAM_ERROR",
        `Realtor.com ${operationName} request failed: ${message}`
      );
    }

    if (!payload || typeof payload !== "object") {
      throw new AppError(
        "UPSTREAM_ERROR",
        `Realtor.com ${operationName} returned an invalid response`
      );
    }

    let resolved: unknown = undefined;
    if (payload.data && typeof payload.data === "object") {
      for (const field of dataFields) {
        const candidate = payload.data[field];
        if (candidate !== undefined && candidate !== null) {
          resolved = candidate;
          break;
        }
      }
    }

    if (resolved === undefined || resolved === null) {
      if (Array.isArray(payload.errors) && payload.errors.length > 0) {
        const msgs = payload.errors
          .map((e) => (typeof e?.message === "string" ? e.message : JSON.stringify(e)))
          .filter(Boolean);
        throw new AppError(
          "UPSTREAM_ERROR",
          `Realtor.com ${operationName} GraphQL error: ${msgs.join("; ") || "Unknown error"}`
        );
      }
      return null;
    }

    return resolved as T;
  }

  /** Resolves a free-text location or address via Realtor.com search suggestions. */
  async searchSuggestions(term: string): Promise<GeoSuggestion | null> {
    const data = await this.postGraphQL<RawGeoSuggestionResponse>(
      "Search_suggestions",
      SEARCH_SUGGESTIONS_QUERY,
      { searchInput: { search_term: term } },
      ["search_suggestions"]
    );

    const first = data?.geo_results?.[0];
    if (!first) {
      return null;
    }

    const geo = first.geo ?? {};
    const text =
      typeof first.text === "string" && first.text.trim() !== ""
        ? first.text.trim()
        : term;
    const areaType = typeof geo.area_type === "string" ? geo.area_type : null;
    const mprId = extractMprId(geo);
    const centroid =
      geo.centroid &&
      typeof geo.centroid.lat === "number" &&
      Number.isFinite(geo.centroid.lat) &&
      typeof geo.centroid.lon === "number" &&
      Number.isFinite(geo.centroid.lon)
        ? { lat: geo.centroid.lat, lng: geo.centroid.lon }
        : null;

    return { text, areaType, mprId, centroid };
  }

  /** Searches Realtor.com homes for a resolved location text, paginating up to limit. */
  async homeSearch(params: {
    locationText: string;
    includeOffMarket: boolean;
    limit: number;
  }): Promise<RawRealtorHome[]> {
    if (params.limit <= 0) {
      return [];
    }

    const statuses = params.includeOffMarket
      ? ["for_sale", "off_market", "sold"]
      : ["for_sale"];
    const query = buildHomeSearchQuery(statuses);

    const results: RawRealtorHome[] = [];
    let offset = 0;

    while (true) {
      let page: RawHomeSearchResponse | null;
      try {
        page = await this.postGraphQL<RawHomeSearchResponse>(
          "GetHomeSearch",
          query,
          {
            search_location: { location: params.locationText },
            offset,
          },
          ["home_search", "homeSearch"]
        );
      } catch (err) {
        if (results.length > 0) {
          break;
        }
        throw err;
      }

      if (!page || !Array.isArray(page.results)) {
        break;
      }

      const pageResults = page.results as RawRealtorHome[];
      const take = pageTakeCount(results.length, params.limit, pageResults.length);
      for (let i = 0; i < take; i++) {
        results.push(pageResults[i]!);
      }

      const total =
        typeof page.total === "number" && Number.isFinite(page.total)
          ? page.total
          : results.length;

      if (
        !shouldFetchNextPage(
          results.length,
          total,
          params.limit,
          REALTOR_PAGE_SIZE,
          pageResults.length
        )
      ) {
        break;
      }

      offset += pageResults.length;
    }

    return results;
  }

  /** Fetches full Realtor.com home details for a specific property_id. */
  async getHomeDetails(propertyId: string): Promise<RawRealtorHome | null> {
    return this.postGraphQL<RawRealtorHome>(
      "GetHomeDetails",
      HOME_DETAILS_QUERY,
      { property_id: propertyId },
      ["home"]
    );
  }
}
