import { describe, expect, it } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AppError } from "../src/domain/errors";
import type { HomeDetails, HomeSummary, PropertyProvider } from "../src/domain/types";
import { createMcpServer } from "../src/mcp-server";

const SAMPLE_HOME: HomeSummary = {
  id: "homeharvest:123",
  url: "https://www.realtor.com/realestateandhomes-detail/123-Main-St_M123",
  primaryPhoto: null,
  address: "123 Main St, Lathrop, CA 95330",
  status: "for_sale",
  price: { effective: 500000, source: "list_price", listPrice: 500000, avm: null },
  sqft: 1800,
  beds: 3,
  baths: 2,
  yearBuilt: 2018,
  lotSqft: 5000,
  distanceMiles: null,
  lat: 37.8227,
  lng: -121.2766,
};

const SAMPLE_DETAILS: HomeDetails = {
  ...SAMPLE_HOME,
  description: "Bright single-story home with backyard patio.",
  features: {
    hasPool: true,
    parking: "2-car garage",
    lotSqft: 5000,
    hoaFee: 0,
    tags: ["pool", "garage_2_or_more"],
  },
  locationDetails: {
    neighborhoods: "River Islands",
    county: "San Joaquin",
    zipCode: "95330",
  },
};

function makeFakeProvider(overrides: Partial<PropertyProvider> = {}): PropertyProvider {
  return {
    scout: async () => [SAMPLE_HOME],
    inspect: async (idOrUrl: string) =>
      idOrUrl.includes("missing") ? null : SAMPLE_DETAILS,
    ...overrides,
  };
}

async function connectTestClient(provider = makeFakeProvider()) {
  const server = createMcpServer({
    provider,
    geocode: async () => ({ label: "Work", lat: 37.8227, lng: -121.2766 }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

describe("home-scout MCP server", () => {
  it("lists scout and inspect tools", async () => {
    const { client, close } = await connectTestClient();
    try {
      const res = await client.listTools();
      const names = res.tools.map((t) => t.name).sort();
      expect(names).toEqual(["inspect", "scout"]);
    } finally {
      await close();
    }
  });

  it("executes scout and returns filtered JSON payload", async () => {
    const { client, close } = await connectTestClient();
    try {
      const res = await client.callTool({
        name: "scout",
        arguments: { location: "Lathrop, CA", maxPrice: 600000, limit: 5 },
      });
      expect(res.isError).toBeFalsy();
      const text = (res.content as Array<{ type: string; text: string }>)[0]?.text;
      const parsed = JSON.parse(text);
      expect(parsed.count).toBe(1);
      expect(parsed.homes[0].id).toBe("homeharvest:123");
    } finally {
      await close();
    }
  });

  it("returns INVALID_ARGS when scout lacks location and work", async () => {
    const { client, close } = await connectTestClient();
    try {
      const res = await client.callTool({ name: "scout", arguments: {} });
      expect(res.isError).toBe(true);
      const text = (res.content as Array<{ type: string; text: string }>)[0]?.text;
      expect(JSON.parse(text).error).toBe("INVALID_ARGS");
    } finally {
      await close();
    }
  });

  it("returns INVALID_ARGS when maxDistanceMiles is given without work", async () => {
    const { client, close } = await connectTestClient();
    try {
      const res = await client.callTool({
        name: "scout",
        arguments: { location: "Lathrop, CA", maxDistanceMiles: 10 },
      });
      expect(res.isError).toBe(true);
      const text = (res.content as Array<{ type: string; text: string }>)[0]?.text;
      expect(JSON.parse(text).error).toBe("INVALID_ARGS");
    } finally {
      await close();
    }
  });

  it("executes inspect and computes distanceMiles when work is provided", async () => {
    const { client, close } = await connectTestClient();
    try {
      const res = await client.callTool({
        name: "inspect",
        arguments: { idOrUrl: "homeharvest:123", work: "37.8227,-121.2766" },
      });
      expect(res.isError).toBeFalsy();
      const text = (res.content as Array<{ type: string; text: string }>)[0]?.text;
      const parsed = JSON.parse(text);
      expect(parsed.distanceMiles).toBe(0);
      expect(parsed.features.hasPool).toBe(true);
    } finally {
      await close();
    }
  });

  it("returns NOT_FOUND when inspect target is missing", async () => {
    const { client, close } = await connectTestClient();
    try {
      const res = await client.callTool({
        name: "inspect",
        arguments: { idOrUrl: "homeharvest:missing" },
      });
      expect(res.isError).toBe(true);
      const text = (res.content as Array<{ type: string; text: string }>)[0]?.text;
      expect(JSON.parse(text).error).toBe("NOT_FOUND");
    } finally {
      await close();
    }
  });

  it("preserves PROVIDER_UNAVAILABLE code from provider", async () => {
    const { client, close } = await connectTestClient(
      makeFakeProvider({
        scout: async () => {
          throw new AppError("PROVIDER_UNAVAILABLE", "upstream down", 1);
        },
      })
    );
    try {
      const res = await client.callTool({
        name: "scout",
        arguments: { location: "Lathrop, CA" },
      });
      expect(res.isError).toBe(true);
      const text = (res.content as Array<{ type: string; text: string }>)[0]?.text;
      expect(JSON.parse(text).error).toBe("PROVIDER_UNAVAILABLE");
    } finally {
      await close();
    }
  });
});
