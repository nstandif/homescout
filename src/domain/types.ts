export type ListingStatus = "for_sale" | "off_market" | "sold" | "pending";

export type PriceSource = "list_price" | "avm";

export interface HomePrice {
  effective: number | null;
  source: PriceSource | null;
  listPrice: number | null;
  avm: number | null;
}

export interface HomeSummary {
  id: string;
  url: string | null;
  primaryPhoto: string | null;
  address: string;
  status: ListingStatus;
  price: HomePrice;
  sqft: number | null;
  beds: number | null;
  baths: number | null;
  yearBuilt: number | null;
  lotSqft: number | null;
  distanceMiles: number | null;
  lat: number | null;
  lng: number | null;
}

export interface HomeFeatures {
  hasPool: boolean | null;
  parking: string | null;
  lotSqft: number | null;
  hoaFee: number | null;
  tags: string[];
}

export interface HomeLocationDetails {
  neighborhoods: string | null;
  county: string | null;
  zipCode: string | null;
}

export interface HomeDetails extends HomeSummary {
  description: string | null;
  features: HomeFeatures;
  locationDetails: HomeLocationDetails;
}

export interface WorkLocation {
  label: string;
  lat: number;
  lng: number;
}

export interface ScoutCriteria {
  minPrice?: number;
  maxPrice?: number;
  minSqft?: number;
  maxSqft?: number;
  maxDistanceMiles?: number;
}

export interface ProviderScoutQuery {
  location: string;
  includeOffMarket: boolean;
  limit: number;
}

export interface PropertyProvider {
  scout(query: ProviderScoutQuery): Promise<HomeSummary[]>;
  inspect(idOrUrl: string): Promise<HomeDetails | null>;
}
