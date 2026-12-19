import { resolveEffectivePrice } from "../domain/scouting";
import type {
  HomeDetails,
  HomeSummary,
  PropertyProvider,
  ProviderScoutQuery,
} from "../domain/types";
import {
  RealtorClient,
  resolveInspectTarget,
  resolveListingStatus,
  type RawRealtorHome,
} from "./realtor-client";

const REALTOR_BASE_URL = "https://www.realtor.com";
const PHOTO_THUMB_SUFFIX = "s.jpg";
const PHOTO_UPSCALE_SUFFIX = "od-w480_h360_x2.webp?w=1080&q=75";

function asRecord(val: unknown): RawRealtorHome | null {
  return val !== null && typeof val === "object" && !Array.isArray(val)
    ? (val as RawRealtorHome)
    : null;
}

function asNum(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.trim() !== "" ? val.trim() : null;
}

function asId(val: unknown): string | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val);
  }
  return asStr(val);
}

function upscalePhotoUrl(rawPhoto: unknown): string | null {
  const photoRec = asRecord(rawPhoto);
  const href = photoRec ? asStr(photoRec.href) : asStr(rawPhoto);
  if (!href) {
    return null;
  }
  if (href.endsWith(PHOTO_THUMB_SUFFIX)) {
    return `${href.slice(0, -PHOTO_THUMB_SUFFIX.length)}${PHOTO_UPSCALE_SUFFIX}`;
  }
  return href;
}

function normalizePropertyUrl(rawHref: unknown): string | null {
  const href = asStr(rawHref);
  if (!href) {
    return null;
  }
  if (/^https?:\/\//i.test(href)) {
    return href;
  }
  if (href.startsWith("/")) {
    return `${REALTOR_BASE_URL}${href}`;
  }
  return `${REALTOR_BASE_URL}/realestateandhomes-detail/${href}`;
}

function formatAddress(location: RawRealtorHome | null): string {
  const addr = asRecord(location?.address);
  if (!addr) {
    return "Unknown address";
  }
  const streetLine =
    asStr(addr.line) ??
    ([
      asStr(addr.street_number),
      asStr(addr.street_direction),
      asStr(addr.street_name),
      asStr(addr.street_suffix),
      asStr(addr.unit),
    ]
      .filter(Boolean)
      .join(" ") || null);
  const stateZip =
    [asStr(addr.state_code), asStr(addr.postal_code)].filter(Boolean).join(" ") ||
    null;
  return (
    [streetLine, asStr(addr.city), stateZip].filter(Boolean).join(", ") ||
    "Unknown address"
  );
}

function computeBaths(desc: RawRealtorHome | null): number | null {
  if (!desc) {
    return null;
  }
  const full = asNum(desc.baths_full);
  const half = asNum(desc.baths_half);
  if (full !== null || half !== null) {
    return (full ?? 0) + (half ?? 0) * 0.5;
  }
  return asNum(desc.baths);
}

function extractAvm(raw: RawRealtorHome): number | null {
  if (Array.isArray(raw.current_estimates) && raw.current_estimates.length > 0) {
    const est = asNum(asRecord(raw.current_estimates[0])?.estimate);
    if (est !== null) {
      return est;
    }
  }
  const estimates = asRecord(raw.estimates);
  if (estimates) {
    const values = Array.isArray(estimates.currentValues)
      ? estimates.currentValues
      : Array.isArray(estimates.current_values)
        ? estimates.current_values
        : null;
    if (values && values.length > 0) {
      const est = asNum(asRecord(values[0])?.estimate);
      if (est !== null) {
        return est;
      }
    }
  }
  return null;
}

function extractNeighborhoods(location: RawRealtorHome | null): string | null {
  const raw = location?.neighborhoods;
  if (typeof raw === "string") {
    return asStr(raw);
  }
  if (!Array.isArray(raw)) {
    return null;
  }
  const names = raw
    .map((item) =>
      typeof item === "string" ? asStr(item) : asStr(asRecord(item)?.name)
    )
    .filter((name): name is string => name !== null);
  return names.length > 0 ? names.join(", ") : null;
}

/** Normalizes a raw Realtor.com GraphQL home object into a HomeSummary. */
export function normalizeHomeSummary(raw: RawRealtorHome): HomeSummary {
  const flags = asRecord(raw.flags);
  const status = resolveListingStatus(
    raw.status,
    Boolean(flags?.is_pending),
    Boolean(flags?.is_contingent)
  );
  const listPrice = asNum(raw.list_price);
  const avm = extractAvm(raw);
  const resolved = resolveEffectivePrice({ status, listPrice, avm });

  const source = asRecord(raw.source);
  const rawId = asId(raw.property_id) ?? asId(source?.listing_id) ?? "unknown";
  const desc = asRecord(raw.description);
  const location = asRecord(raw.location);
  const addr = asRecord(location?.address);
  const coord = asRecord(addr?.coordinate);

  return {
    id: rawId.startsWith("homeharvest:") ? rawId : `homeharvest:${rawId}`,
    url: normalizePropertyUrl(raw.href),
    primaryPhoto: upscalePhotoUrl(raw.primary_photo),
    address: formatAddress(location),
    status,
    price: {
      effective: resolved?.value ?? null,
      source: resolved?.source ?? null,
      listPrice,
      avm,
    },
    sqft: asNum(desc?.sqft),
    beds: asNum(desc?.beds),
    baths: computeBaths(desc),
    yearBuilt: asNum(desc?.year_built),
    lotSqft: asNum(desc?.lot_sqft),
    distanceMiles: null,
    lat: asNum(coord?.lat),
    lng: asNum(coord?.lon),
  };
}

/** Normalizes a raw Realtor.com GraphQL home object into full HomeDetails. */
export function normalizeHomeDetails(raw: RawRealtorHome): HomeDetails {
  const summary = normalizeHomeSummary(raw);
  const desc = asRecord(raw.description);
  const hoa = asRecord(raw.hoa);
  const location = asRecord(raw.location);
  const addr = asRecord(location?.address);
  const county = asRecord(location?.county);

  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === "string")
    : [];
  const description = asStr(desc?.text);
  const hasPool =
    tags.some((t) => t.toLowerCase().includes("pool")) ||
    (description ? /\bpool\b/i.test(description) : false)
      ? true
      : null;

  const garage = asNum(desc?.garage);
  const parking = garage !== null && garage > 0 ? `${garage}-car garage` : null;

  return {
    ...summary,
    description,
    features: {
      hasPool,
      parking,
      lotSqft: summary.lotSqft,
      hoaFee: asNum(hoa?.fee),
      tags,
    },
    locationDetails: {
      neighborhoods: extractNeighborhoods(location),
      county: asStr(county?.name),
      zipCode: asStr(addr?.postal_code),
    },
  };
}

/** Realtor.com-backed PropertyProvider using the TypeScript RealtorClient. */
export class HomeHarvestProvider implements PropertyProvider {
  private readonly client: RealtorClient;

  constructor(deps: { client?: RealtorClient; fetch?: typeof fetch } = {}) {
    this.client =
      deps.client ?? new RealtorClient(deps.fetch ? { fetch: deps.fetch } : {});
  }

  async scout(query: ProviderScoutQuery): Promise<HomeSummary[]> {
    if (query.limit <= 0) {
      return [];
    }
    const suggestion = await this.client.searchSuggestions(query.location);
    if (!suggestion) {
      return [];
    }
    if (suggestion.areaType === "address" && suggestion.mprId) {
      const home = await this.client.getHomeDetails(suggestion.mprId);
      return home ? [normalizeHomeSummary(home)] : [];
    }
    const homes = await this.client.homeSearch({
      locationText: suggestion.text,
      includeOffMarket: query.includeOffMarket,
      limit: query.limit,
    });
    return homes.map(normalizeHomeSummary);
  }

  async inspect(idOrUrl: string): Promise<HomeDetails | null> {
    const target = resolveInspectTarget(idOrUrl);
    if (target.kind === "direct_id") {
      const home = await this.client.getHomeDetails(target.propertyId);
      return home ? normalizeHomeDetails(home) : null;
    }

    if (!target.query) {
      return null;
    }
    const suggestion = await this.client.searchSuggestions(target.query);
    if (!suggestion) {
      return null;
    }
    if (suggestion.areaType === "address" && suggestion.mprId) {
      const home = await this.client.getHomeDetails(suggestion.mprId);
      if (home) {
        return normalizeHomeDetails(home);
      }
    }
    const homes = await this.client.homeSearch({
      locationText: suggestion.text,
      includeOffMarket: true,
      limit: 1,
    });
    if (homes.length === 0) {
      return null;
    }
    return normalizeHomeDetails(homes[0]!);
  }
}
