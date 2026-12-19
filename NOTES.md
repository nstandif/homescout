# Home Scout Notes

Take-home build for HiringCafe. Decisions favor a clean, verifiable vertical slice and working ChatGPT Agent Skills over hosted infrastructure or heavy operational overhead.

## 1. Architecture & tradeoffs

### ChatGPT integration
Portable Agent Skills + CLI bundle, no remote MCP server.

* **+** No server to build or host for a take-home.
* **~** Connected apps like Zillow/Redfin already cover map/photo browsing; JSON + Markdown snapshots (`primaryPhoto`) handle scouting.
* **-** No custom interactive UI widgets inside ChatGPT (would require building and hosting a remote MCP server—overkill for an agent workflow).

### Data source
`HomeHarvest` (Realtor.com scraping) behind `PropertyProvider` (`src/providers/homeharvest.py`).

* **+** Free, no API keys; covers off-market homes, AVMs, sqft, coordinates, descriptions, photos, and tags.
* **~** Isolated behind `PropertyProvider` so it can be swapped later.
* **-** Fragile (rate limits, upstream schema drift, ToS) and requires Python + `homeharvest` at runtime.

### Runtime split
TS/Bun authoring, Node ESM bundle (`scripts/home-scout.mjs`), Python subprocess.

* **+** Zero-dependency JS bundle via `node:child_process` and `fileURLToPath` (no Bun-only APIs).
* **~** Supports `.venv/bin/python3` and `HOME_SCOUT_PYTHON` overrides.
* **-** Not fully self-contained; still needs Python and `pip install -r scripts/requirements.txt`.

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

Core pure rules (effective pricing, criteria filtering, result capping, and bundler validation invariants) are modeled in Bend (`spec/LAWS.bend`, `spec/laws/*.bend`, `spec/PROOF.bend`) and cross-checked against TypeScript via `fast-check` differential tests against compiled Bend harnesses.

Outside the formal model: floating-point geometry (`haversineMiles`), string parsing (`parseFrontmatter`), ZIP binary encoding, CLI parsing, and all network/subprocess I/O.

## 3. Not addressed yet

### School districts
School-district filtering is deferred from the CLI.

**Gap:** `home-scout` cannot filter by school district or return school ratings/assignments.

**Next steps:** Add a school-data provider behind `PropertyProvider` (or enrichment step) so district checks do not rely on `skills/scouting-homes/SKILL.md` falling back to web search or connected apps.

### ChatGPT runtime wiring
The bundler produces validated zips, but deployment inside ChatGPT is unverified.

**Gap:** The bundled skills have not been uploaded or tested in an actual ChatGPT container.

**Next steps:** Confirm whether the ChatGPT runtime can install `homeharvest` and reach Realtor.com and Nominatim over outbound network, then document the exact setup flow.

### Commute times
Distance filtering currently measures straight-line miles only.

**Gap:** Roads, traffic, transit, and geography are ignored when ranking or filtering by `--max-distance`.

**Next steps:** Integrate an optional routing API (e.g., OSRM, Google Maps, or Mapbox) for driving/transit commute estimates.

### Pagination
`scout` runs a single unpaginated fetch before filtering.

**Gap:** Broad `--location` queries can return sparse or empty results even when qualifying homes exist beyond the `max(limit * 5, 100)` window.

**Next steps:** Add pagination or automatic window expansion and warn callers when results are truncated.

### `inspect` resolution
Single-property lookups reuse `scrape_property(location=..., limit=1)`.

**Gap:** `property_id` lookups can return `NOT_FOUND` instead of resolving directly.

**Next steps:**
* Try direct ID lookup where supported by `HomeHarvest`.
* Fall back automatically to `address` or `url` before returning `NOT_FOUND`.

### Network & subprocess hardening
Live calls to Nominatim and Python assume the happy path.

**Gap:** Neither `src/providers/nominatim.ts` nor `defaultRunHelper` in `src/providers/homeharvest.ts` enforces timeouts, retries, or rate limiting.

**Next steps:**
* Add request timeouts, retry/backoff, and a 1 req/s limiter for Nominatim (plus disambiguation beyond the first hit).
* Add a subprocess timeout and validate JSON output cleanly in `defaultRunHelper` when exit code is `0`.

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
Packaging works for the happy path on Unix but leaves several sharp edges.

**Gap:** Dependencies are unpinned, dotfiles fail the entire bundle, skills are zipped separately with no dependency check, and venv discovery assumes Unix paths.

**Next steps:**
* Pin `homeharvest` in `scripts/requirements.txt`.
* Support an ignore list (or `.skillignore`) so files like `.DS_Store` do not trigger `HIDDEN_PATH`.
* Check cross-skill references (e.g., `scouting-homes` requiring `home-scout-cli`) or offer a combined bundle mode.
* Support Windows venv layout (`.venv\Scripts\python.exe`) alongside `.venv/bin/python3`.
