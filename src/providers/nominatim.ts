import { AppError } from "../domain/errors";
import type { WorkLocation } from "../domain/types";

const LAT_LNG_RE = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

export async function parseOrGeocodeLocation(
  input: string,
  fetchImpl: typeof fetch = fetch
): Promise<WorkLocation> {
  const match = LAT_LNG_RE.exec(input);
  if (match) {
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { label: input.trim(), lat, lng };
    }
  }

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", input);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "us");

  let res: Response;
  try {
    res = await fetchImpl(url.toString(), {
      headers: {
        "User-Agent": "home-scout-cli/0.1.0 (personal-scouting)",
      },
    });
  } catch (err) {
    throw new AppError(
      "GEOCODE_FAILED",
      `Failed to contact Nominatim for "${input}": ${String(err)}`
    );
  }

  if (!res.ok) {
    throw new AppError(
      "GEOCODE_FAILED",
      `Nominatim returned HTTP ${res.status} for "${input}"`
    );
  }

  const rows = (await res.json()) as Array<{
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;

  const first = rows[0];
  if (!first || first.lat === undefined || first.lon === undefined) {
    throw new AppError(
      "GEOCODE_FAILED",
      `Could not geocode US location "${input}"`
    );
  }

  return {
    label: first.display_name ?? input,
    lat: Number(first.lat),
    lng: Number(first.lon),
  };
}
