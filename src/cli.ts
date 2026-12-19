#!/usr/bin/env bun
import { Command, CommanderError } from "commander";
import { AppError } from "./domain/errors";
import {
  haversineMiles,
  matchesCriteria,
  sortAndLimitHomes,
} from "./domain/scouting";
import type {
  HomeSummary,
  PropertyProvider,
  ScoutCriteria,
  WorkLocation,
} from "./domain/types";
import {
  formatInspectOutput,
  formatScoutOutput,
} from "./formatters/output";
import { HomeHarvestProvider } from "./providers/homeharvest";
import { parseOrGeocodeLocation } from "./providers/nominatim";

export interface CliDeps {
  provider?: PropertyProvider;
  geocode?: (query: string) => Promise<WorkLocation>;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  isTTY?: boolean;
  throwOnError?: boolean;
}

function parseOptionalInt(val: string): number {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 0) {
    throw new AppError("INVALID_ARGS", `Expected non-negative integer, got "${val}"`, 2);
  }
  return n;
}

function parseOptionalNumber(val: string): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) {
    throw new AppError("INVALID_ARGS", `Expected non-negative number, got "${val}"`, 2);
  }
  return n;
}

function withDistance(
  home: HomeSummary,
  workLocation: WorkLocation | null
): HomeSummary {
  if (!workLocation || home.lat === null || home.lng === null) {
    return home;
  }
  const miles = Number(
    haversineMiles({ lat: home.lat, lng: home.lng }, workLocation).toFixed(2)
  );
  return { ...home, distanceMiles: miles };
}

function emitError(
  err: unknown,
  useJson: boolean,
  stderr: (text: string) => void
): number {
  if (err instanceof AppError) {
    stderr(
      useJson
        ? JSON.stringify({ error: err.code, message: err.message }) + "\n"
        : `Error [${err.code}]: ${err.message}\n`
    );
    return err.exitCode;
  }
  const message = err instanceof Error ? err.message : String(err);
  stderr(
    useJson
      ? JSON.stringify({ error: "UNKNOWN_ERROR", message }) + "\n"
      : `Error: ${message}\n`
  );
  return 1;
}

export function createProgram(deps: CliDeps = {}): Command {
  const provider = deps.provider ?? new HomeHarvestProvider();
  const geocode = deps.geocode ?? ((q: string) => parseOrGeocodeLocation(q));
  const stdout = deps.stdout ?? ((s: string) => process.stdout.write(s + "\n"));
  const stderr = deps.stderr ?? ((s: string) => process.stderr.write(s));
  const isTTY = deps.isTTY ?? Boolean(process.stdout.isTTY);

  const program = new Command();
  program
    .name("home-scout")
    .description("Scout US homes (including off-market) for ChatGPT")
    .version("0.2.0");

  program
    .command("scout")
    .description("Search and filter US homes by price, sqft, and distance to work")
    .option("--location <query>", "City/state, ZIP, or address to search")
    .option("--work <address-or-latlng>", "Work address or lat,lng for distance")
    .option("--max-distance <miles>", "Max straight-line miles from --work", parseOptionalNumber)
    .option("--min-price <usd>", "Minimum effective price (USD)", parseOptionalInt)
    .option("--max-price <usd>", "Maximum effective price (USD)", parseOptionalInt)
    .option("--min-sqft <sqft>", "Minimum living area (sqft)", parseOptionalInt)
    .option("--max-sqft <sqft>", "Maximum living area (sqft)", parseOptionalInt)
    .option("--include-off-market", "Include off-market and sold homes", true)
    .option("--no-include-off-market", "Only include homes currently for sale")
    .option("--limit <n>", "Maximum number of homes to return", parseOptionalInt, 20)
    .option("--json", "Output JSON", false)
    .action(async (opts: {
      location?: string;
      work?: string;
      maxDistance?: number;
      minPrice?: number;
      maxPrice?: number;
      minSqft?: number;
      maxSqft?: number;
      includeOffMarket: boolean;
      limit: number;
      json: boolean;
    }) => {
      const useJson = opts.json || !isTTY;
      try {
        if (!opts.location && !opts.work) {
          throw new AppError(
            "INVALID_ARGS",
            "Provide at least --location or --work.",
            2
          );
        }
        if (opts.maxDistance !== undefined && !opts.work) {
          throw new AppError(
            "INVALID_ARGS",
            "--max-distance requires --work.",
            2
          );
        }

        const workLocation = opts.work ? await geocode(opts.work) : null;
        const searchLocation = opts.location ?? opts.work!;
        const fetchLimit = Math.max(opts.limit * 5, 100);
        const rawHomes = await provider.scout({
          location: searchLocation,
          includeOffMarket: opts.includeOffMarket,
          limit: fetchLimit,
        });

        const criteria: ScoutCriteria = {
          ...(opts.minPrice !== undefined ? { minPrice: opts.minPrice } : {}),
          ...(opts.maxPrice !== undefined ? { maxPrice: opts.maxPrice } : {}),
          ...(opts.minSqft !== undefined ? { minSqft: opts.minSqft } : {}),
          ...(opts.maxSqft !== undefined ? { maxSqft: opts.maxSqft } : {}),
          ...(opts.maxDistance !== undefined
            ? { maxDistanceMiles: opts.maxDistance }
            : {}),
        };

        const enriched = rawHomes.map((h) => withDistance(h, workLocation));
        const filtered = enriched.filter((h) => matchesCriteria(h, criteria));
        const homes = sortAndLimitHomes(filtered, opts.limit);

        stdout(
          formatScoutOutput(
            {
              query: {
                location: searchLocation,
                includeOffMarket: opts.includeOffMarket,
                minPrice: opts.minPrice,
                maxPrice: opts.maxPrice,
                minSqft: opts.minSqft,
                maxSqft: opts.maxSqft,
                maxDistanceMiles: opts.maxDistance,
                limit: opts.limit,
              },
              workLocation,
              count: homes.length,
              homes,
            },
            useJson
          )
        );
      } catch (err) {
        const code = emitError(err, useJson, stderr);
        if (deps.throwOnError) {
          throw new CommanderError(code, "APP_ERROR", String(err));
        }
        process.exitCode = code;
      }
    });

  program
    .command("inspect")
    .description("Fetch full description and property features for a home")
    .argument("<id-or-url>", "Property ID, homeharvest:<id>, address, or URL")
    .option("--work <address-or-latlng>", "Work address or lat,lng for distance")
    .option("--json", "Output JSON", false)
    .action(async (idOrUrl: string, opts: { work?: string; json: boolean }) => {
      const useJson = opts.json || !isTTY;
      try {
        const workLocation = opts.work ? await geocode(opts.work) : null;
        const details = await provider.inspect(idOrUrl);
        if (!details) {
          throw new AppError("NOT_FOUND", `No property found for "${idOrUrl}"`, 1);
        }
        const withDist = {
          ...details,
          ...withDistance(details, workLocation),
        };
        stdout(formatInspectOutput(withDist, useJson));
      } catch (err) {
        const code = emitError(err, useJson, stderr);
        if (deps.throwOnError) {
          throw new CommanderError(code, "APP_ERROR", String(err));
        }
        process.exitCode = code;
      }
    });

  return program;
}

if (import.meta.main) {
  await createProgram().parseAsync(process.argv);
}
