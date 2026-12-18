import { describe, expect, it } from "bun:test";
import { AppError } from "../src/domain/errors";
import { HomeHarvestProvider } from "../src/providers/homeharvest";
import { parseOrGeocodeLocation } from "../src/providers/nominatim";

describe("parseOrGeocodeLocation", () => {
  it("parses lat,lng directly without calling fetch", async () => {
    let called = false;
    const mockFetch = (async () => {
      called = true;
      throw new Error("should not be called");
    }) as unknown as typeof fetch;

    const loc = await parseOrGeocodeLocation("47.6101, -122.2015", mockFetch);
    expect(called).toBe(false);
    expect(loc).toEqual({
      label: "47.6101, -122.2015",
      lat: 47.6101,
      lng: -122.2015,
    });
  });

  it("geocodes free-text address via Nominatim", async () => {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify([
          {
            display_name: "Bellevue, King County, Washington, US",
            lat: "47.6101",
            lon: "-122.2015",
          },
        ]),
        { status: 200 }
      )) as unknown as typeof fetch;

    const loc = await parseOrGeocodeLocation("Bellevue, WA", mockFetch);
    expect(loc.lat).toBe(47.6101);
    expect(loc.lng).toBe(-122.2015);
    expect(loc.label).toContain("Bellevue");
  });

  it("throws GEOCODE_FAILED on empty results", async () => {
    const mockFetch = (async () =>
      new Response(JSON.stringify([]), { status: 200 })) as unknown as typeof fetch;

    await expect(
      parseOrGeocodeLocation("Nowhere XYZ", mockFetch)
    ).rejects.toThrow(AppError);
  });
});

describe("HomeHarvestProvider", () => {
  it("normalizes scout records from homeharvest JSON", async () => {
    const provider = new HomeHarvestProvider({
      runHelper: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({
          records: [
            {
              property_id: "12345",
              property_url: "https://www.realtor.com/realestateandhomes-detail/12345",
              primary_photo: "https://ap.rdcpix.com/12345.jpg",
              formatted_address: "100 Pine St, Bellevue, WA 98004",
              status: "OFF_MARKET",
              list_price: null,
              estimated_value: 1150000,
              sqft: 2100,
              beds: 3,
              full_baths: 2,
              half_baths: 1,
              year_built: 1995,
              lot_sqft: 6500,
              latitude: 47.615,
              longitude: -122.205,
            },
          ],
        }),
        stderr: "",
      }),
    });

    const homes = await provider.scout({
      location: "Bellevue, WA",
      includeOffMarket: true,
      limit: 50,
    });

    expect(homes).toHaveLength(1);
    expect(homes[0]).toEqual({
      id: "homeharvest:12345",
      url: "https://www.realtor.com/realestateandhomes-detail/12345",
      primaryPhoto: "https://ap.rdcpix.com/12345.jpg",
      address: "100 Pine St, Bellevue, WA 98004",
      status: "off_market",
      price: {
        effective: 1150000,
        source: "avm",
        listPrice: null,
        avm: 1150000,
      },
      sqft: 2100,
      beds: 3,
      baths: 2.5,
      yearBuilt: 1995,
      lotSqft: 6500,
      distanceMiles: null,
      lat: 47.615,
      lng: -122.205,
    });
  });

  it("normalizes inspect details including description and features", async () => {
    const provider = new HomeHarvestProvider({
      runHelper: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({
          records: [
            {
              property_id: "999",
              property_url: "https://www.realtor.com/realestateandhomes-detail/999",
              primary_photo: "https://ap.rdcpix.com/999.jpg",
              formatted_address: "200 Oak Ave, Seattle, WA 98101",
              status: "FOR_SALE",
              list_price: 950000,
              estimated_value: 940000,
              sqft: 1850,
              beds: 3,
              full_baths: 2,
              half_baths: 0,
              year_built: 2010,
              lot_sqft: 4500,
              latitude: 47.608,
              longitude: -122.33,
              text: "Charming home with heated pool and fenced yard.",
              tags: ["pool", "fenced_yard", "hardwood_floors"],
              parking_garage: 2,
              hoa_fee: 0,
              neighborhoods: "Downtown",
              county: "King",
              zip_code: "98101",
            },
          ],
        }),
        stderr: "",
      }),
    });

    const details = await provider.inspect("200 Oak Ave, Seattle, WA 98101");
    expect(details).not.toBeNull();
    expect(details!.primaryPhoto).toBe("https://ap.rdcpix.com/999.jpg");
    expect(details!.description).toContain("heated pool");
    expect(details!.features.hasPool).toBe(true);
    expect(details!.features.tags).toContain("fenced_yard");
    expect(details!.locationDetails.county).toBe("King");
  });

  it("sets primaryPhoto to null when primary_photo is missing or empty", async () => {
    const provider = new HomeHarvestProvider({
      runHelper: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({
          records: [
            {
              property_id: "1",
              formatted_address: "1 Missing Photo Ln",
              status: "OFF_MARKET",
            },
            {
              property_id: "2",
              formatted_address: "2 Empty Photo Ln",
              status: "FOR_SALE",
              primary_photo: "   ",
            },
          ],
        }),
        stderr: "",
      }),
    });

    const homes = await provider.scout({
      location: "Bellevue, WA",
      includeOffMarket: true,
      limit: 10,
    });

    expect(homes[0]!.primaryPhoto).toBeNull();
    expect(homes[1]!.primaryPhoto).toBeNull();
  });

  it("throws PROVIDER_UNAVAILABLE when homeharvest python package is missing", async () => {
    const provider = new HomeHarvestProvider({
      runHelper: async () => ({
        exitCode: 3,
        stdout: "",
        stderr: JSON.stringify({
          error: "PROVIDER_UNAVAILABLE",
          message: "homeharvest Python package is not installed",
        }),
      }),
    });

    await expect(
      provider.scout({ location: "Seattle, WA", includeOffMarket: true, limit: 10 })
    ).rejects.toThrow(AppError);
  });
});
