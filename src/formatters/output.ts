import type { HomeDetails, HomeSummary, WorkLocation } from "../domain/types";

export interface ScoutOutput {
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

function formatPrice(home: HomeSummary): string {
  if (home.price.effective === null) return "N/A";
  const tag = home.price.source === "list_price" ? "list" : "est";
  return `$${home.price.effective.toLocaleString("en-US")} (${tag})`;
}

export function formatScoutOutput(result: ScoutOutput, json: boolean): string {
  if (json) {
    return JSON.stringify(result, null, 2);
  }
  if (result.homes.length === 0) {
    return "No matching homes found.";
  }
  const lines = result.homes.map((h) => {
    const dist =
      h.distanceMiles !== null ? ` | ${h.distanceMiles.toFixed(1)} mi` : "";
    const sqft = h.sqft !== null ? `${h.sqft} sqft` : "? sqft";
    return `- [${h.status}] ${h.address} | ${formatPrice(h)} | ${sqft}${dist} | ${h.id}`;
  });
  return `Found ${result.count} home(s):\n${lines.join("\n")}`;
}

export function formatInspectOutput(details: HomeDetails, json: boolean): string {
  if (json) {
    return JSON.stringify(details, null, 2);
  }
  const dist =
    details.distanceMiles !== null
      ? `Distance to work: ${details.distanceMiles.toFixed(1)} mi\n`
      : "";
  const tags =
    details.features.tags.length > 0
      ? `Tags: ${details.features.tags.join(", ")}\n`
      : "";
  return [
    `${details.address} (${details.status})`,
    `Price: ${formatPrice(details)} | Sqft: ${details.sqft ?? "?"} | Beds/Baths: ${details.beds ?? "?"}/${details.baths ?? "?"}`,
    details.primaryPhoto ? `Photo: ${details.primaryPhoto}` : "",
    dist.trimEnd(),
    tags.trimEnd(),
    details.description ? `\n${details.description}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
