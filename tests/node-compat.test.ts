import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

async function runNode(args: string[]): Promise<{ stdout: string; stderr: string; code: number }> {
  const proc = Bun.spawn(["node", ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout, stderr, code };
}

const MOCK_FETCH_PRELOAD = `const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("realtor.com/frontdoor/graphql")) {
    const rawBody = input instanceof Request ? await input.clone().text() : String(init?.body ?? "{}");
    const { operationName, variables } = JSON.parse(rawBody);
    let payload;
    if (operationName === "Search_suggestions") {
      payload = {
        data: {
          search_suggestions: {
            geo_results: [{
              text: "Bellevue, WA",
              geo: { _id: "city:WA_Bellevue", area_type: "city", centroid: { lat: 47.6101, lon: -122.2015 } },
            }],
          },
        },
      };
    } else if (operationName === "GetHomeSearch") {
      payload = {
        data: {
          home_search: {
            count: 1,
            total: 1,
            results: [{
              property_id: "1001",
              status: "for_sale",
              list_price: 995000,
              href: "/realestateandhomes-detail/100-Main-St_Bellevue_WA_98004_M1001",
              primary_photo: { href: "https://ap.rdcpix.com/1001s.jpg" },
              description: { sqft: 2100, beds: 4, baths_full: 2, baths_half: 1, year_built: 1998, lot_sqft: 6000 },
              location: {
                address: { line: "100 Main St", city: "Bellevue", state_code: "WA", postal_code: "98004", coordinate: { lat: 47.61, lon: -122.2 } },
              },
            }],
          },
        },
      };
    } else if (operationName === "GetHomeDetails") {
      payload = {
        data: {
          home: {
            property_id: String(variables?.property_id ?? "1001"),
            status: "for_sale",
            list_price: 995000,
            estimates: { currentValues: [{ estimate: 980000 }] },
            href: "/realestateandhomes-detail/100-Main-St_Bellevue_WA_98004_M1001",
            primary_photo: { href: "https://ap.rdcpix.com/1001s.jpg" },
            description: {
              sqft: 2100,
              beds: 4,
              baths_full: 2,
              baths_half: 1,
              year_built: 1998,
              lot_sqft: 6000,
              garage: 2,
              text: "Bright Bellevue home with heated pool.",
            },
            hoa: { fee: 120 },
            tags: ["pool", "hardwood_floors"],
            location: {
              address: { line: "100 Main St", city: "Bellevue", state_code: "WA", postal_code: "98004", coordinate: { lat: 47.61, lon: -122.2 } },
              county: { name: "King" },
              neighborhoods: [{ name: "Downtown" }],
            },
          },
        },
      };
    } else {
      throw new Error("Unexpected GraphQL operationName: " + operationName);
    }
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  return origFetch(input, init);
};
`;

describe("Node.js bundle compatibility", () => {
  it("runs compiled home-scout.mjs under node with zero Python references", async () => {
    const dir = mkdtempSync(join(tmpdir(), "home-scout-node-compat-"));
    tempDirs.push(dir);

    const buildResult = await Bun.build({
      entrypoints: [resolve("src/bundle-entry.ts")],
      target: "node",
      format: "esm",
      outdir: dir,
      naming: "home-scout.mjs",
    });
    expect(buildResult.success).toBe(true);

    const bundlePath = join(dir, "home-scout.mjs");
    const preloadPath = join(dir, "mock-fetch-preload.mjs");
    writeFileSync(preloadPath, MOCK_FETCH_PRELOAD, "utf8");

    const bundleSource = readFileSync(bundlePath, "utf8");
    expect(bundleSource).not.toContain("homeharvest.py");
    expect(bundleSource).not.toContain("HOME_SCOUT_PYTHON");
    const srcSections = bundleSource
      .split(/(?=^\/\/ (?:src|node_modules)\/)/m)
      .filter((s) => s.startsWith("// src/"));
    expect(srcSections.length).toBeGreaterThan(0);
    for (const section of srcSections) {
      expect(section).not.toContain("child_process");
    }

    const helpRes = await runNode([bundlePath, "--help"]);
    expect(helpRes.code).toBe(0);
    expect(helpRes.stderr).toBe("");
    expect(helpRes.stdout).toContain("scout");
    expect(helpRes.stdout).toContain("inspect");

    const invalidScoutRes = await runNode([bundlePath, "scout", "--json"]);
    expect(invalidScoutRes.code).toBe(2);
    expect(invalidScoutRes.stdout).toBe("");
    const parsedErr = JSON.parse(invalidScoutRes.stderr) as { error: string; message: string };
    expect(parsedErr.error).toBe("INVALID_ARGS");
    expect(parsedErr.message).toContain("--location");

    const scoutRes = await runNode([
      "--import",
      preloadPath,
      bundlePath,
      "scout",
      "--location",
      "Bellevue, WA",
      "--max-price",
      "1200000",
      "--min-sqft",
      "1800",
      "--limit",
      "2",
      "--json",
    ]);
    expect(scoutRes.code).toBe(0);
    expect(scoutRes.stderr).toBe("");
    const scoutJson = JSON.parse(scoutRes.stdout) as {
      count: number;
      homes: Array<{ id: string; address: string; sqft: number; price: { effective: number } }>;
    };
    expect(scoutJson.count).toBe(1);
    expect(scoutJson.homes[0]?.id).toBe("homeharvest:1001");
    expect(scoutJson.homes[0]?.address).toBe("100 Main St, Bellevue, WA 98004");
    expect(scoutJson.homes[0]?.sqft).toBe(2100);
    expect(scoutJson.homes[0]?.price.effective).toBe(995000);

    const inspectRes = await runNode([
      "--import",
      preloadPath,
      bundlePath,
      "inspect",
      "homeharvest:1001",
      "--json",
    ]);
    expect(inspectRes.code).toBe(0);
    expect(inspectRes.stderr).toBe("");
    const inspectJson = JSON.parse(inspectRes.stdout) as {
      id: string;
      description: string;
      features: { hasPool: boolean; parking: string; hoaFee: number };
      locationDetails: { county: string; neighborhoods: string; zipCode: string };
    };
    expect(inspectJson.id).toBe("homeharvest:1001");
    expect(inspectJson.description).toBe("Bright Bellevue home with heated pool.");
    expect(inspectJson.features.hasPool).toBe(true);
    expect(inspectJson.features.parking).toBe("2-car garage");
    expect(inspectJson.features.hoaFee).toBe(120);
    expect(inspectJson.locationDetails).toEqual({
      neighborhoods: "Downtown",
      county: "King",
      zipCode: "98004",
    });
  });
});
