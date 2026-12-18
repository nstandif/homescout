import { describe, expect, it } from "bun:test";
import { createProgram } from "../src/cli";
import type { HomeDetails, HomeSummary, PropertyProvider } from "../src/domain/types";

function makeStubProvider(): PropertyProvider {
  const homes: HomeSummary[] = [
    {
      id: "homeharvest:1",
      url: "https://www.realtor.com/1",
      primaryPhoto: "https://ap.rdcpix.com/1.jpg",
      address: "100 Close St, Bellevue, WA 98004",
      status: "off_market",
      price: { effective: 1100000, source: "avm", listPrice: null, avm: 1100000 },
      sqft: 2100,
      beds: 3,
      baths: 2,
      yearBuilt: 1999,
      lotSqft: 6000,
      distanceMiles: null,
      lat: 47.612,
      lng: -122.202,
    },
    {
      id: "homeharvest:2",
      url: "https://www.realtor.com/2",
      primaryPhoto: null,
      address: "200 Far St, Tacoma, WA 98402",
      status: "for_sale",
      price: { effective: 650000, source: "list_price", listPrice: 650000, avm: 640000 },
      sqft: 2000,
      beds: 3,
      baths: 2,
      yearBuilt: 2005,
      lotSqft: 5000,
      distanceMiles: null,
      lat: 47.2529,
      lng: -122.4443,
    },
  ];

  const details: HomeDetails = {
    ...homes[0]!,
    description: "Private yard with pool and workshop.",
    features: {
      hasPool: true,
      parking: "2-car garage",
      lotSqft: 6000,
      hoaFee: null,
      tags: ["pool", "yard"],
    },
    locationDetails: {
      neighborhoods: "West Bellevue",
      county: "King",
      zipCode: "98004",
    },
  };

  return {
    async scout() {
      return homes;
    },
    async inspect(id) {
      return id.includes("1") ? details : null;
    },
  };
}

describe("home-scout CLI", () => {
  it("exits with code 2 when neither --location nor --work is provided", async () => {
    const stderr: string[] = [];
    const program = createProgram({
      provider: makeStubProvider(),
      geocode: async (q) => ({ label: q, lat: 47.61, lng: -122.2 }),
      stdout: () => {},
      stderr: (s) => stderr.push(s),
      isTTY: false,
      throwOnError: true,
    });
    program.exitOverride();

    let exitCode = 0;
    try {
      await program.parseAsync(["node", "home-scout", "scout", "--json"]);
    } catch (err: unknown) {
      exitCode = (err as { exitCode?: number }).exitCode ?? 1;
    }
    expect(exitCode).toBe(2);
    expect(stderr.join("")).toContain("INVALID_ARGS");
  });

  it("exits with code 2 when --max-distance is used without --work", async () => {
    const program = createProgram({
      provider: makeStubProvider(),
      geocode: async (q) => ({ label: q, lat: 47.61, lng: -122.2 }),
      stdout: () => {},
      stderr: () => {},
      isTTY: false,
      throwOnError: true,
    });
    program.exitOverride();

    let exitCode = 0;
    try {
      await program.parseAsync([
        "node",
        "home-scout",
        "scout",
        "--location",
        "Bellevue, WA",
        "--max-distance",
        "10",
        "--json",
      ]);
    } catch (err: unknown) {
      exitCode = (err as { exitCode?: number }).exitCode ?? 1;
    }
    expect(exitCode).toBe(2);
  });

  it("filters by distance, price, and sqft and outputs JSON", async () => {
    const out: string[] = [];
    const program = createProgram({
      provider: makeStubProvider(),
      geocode: async (q) => ({ label: q, lat: 47.6101, lng: -122.2015 }),
      stdout: (s) => out.push(s),
      stderr: () => {},
      isTTY: false,
    });

    await program.parseAsync([
      "node",
      "home-scout",
      "scout",
      "--work",
      "47.6101,-122.2015",
      "--max-distance",
      "5",
      "--min-sqft",
      "1800",
      "--max-price",
      "1200000",
      "--json",
    ]);

    const parsed = JSON.parse(out.join(""));
    expect(parsed.count).toBe(1);
    expect(parsed.homes[0].id).toBe("homeharvest:1");
    expect(parsed.homes[0].primaryPhoto).toBe("https://ap.rdcpix.com/1.jpg");
    expect(parsed.homes[0].distanceMiles).toBeLessThan(1);
  });

  it("inspect returns full home details JSON", async () => {
    const out: string[] = [];
    const program = createProgram({
      provider: makeStubProvider(),
      geocode: async (q) => ({ label: q, lat: 47.6101, lng: -122.2015 }),
      stdout: (s) => out.push(s),
      stderr: () => {},
      isTTY: false,
    });

    await program.parseAsync([
      "node",
      "home-scout",
      "inspect",
      "homeharvest:1",
      "--work",
      "47.6101,-122.2015",
      "--json",
    ]);

    const parsed = JSON.parse(out.join(""));
    expect(parsed.description).toContain("pool");
    expect(parsed.primaryPhoto).toBe("https://ap.rdcpix.com/1.jpg");
    expect(parsed.features.hasPool).toBe(true);
    expect(parsed.distanceMiles).toBeLessThan(1);
  });

  it("inspect text mode prints Photo when present and omits it when null", async () => {
    const withPhotoOut: string[] = [];
    const withPhotoProgram = createProgram({
      provider: makeStubProvider(),
      geocode: async (q) => ({ label: q, lat: 47.6101, lng: -122.2015 }),
      stdout: (s) => withPhotoOut.push(s),
      stderr: () => {},
      isTTY: true,
    });

    await withPhotoProgram.parseAsync(["node", "home-scout", "inspect", "homeharvest:1"]);
    expect(withPhotoOut.join("")).toContain("Photo: https://ap.rdcpix.com/1.jpg");

    const noPhotoProvider: PropertyProvider = {
      async scout() {
        return [];
      },
      async inspect() {
        return {
          id: "homeharvest:2",
          url: "https://www.realtor.com/2",
          primaryPhoto: null,
          address: "200 Far St, Tacoma, WA 98402",
          status: "for_sale",
          price: { effective: 650000, source: "list_price", listPrice: 650000, avm: 640000 },
          sqft: 2000,
          beds: 3,
          baths: 2,
          yearBuilt: 2005,
          lotSqft: 5000,
          distanceMiles: null,
          lat: 47.2529,
          lng: -122.4443,
          description: "No photo listed.",
          features: {
            hasPool: null,
            parking: null,
            lotSqft: 5000,
            hoaFee: null,
            tags: [],
          },
          locationDetails: {
            neighborhoods: null,
            county: "Pierce",
            zipCode: "98402",
          },
        };
      },
    };
    const noPhotoOut: string[] = [];
    const noPhotoProgram = createProgram({
      provider: noPhotoProvider,
      geocode: async (q) => ({ label: q, lat: 47.6101, lng: -122.2015 }),
      stdout: (s) => noPhotoOut.push(s),
      stderr: () => {},
      isTTY: true,
    });

    await noPhotoProgram.parseAsync(["node", "home-scout", "inspect", "homeharvest:2"]);
    expect(noPhotoOut.join("")).not.toContain("Photo:");
  });
});
