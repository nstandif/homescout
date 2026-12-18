import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AppError } from "../domain/errors";
import { resolveEffectivePrice } from "../domain/scouting";
import type {
  HomeDetails,
  HomeSummary,
  ListingStatus,
  PropertyProvider,
  ProviderScoutQuery,
} from "../domain/types";

export interface HelperResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export type HelperRunner = (args: string[]) => Promise<HelperResult>;

type RawRecord = Record<string, unknown>;

function asNum(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.trim() !== "" ? val.trim() : null;
}

function normalizeStatus(raw: unknown): ListingStatus {
  const s = typeof raw === "string" ? raw.toLowerCase() : "";
  if (s.includes("for_sale") || s === "for sale") return "for_sale";
  if (s.includes("pending") || s.includes("contingent")) return "pending";
  if (s.includes("sold")) return "sold";
  return "off_market";
}

function computeBaths(raw: RawRecord): number | null {
  const full = asNum(raw.full_baths);
  const half = asNum(raw.half_baths);
  if (full !== null || half !== null) {
    return (full ?? 0) + (half ?? 0) * 0.5;
  }
  return asNum(raw.baths);
}

function normalizeSummary(raw: RawRecord): HomeSummary {
  const status = normalizeStatus(raw.status);
  const listPrice = asNum(raw.list_price);
  const avm = asNum(raw.estimated_value);
  const resolved = resolveEffectivePrice({ status, listPrice, avm });
  const rawId = asStr(raw.property_id) ?? asStr(raw.mls_id) ?? "unknown";

  return {
    id: rawId.startsWith("homeharvest:") ? rawId : `homeharvest:${rawId}`,
    url: asStr(raw.property_url),
    primaryPhoto: asStr(raw.primary_photo),
    address:
      asStr(raw.formatted_address) ??
      ([asStr(raw.street), asStr(raw.city), asStr(raw.state), asStr(raw.zip_code)]
        .filter(Boolean)
        .join(", ") || "Unknown address"),
    status,
    price: {
      effective: resolved?.value ?? null,
      source: resolved?.source ?? null,
      listPrice,
      avm,
    },
    sqft: asNum(raw.sqft),
    beds: asNum(raw.beds),
    baths: computeBaths(raw),
    yearBuilt: asNum(raw.year_built),
    lotSqft: asNum(raw.lot_sqft),
    distanceMiles: null,
    lat: asNum(raw.latitude),
    lng: asNum(raw.longitude),
  };
}

function normalizeDetails(raw: RawRecord): HomeDetails {
  const summary = normalizeSummary(raw);
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === "string")
    : [];
  const description = asStr(raw.text);
  const hasPool =
    tags.some((t) => t.toLowerCase().includes("pool")) ||
    (description ? /\bpool\b/i.test(description) : false)
      ? true
      : null;

  const garage = asNum(raw.parking_garage);
  const parking = garage !== null && garage > 0 ? `${garage}-car garage` : null;

  return {
    ...summary,
    description,
    features: {
      hasPool,
      parking,
      lotSqft: summary.lotSqft,
      hoaFee: asNum(raw.hoa_fee),
      tags,
    },
    locationDetails: {
      neighborhoods: asStr(raw.neighborhoods),
      county: asStr(raw.county),
      zipCode: asStr(raw.zip_code),
    },
  };
}

async function defaultRunHelper(args: string[]): Promise<HelperResult> {
  const scriptPath = fileURLToPath(new URL("./homeharvest.py", import.meta.url));
  const venvPython = fileURLToPath(new URL("../../.venv/bin/python3", import.meta.url));
  const pythonBin =
    process.env.HOME_SCOUT_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");

  return new Promise<HelperResult>((resolve, reject) => {
    const proc = spawn(pythonBin, [scriptPath, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    proc.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    proc.on("error", (err) => reject(err));
    proc.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
  });
}

export class HomeHarvestProvider implements PropertyProvider {
  private readonly runHelper: HelperRunner;

  constructor(deps: { runHelper?: HelperRunner } = {}) {
    this.runHelper = deps.runHelper ?? defaultRunHelper;
  }

  private async invoke(args: string[]): Promise<RawRecord[]> {
    const res = await this.runHelper(args);
    if (res.exitCode !== 0) {
      let parsed: { error?: string; message?: string } = {};
      try {
        parsed = JSON.parse(res.stderr) as typeof parsed;
      } catch {
        // stderr was not JSON
      }
      if (res.exitCode === 3 || parsed.error === "PROVIDER_UNAVAILABLE") {
        throw new AppError(
          "PROVIDER_UNAVAILABLE",
          parsed.message ??
            "homeharvest Python package is not installed. Install with: pip install homeharvest"
        );
      }
      throw new AppError(
        "UPSTREAM_ERROR",
        parsed.message ?? (res.stderr.trim() || `Helper exited with code ${res.exitCode}`)
      );
    }

    const payload = JSON.parse(res.stdout) as { records?: RawRecord[] };
    return payload.records ?? [];
  }

  async scout(query: ProviderScoutQuery): Promise<HomeSummary[]> {
    const listingTypes = query.includeOffMarket
      ? "for_sale,off_market,sold,pending"
      : "for_sale";
    const records = await this.invoke([
      "--mode",
      "scout",
      "--location",
      query.location,
      "--listing-types",
      listingTypes,
      "--limit",
      String(query.limit),
    ]);
    return records.map(normalizeSummary);
  }

  async inspect(idOrUrl: string): Promise<HomeDetails | null> {
    const cleanTarget = idOrUrl.replace(/^homeharvest:/, "");
    const records = await this.invoke([
      "--mode",
      "inspect",
      "--location",
      cleanTarget,
      "--limit",
      "1",
    ]);
    if (records.length === 0) {
      return null;
    }
    return normalizeDetails(records[0]!);
  }
}
