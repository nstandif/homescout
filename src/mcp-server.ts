import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  executeInspect,
  executeScout,
  mapErrorToOutcome,
  mapToolOutcome,
  type ScoutDeps,
} from "./core/scout";

const SERVER_NAME = "home-scout";
const SERVER_VERSION = "0.3.0";

function toJsonContent(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function toErrorContent(err: unknown) {
  const { outcome, code, message } = mapErrorToOutcome(err);
  const mapped = mapToolOutcome(outcome);
  return {
    isError: mapped.isError,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ error: code ?? mapped.code, message }),
      },
    ],
  };
}

export function createMcpServer(deps: ScoutDeps = {}): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  server.registerTool(
    "scout",
    {
      description:
        "Search and filter US homes (including off-market, sold, and pending) by price, living area sqft, and straight-line distance to work. Returns summary rows; call inspect on shortlisted candidates before recommending.",
      inputSchema: {
        location: z
          .string()
          .optional()
          .describe("Residential city/state, ZIP, or address to search."),
        work: z
          .string()
          .optional()
          .describe('Work address or literal "lat,lng" for straight-line distance.'),
        maxDistanceMiles: z
          .number()
          .min(0)
          .optional()
          .describe("Maximum straight-line miles from work (requires work)."),
        minPrice: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Minimum effective price (USD)."),
        maxPrice: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Maximum effective price (USD)."),
        minSqft: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Minimum living area (sqft)."),
        maxSqft: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Maximum living area (sqft)."),
        includeOffMarket: z
          .boolean()
          .optional()
          .describe("Include off-market, sold, and pending homes (default true)."),
        limit: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Maximum number of homes to return (default 20)."),
      },
    },
    async (args) => {
      try {
        const result = await executeScout(args, deps);
        return toJsonContent(result);
      } catch (err) {
        return toErrorContent(err);
      }
    }
  );

  server.registerTool(
    "inspect",
    {
      description:
        "Fetch full property description, features (hasPool, parking, lotSqft, hoaFee, tags), and locationDetails (neighborhoods, county, zipCode) for a home.",
      inputSchema: {
        idOrUrl: z
          .string()
          .describe("Property ID, homeharvest:<id>, street address, or Realtor.com URL."),
        work: z
          .string()
          .optional()
          .describe('Optional work address or literal "lat,lng" to include distanceMiles.'),
      },
    },
    async (args) => {
      try {
        const details = await executeInspect(args, deps);
        return toJsonContent(details);
      } catch (err) {
        return toErrorContent(err);
      }
    }
  );

  return server;
}

export async function startStdioServer(deps: ScoutDeps = {}): Promise<void> {
  const server = createMcpServer(deps);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (import.meta.main) {
  void startStdioServer();
}
