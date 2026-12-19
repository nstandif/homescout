# Home Scout Notes

Take-home build for HiringCafe. Decisions favor a clean, verifiable vertical slice and working ChatGPT Agent Skills over hosted infrastructure or heavy operational overhead.

## 1. Architecture & tradeoffs

### ChatGPT integration
Portable Agent Skills + CLI bundle + local stdio MCP server (`plugins/home-scout/mcp.json`, `plugins/home-scout/server/home-scout-mcp.mjs`) using `@modelcontextprotocol/sdk` and shared `scout`/`inspect` core (`src/core/scout.ts`); no remote hosted MCP server.

* **+** No remote server to host for a take-home; works in ChatGPT Desktop via the marketplace manifest (`https://github.com/nstandif/homescout`).
* **~** Connected apps like Zillow/Redfin already cover map/photo browsing; JSON + Markdown snapshots (`primaryPhoto`) handle scouting.
* **-** Local stdio MCP works on Desktop/Codex only (no remote MCP server or custom interactive UI widgets on web/mobile).

### Data source
Direct TypeScript port of `HomeHarvest`'s Realtor.com GraphQL queries behind `PropertyProvider` (`src/providers/homeharvest.ts`, `src/providers/realtor-client.ts`, `src/providers/realtor-queries.ts`) using `ky` + `fetch`.

* **+** Free, no API keys; covers off-market homes, AVMs, sqft, coordinates, descriptions, photos, and tags with zero Python dependency.
* **~** Isolated behind `PropertyProvider` so it can be swapped later.
* **-** Fragile (rate limits, upstream schema drift, ToS).

### Single-bundle runtime
TS/Bun authoring compiled into a single zero-Python Node ESM bundle (`scripts/home-scout.mjs`).

* **+** Fully self-contained Node ESM bundle (`ky`, `commander`, and standard `fetch`) with no Python runtime or `pip` dependencies.
* **~** Authored and tested in Bun/TypeScript, bundled cleanly for Node.js execution inside portable Agent Skills.
* **-** Bundles npm dependencies (`ky`, `commander`) into `scripts/home-scout.mjs` rather than running with zero third-party packages.

### Effective price
`listPrice` when `for_sale` and `> 0`, else positive `avm`, else `null` (`src/domain/scouting.ts`).

* **+** Simple, uniform filtering across for-sale and off-market homes.
* **~** Homes with no price are dropped only when a price filter is active.
* **-** Ignores last-sale price, tax assessments, and AVM confidence bounds.

### Distance to work
OpenStreetMap Nominatim geocode (or literal `"lat,lng"`) + local haversine (`src/domain/scouting.ts`).

* **+** Free, no API keys, deterministic once geocoded.
* **~** Literal `"lat,lng"` bypasses Nominatim completely.
* **-** Straight-line miles only; ignores roads, traffic, transit, and geography.

### Fetch window
Fetch `max(limit * 5, 100)` raw records *before* filtering (`src/cli.ts`).

* **+** Simple single-shot fetch with no pagination logic.
* **~** Works cleanly when scoped to a residential city or ZIP.
* **-** Broad `--location` queries (metro/state) can return `0` matches even when qualifying homes exist.

### ZIP writer & limits
Pure-TS deterministic ZIP via `node:zlib` (`src/bundler/zip.ts`).

* **+** Byte-identical zips (sorted paths, DOS date `1980-01-01`, `0755` for `scripts/*`) with no external `zip` binary.
* **~** Decimal ceilings (`500` files, `25 MB`/file, `50 MB`/zip) stay under both MB and MiB limits.
* **-** Holds entries in memory; sync deflate assumes small skill payloads.

### Frontmatter parser
Hand-rolled `key: value` parser (`src/bundler/validation.ts`).

* **+** Zero extra dependencies, easy to audit.
* **~** Covers standard single-line `name`/`description` frontmatter.
* **-** No multiline `|`/`>` scalars, inline comments, escaped quotes, or nested mappings.

## 2. Verification scope

Core pure rules (effective pricing, criteria filtering, result capping, Realtor status/target/pagination logic, bundler validation invariants, and MCP argument/fetch-limit/error mapping) are modeled in Bend (`spec/LAWS.bend`, `spec/laws/*.bend`, `spec/PROOF.bend`) and cross-checked against TypeScript via `fast-check` differential tests against compiled Bend harnesses.

Outside the formal model: floating-point geometry (`haversineMiles`), string parsing (`parseFrontmatter`), ZIP binary encoding, CLI parsing, and all network I/O.

## 3. Not addressed yet

### School districts
School-district filtering is deferred from the CLI.

**Gap:** `home-scout` cannot filter by school district or return school ratings/assignments.

**Next steps:** Add a school-data provider behind `PropertyProvider` (or enrichment step) so district checks do not rely on `skills/scouting-homes/SKILL.md` falling back to web search or connected apps.

### ChatGPT runtime wiring
Verified working in ChatGPT Desktop on `v0.3.0` via the plugin marketplace (`https://github.com/nstandif/homescout`) with the local stdio MCP server (`plugins/home-scout/server/home-scout-mcp.mjs`).

**Remaining gap:** Web/mobile ChatGPT environments cannot run the local stdio MCP process; testing the skills-only CLI zip upload inside a remote ChatGPT container is still unverified.

### Commute times
Distance filtering currently measures straight-line miles only.

**Gap:** Roads, traffic, transit, and geography are ignored when ranking or filtering by `--max-distance`.

**Next steps:** Integrate an optional routing API (e.g., OSRM, Google Maps, or Mapbox) for driving/transit commute estimates.

### Pagination
`scout` runs a single unpaginated fetch before filtering.

**Gap:** Broad `--location` queries can return sparse or empty results even when qualifying homes exist beyond the `max(limit * 5, 100)` window.

**Next steps:** Add pagination or automatic window expansion and warn callers when results are truncated.

### Nominatim hardening
Realtor.com requests now use `ky` timeouts and retries (`src/providers/realtor-client.ts`), but live calls to Nominatim still use plain `fetch` (`src/providers/nominatim.ts`).

**Gap:** `src/providers/nominatim.ts` does not enforce request timeouts, retries, or Nominatim's 1 req/s rate limit.

**Next steps:**
* Add request timeouts, retry/backoff, and a 1 req/s limiter for Nominatim (plus disambiguation beyond the first hit).

### Feature extraction & TTY parity
Structured details are minimal and inconsistent between JSON and TTY output.

**Gap:** `hasPool` is a tag/`/\bpool\b/i` heuristic (`true` or `null`) that can false-positive on phrases like `"community pool"` or `"pool room"`, richer fields (basement, fireplace, HVAC, views, zoning) are omitted, and TTY `inspect` drops several fields.

**Next steps:**
* Tighten pool detection and extract additional structured property attributes.
* Bring TTY `inspect` in `src/formatters/output.ts` to parity with JSON output (`hasPool`, `parking`, `lotSqft`, `hoaFee`, `neighborhoods`, `county`, `zipCode`).

### Reliability & fallbacks
Everything depends on a single live scraping provider.

**Gap:** Only `HomeHarvestProvider` exists, with no caching, staleness metadata, or automated live smoke checks.

**Next steps:**
* Add a local cache with timestamps/staleness metadata for AVMs and listing statuses.
* Add a fallback `PropertyProvider` and a manual smoke-check script against live Realtor.com and Nominatim.

### Bundler edge cases
Packaging works for the happy path but leaves a few sharp edges.

**Gap:** Dotfiles fail the entire bundle, and skills are zipped separately with no cross-skill dependency check.

**Next steps:**
* Support an ignore list (or `.skillignore`) so files like `.DS_Store` do not trigger `HIDDEN_PATH`.
* Check cross-skill references (e.g., `scouting-homes` requiring `home-scout-cli`) or offer a combined bundle mode.
