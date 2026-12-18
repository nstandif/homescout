import { describe, expect, it } from "bun:test";
import {
  haversineMiles,
  matchesCriteria,
  passesDistance,
  passesPrice,
  passesSqft,
  resolveEffectivePrice,
  sortAndLimitHomes,
} from "../src/domain/scouting";
import type { HomeSummary, ScoutCriteria } from "../src/domain/types";

function makeHome(overrides: Partial<HomeSummary> = {}): HomeSummary {
  return {
    id: "homeharvest:1",
    url: "https://www.realtor.com/realestateandhomes-detail/1",
    primaryPhoto: null,
    address: "123 Main St, Bellevue, WA 98004",
    status: "off_market",
    price: {
      effective: 1000000,
      source: "avm",
      listPrice: null,
      avm: 1000000,
    },
    sqft: 2200,
    beds: 4,
    baths: 2.5,
    yearBuilt: 2001,
    lotSqft: 7000,
    distanceMiles: 3.5,
    lat: 47.61,
    lng: -122.2,
    ...overrides,
  };
}

describe("resolveEffectivePrice", () => {
  it("uses listPrice when for_sale and listPrice > 0", () => {
    expect(
      resolveEffectivePrice({
        status: "for_sale",
        listPrice: 950000,
        avm: 980000,
      })
    ).toEqual({ value: 950000, source: "list_price" });
  });

  it("uses avm when off_market even if listPrice is present", () => {
    expect(
      resolveEffectivePrice({
        status: "off_market",
        listPrice: 700000,
        avm: 1100000,
      })
    ).toEqual({ value: 1100000, source: "avm" });
  });

  it("falls back to avm when for_sale has no listPrice", () => {
    expect(
      resolveEffectivePrice({
        status: "for_sale",
        listPrice: null,
        avm: 800000,
      })
    ).toEqual({ value: 800000, source: "avm" });
  });

  it("returns null when neither listPrice nor avm is positive", () => {
    expect(
      resolveEffectivePrice({
        status: "off_market",
        listPrice: 0,
        avm: null,
      })
    ).toBeNull();
  });
});

describe("haversineMiles", () => {
  it("returns 0 for identical coordinates", () => {
    expect(
      haversineMiles({ lat: 47.61, lng: -122.2 }, { lat: 47.61, lng: -122.2 })
    ).toBe(0);
  });

  it("computes approximate straight-line miles between Seattle and Bellevue", () => {
    const miles = haversineMiles(
      { lat: 47.6062, lng: -122.3321 },
      { lat: 47.6101, lng: -122.2015 }
    );
    expect(miles).toBeGreaterThan(5.5);
    expect(miles).toBeLessThan(6.8);
  });
});

describe("filters and matchesCriteria", () => {
  it("passes homes with missing price only when no price filter is set", () => {
    const noPriceHome = makeHome({
      price: { effective: null, source: null, listPrice: null, avm: null },
    });
    expect(passesPrice(noPriceHome, {})).toBe(true);
    expect(passesPrice(noPriceHome, { maxPrice: 1200000 })).toBe(false);
    expect(passesPrice(noPriceHome, { minPrice: 500000 })).toBe(false);
  });

  it("excludes homes with missing sqft when sqft filter is set", () => {
    const noSqft = makeHome({ sqft: null });
    expect(passesSqft(noSqft, {})).toBe(true);
    expect(passesSqft(noSqft, { minSqft: 1000 })).toBe(false);
    expect(passesSqft(noSqft, { maxSqft: 3000 })).toBe(false);
  });

  it("enforces maxDistanceMiles when set", () => {
    expect(passesDistance(4.2, { maxDistanceMiles: 5 })).toBe(true);
    expect(passesDistance(5.1, { maxDistanceMiles: 5 })).toBe(false);
    expect(passesDistance(null, { maxDistanceMiles: 5 })).toBe(false);
    expect(passesDistance(null, {})).toBe(true);
  });

  it("matches iff all criteria pass", () => {
    const home = makeHome();
    const criteria: ScoutCriteria = {
      minPrice: 900000,
      maxPrice: 1200000,
      minSqft: 2000,
      maxSqft: 2500,
      maxDistanceMiles: 5,
    };
    expect(matchesCriteria(home, criteria)).toBe(true);
    expect(matchesCriteria(home, { ...criteria, maxPrice: 950000 })).toBe(false);
    expect(matchesCriteria(home, { ...criteria, minSqft: 2300 })).toBe(false);
    expect(matchesCriteria(home, { ...criteria, maxDistanceMiles: 3 })).toBe(
      false
    );
  });
});

describe("sortAndLimitHomes", () => {
  it("sorts by distance ascending then effective price ascending, and caps to limit", () => {
    const a = makeHome({
      id: "a",
      distanceMiles: 5,
      price: { effective: 800000, source: "avm", listPrice: null, avm: 800000 },
    });
    const b = makeHome({
      id: "b",
      distanceMiles: 2,
      price: { effective: 1200000, source: "avm", listPrice: null, avm: 1200000 },
    });
    const c = makeHome({
      id: "c",
      distanceMiles: 2,
      price: { effective: 900000, source: "avm", listPrice: null, avm: 900000 },
    });
    const d = makeHome({
      id: "d",
      distanceMiles: null,
      price: { effective: 700000, source: "avm", listPrice: null, avm: 700000 },
    });

    const sorted = sortAndLimitHomes([a, b, c, d], 3);
    expect(sorted.map((h) => h.id)).toEqual(["c", "b", "a"]);
  });
});
