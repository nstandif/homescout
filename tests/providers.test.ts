import { describe, expect, it } from "bun:test";
import { AppError } from "../src/domain/errors";
import { HomeHarvestProvider } from "../src/providers/homeharvest";
import { parseOrGeocodeLocation } from "../src/providers/nominatim";
import {
  RealtorClient,
  type GeoSuggestion,
  type RawRealtorHome,
} from "../src/providers/realtor-client";

function makeMockClient(overrides: {
  searchSuggestions?: (term: string) => Promise<GeoSuggestion | null>;
  homeSearch?: (params: {
    locationText: string;
    includeOffMarket: boolean;
    limit: number;
  }) => Promise<RawRealtorHome[]>;
  getHomeDetails?: (propertyId: string) => Promise<RawRealtorHome | null>;
}): RealtorClient {
  return {
    searchSuggestions: overrides.searchSuggestions ?? (async () => null),
    homeSearch: overrides.homeSearch ?? (async () => []),
    getHomeDetails: overrides.getHomeDetails ?? (async () => null),
  } as unknown as RealtorClient;
}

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
  it("normalizes GraphQL home_search results including photo upscaling, AVM, baths, and pending flags", async () => {
    const searchCalls: Array<{
      locationText: string;
      includeOffMarket: boolean;
      limit: number;
    }> = [];

    const client = makeMockClient({
      searchSuggestions: async () => ({
        text: "Bellevue, WA",
        areaType: "city",
        mprId: null,
        centroid: { lat: 47.6101, lng: -122.2015 },
      }),
      homeSearch: async (params) => {
        searchCalls.push(params);
        return [
          {
            property_id: "12345",
            href: "https://www.realtor.com/realestateandhomes-detail/100-Pine-St_Bellevue_WA_98004_M12345",
            primary_photo: { href: "https://ap.rdcpix.com/12345s.jpg" },
            status: "off_market",
            flags: { is_pending: false, is_contingent: false },
            list_price: null,
            current_estimates: [{ estimate: 1150000 }],
            description: {
              sqft: 2100,
              beds: 3,
              baths_full: 2,
              baths_half: 1,
              year_built: 1995,
              lot_sqft: 6500,
            },
            location: {
              address: {
                line: "100 Pine St",
                city: "Bellevue",
                state_code: "WA",
                postal_code: "98004",
                coordinate: { lat: 47.615, lon: -122.205 },
              },
            },
          },
          {
            property_id: "67890",
            href: "/realestateandhomes-detail/200-Cedar-Rd_Bellevue_WA_98004_M67890",
            primary_photo: { href: "https://ap.rdcpix.com/67890s.jpg" },
            status: "for_sale",
            flags: { is_pending: true, is_contingent: false },
            list_price: 980000,
            current_estimates: [{ estimate: 975000 }],
            description: {
              sqft: 1800,
              beds: 3,
              baths_full: 1,
              baths_half: 1,
              year_built: 1988,
              lot_sqft: 5000,
            },
            location: {
              address: {
                street_number: "200",
                street_name: "Cedar",
                street_suffix: "Rd",
                city: "Bellevue",
                state_code: "WA",
                postal_code: "98004",
                coordinate: { lat: 47.62, lon: -122.21 },
              },
            },
          },
        ];
      },
    });

    const provider = new HomeHarvestProvider({ client });
    const homes = await provider.scout({
      location: "Bellevue, WA",
      includeOffMarket: true,
      limit: 50,
    });

    expect(searchCalls).toEqual([
      {
        locationText: "Bellevue, WA",
        includeOffMarket: true,
        limit: 50,
      },
    ]);
    expect(homes).toHaveLength(2);
    expect(homes[0]).toEqual({
      id: "homeharvest:12345",
      url: "https://www.realtor.com/realestateandhomes-detail/100-Pine-St_Bellevue_WA_98004_M12345",
      primaryPhoto: "https://ap.rdcpix.com/12345od-w480_h360_x2.webp?w=1080&q=75",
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

    expect(homes[1]).toEqual({
      id: "homeharvest:67890",
      url: "https://www.realtor.com/realestateandhomes-detail/200-Cedar-Rd_Bellevue_WA_98004_M67890",
      primaryPhoto: "https://ap.rdcpix.com/67890od-w480_h360_x2.webp?w=1080&q=75",
      address: "200 Cedar Rd, Bellevue, WA 98004",
      status: "pending",
      price: {
        effective: 975000,
        source: "avm",
        listPrice: 980000,
        avm: 975000,
      },
      sqft: 1800,
      beds: 3,
      baths: 1.5,
      yearBuilt: 1988,
      lotSqft: 5000,
      distanceMiles: null,
      lat: 47.62,
      lng: -122.21,
    });
  });

  it("scout returns [] when searchSuggestions returns null", async () => {
    let searchCalled = false;
    const client = makeMockClient({
      searchSuggestions: async () => null,
      homeSearch: async () => {
        searchCalled = true;
        return [];
      },
    });

    const provider = new HomeHarvestProvider({ client });
    const homes = await provider.scout({
      location: "Nowhere XYZ",
      includeOffMarket: true,
      limit: 10,
    });

    expect(homes).toEqual([]);
    expect(searchCalled).toBe(false);
  });

  it("scout calls getHomeDetails directly when areaType is address and mprId is present", async () => {
    const detailsIds: string[] = [];
    let searchCalled = false;
    const client = makeMockClient({
      searchSuggestions: async () => ({
        text: "100 Main St, Austin, TX 78701",
        areaType: "address",
        mprId: "555123",
        centroid: { lat: 30.2672, lng: -97.7431 },
      }),
      getHomeDetails: async (propertyId) => {
        detailsIds.push(propertyId);
        return {
          property_id: "555123",
          href: "https://www.realtor.com/realestateandhomes-detail/555123",
          status: "for_sale",
          flags: { is_pending: false, is_contingent: true },
          list_price: 550000,
          estimates: { currentValues: [{ estimate: 540000 }] },
          location: {
            address: {
              line: "100 Main St",
              city: "Austin",
              state_code: "TX",
              postal_code: "78701",
              coordinate: { lat: 30.2672, lon: -97.7431 },
            },
          },
        };
      },
      homeSearch: async () => {
        searchCalled = true;
        return [];
      },
    });

    const provider = new HomeHarvestProvider({ client });
    const homes = await provider.scout({
      location: "100 Main St, Austin, TX 78701",
      includeOffMarket: true,
      limit: 10,
    });

    expect(detailsIds).toEqual(["555123"]);
    expect(searchCalled).toBe(false);
    expect(homes).toHaveLength(1);
    expect(homes[0]!.id).toBe("homeharvest:555123");
    expect(homes[0]!.status).toBe("pending");
    expect(homes[0]!.price.avm).toBe(540000);
  });

  it("inspect calls getHomeDetails directly for numeric ID, homeharvest:<id>, and Realtor.com _M URL", async () => {
    const requestedIds: string[] = [];
    const client = makeMockClient({
      getHomeDetails: async (propertyId) => {
        requestedIds.push(propertyId);
        return {
          property_id: propertyId,
          status: "for_sale",
          list_price: 750000,
          location: {
            address: {
              line: "100 Main St",
              city: "Austin",
              state_code: "TX",
              postal_code: "78701",
            },
          },
        };
      },
    });

    const provider = new HomeHarvestProvider({ client });
    await provider.inspect("12345");
    await provider.inspect("homeharvest:67890");
    await provider.inspect(
      "https://www.realtor.com/realestateandhomes-detail/100-Main-St_Austin_TX_78701_M12345-67890"
    );

    expect(requestedIds).toEqual(["12345", "67890", "1234567890"]);
  });

  it("inspect falls back to searchSuggestions -> getHomeDetails(mprId) or homeSearch(limit: 1) for addresses/slugs", async () => {
    const detailsIds: string[] = [];
    const clientWithMpr = makeMockClient({
      searchSuggestions: async () => ({
        text: "200 Oak Ave, Seattle, WA 98101",
        areaType: "address",
        mprId: "999",
        centroid: null,
      }),
      getHomeDetails: async (id) => {
        detailsIds.push(id);
        return {
          property_id: "999",
          status: "for_sale",
          list_price: 950000,
          estimates: { currentValues: [{ estimate: 940000 }] },
          description: {
            sqft: 1850,
            beds: 3,
            baths_full: 2,
            baths_half: 0,
            year_built: 2010,
            lot_sqft: 4500,
            garage: 2,
            text: "Charming home with heated pool and fenced yard.",
          },
          hoa: { fee: 0 },
          tags: ["pool", "fenced_yard", "hardwood_floors"],
          primary_photo: { href: "https://ap.rdcpix.com/999s.jpg" },
          location: {
            address: {
              line: "200 Oak Ave",
              city: "Seattle",
              state_code: "WA",
              postal_code: "98101",
              coordinate: { lat: 47.608, lon: -122.33 },
            },
            county: { name: "King" },
            neighborhoods: [{ name: "Downtown" }, { name: "Belltown" }],
          },
        };
      },
    });

    const provider1 = new HomeHarvestProvider({ client: clientWithMpr });
    const details1 = await provider1.inspect("200 Oak Ave, Seattle, WA 98101");

    expect(detailsIds).toEqual(["999"]);
    expect(details1).not.toBeNull();
    expect(details1!.primaryPhoto).toBe(
      "https://ap.rdcpix.com/999od-w480_h360_x2.webp?w=1080&q=75"
    );
    expect(details1!.description).toContain("heated pool");
    expect(details1!.features).toEqual({
      hasPool: true,
      parking: "2-car garage",
      lotSqft: 4500,
      hoaFee: 0,
      tags: ["pool", "fenced_yard", "hardwood_floors"],
    });
    expect(details1!.locationDetails).toEqual({
      neighborhoods: "Downtown, Belltown",
      county: "King",
      zipCode: "98101",
    });
    expect(details1!.price).toEqual({
      effective: 950000,
      source: "list_price",
      listPrice: 950000,
      avm: 940000,
    });

    const searchCalls: Array<{
      locationText: string;
      includeOffMarket: boolean;
      limit: number;
    }> = [];
    const clientWithSearchFallback = makeMockClient({
      searchSuggestions: async () => ({
        text: "300 Pine St, Seattle, WA",
        areaType: "street",
        mprId: null,
        centroid: null,
      }),
      homeSearch: async (params) => {
        searchCalls.push(params);
        return [
          {
            property_id: "300",
            status: "sold",
            current_estimates: [{ estimate: 800000 }],
            location: {
              address: {
                line: "300 Pine St",
                city: "Seattle",
                state_code: "WA",
                postal_code: "98101",
              },
            },
          },
        ];
      },
    });

    const provider2 = new HomeHarvestProvider({ client: clientWithSearchFallback });
    const details2 = await provider2.inspect("300 Pine St, Seattle, WA");

    expect(searchCalls).toEqual([
      {
        locationText: "300 Pine St, Seattle, WA",
        includeOffMarket: true,
        limit: 1,
      },
    ]);
    expect(details2?.id).toBe("homeharvest:300");
    expect(details2?.price.avm).toBe(800000);
  });

  it("sets primaryPhoto to null when primary_photo is missing or empty", async () => {
    const client = makeMockClient({
      searchSuggestions: async () => ({
        text: "Bellevue, WA",
        areaType: "city",
        mprId: null,
        centroid: null,
      }),
      homeSearch: async () => [
        {
          property_id: "1",
          status: "off_market",
          location: { address: { line: "1 Missing Photo Ln" } },
        },
        {
          property_id: "2",
          status: "for_sale",
          primary_photo: { href: "   " },
          location: { address: { line: "2 Empty Photo Ln" } },
        },
        {
          property_id: "3",
          status: "for_sale",
          primary_photo: null,
          location: { address: { line: "3 Null Photo Ln" } },
        },
      ],
    });

    const provider = new HomeHarvestProvider({ client });
    const homes = await provider.scout({
      location: "Bellevue, WA",
      includeOffMarket: true,
      limit: 10,
    });

    expect(homes[0]!.primaryPhoto).toBeNull();
    expect(homes[1]!.primaryPhoto).toBeNull();
    expect(homes[2]!.primaryPhoto).toBeNull();
  });

  it("throws AppError(UPSTREAM_ERROR) when upstream returns HTTP 403", async () => {
    const mockFetch = (async () =>
      new Response(JSON.stringify({ message: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      })) as unknown as typeof fetch;

    const provider = new HomeHarvestProvider({ fetch: mockFetch });

    let thrown: unknown;
    try {
      await provider.scout({
        location: "Seattle, WA",
        includeOffMarket: true,
        limit: 10,
      });
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).code).toBe("UPSTREAM_ERROR");
  });
});
