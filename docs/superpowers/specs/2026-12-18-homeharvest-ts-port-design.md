# HomeHarvest TypeScript Port Design

- Date: 2026-12-18
- Intent: [intent/2026-12-15-chatgpt-home-scouting.md](../../../intent/2026-12-15-chatgpt-home-scouting.md)
- Related Specs:
  - [docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md](./2026-12-15-home-scouting-cli-design.md)
  - [docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md](./2026-12-18-chatgpt-skill-bundler-design.md)
- Status: Draft (pending review)

## Overview

This design ports the Realtor.com scraping logic from Python `ZacharyHampton/HomeHarvest` into TypeScript so `home-scout` can be distributed via the plugin marketplace as a single, zero-Python Node.js ESM bundle (`scripts/home-scout.mjs`). Both `scripts/homeharvest.py` and `scripts/requirements.txt` are removed from the bundled plugin.

The HTTP transport uses `ky`, a small pure-ESM HTTP client built on standard `fetch` (no native TLS addons, bundled cleanly by `Bun.build({ target: "node", format: "esm" })`), which provides request timeouts, exponential backoff with jitter, and `Retry-After` handling out of the box.

## Architecture

The port is organized into three focused provider modules plus packaging and documentation updates:

1. **Realtor.com GraphQL Queries (`src/providers/realtor-queries.ts`)**
   - Endpoint: `https://www.realtor.com/frontdoor/graphql`.
   - `DEFAULT_HEADERS` matching upstream HomeHarvest:
     - `Content-Type: application/json`
     - `Accept: */*`, `Accept-Language: en-US,en;q=0.9`, `Cache-Control: no-cache`, `Pragma: no-cache`
     - `Origin: https://www.realtor.com`, `Referer: https://www.realtor.com/`
     - `rdc-client-name: RDC_WEB_SRP_FS_PAGE`, `rdc-client-version: 3.0.2515`
     - `x-is-bot: false`
     - Standard Chrome `User-Agent` and `sec-ch-ua*` / `sec-fetch-*` headers
   - `minifyQuery(query)`: collapses whitespace runs to single spaces before sending.
   - Three minimal GraphQL operations selecting only the fields `home-scout` consumes:
     - `Search_suggestions` (`search_suggestions(search_input: $searchInput)`): selects `geo_results { text geo { _id mpr_id area_type city state_code postal_code centroid { lat lon } } }`.
     - `GetHomeSearch` (`home_search(query: { search_location: $search_location, status: ... }, bucket: { sort: "fractal_v1.1.3_fr" }, limit: 200, offset: $offset)`): selects `count`, `total`, and `results` containing `property_id`, `href`, `status`, `flags { is_pending is_contingent }`, `list_price`, `current_estimates { estimate }`, `description { sqft beds baths_full baths_half lot_sqft year_built garage text }`, `hoa { fee }`, `tags`, `location { address { line street_number street_direction street_name street_suffix unit city state_code postal_code coordinate { lat lon } } county { name } neighborhoods { name } }`, `primary_photo(https: true) { href }`, and `source { listing_id }`.
     - `GetHomeDetails` (`home(property_id: $property_id)`): selects the same property fields, querying `estimates { currentValues: current_values { estimate } }` instead of `current_estimates`.

2. **Realtor.com GraphQL Client (`src/providers/realtor-client.ts`)**
   - Built on `ky`:
     ```ts
     ky.create({
       timeout: 20_000,
       retry: {
         limit: 3,
         methods: ["post"],
         statusCodes: [429, 500, 502, 503, 504],
         retryOnTimeout: true,
         jitter: true,
         backoffLimit: 30_000,
       },
       headers: DEFAULT_HEADERS,
       fetch,
     });
     ```
   - Accepts injectable `fetch` and `retry` overrides for fast, deterministic unit tests.
   - Maps `ky` `HTTPError` (`403` blocked/forbidden, `429` rate-limited after retries, other `4xx`/`5xx`) and `TimeoutError`/network errors into `AppError("UPSTREAM_ERROR", ...)`. Fails fast on `403` and non-retryable `4xx` responses because they are excluded from `retry.statusCodes`.
   - Exposes three operations:
     - `searchSuggestions(term)`: posts `Search_suggestions` and returns the first `geo_result` normalized to `{ text, areaType, mprId, centroid }`, resolving `mprId` from `geo.mpr_id` or stripping an `addr:` prefix from `geo._id`. Returns `null` if there are no matches.
     - `homeSearch({ locationText, includeOffMarket, limit })`: maps `includeOffMarket: true` to `[for_sale, off_market, sold]` (Realtor.com returns pending and contingent listings under `for_sale` with `flags.is_pending` / `flags.is_contingent`) and `false` to `[for_sale]`. Runs sequential pagination in pages of `200` using the pure helpers `pageTakeCount` and `shouldFetchNextPage`. If page 1 fails, throws `UPSTREAM_ERROR`; if a subsequent page fails after page 1 succeeded, stops early and returns the partial results collected so far.
     - `getHomeDetails(propertyId)`: posts `GetHomeDetails` and returns the raw home object, or `null` when absent.

3. **HomeHarvest Provider (`src/providers/homeharvest.ts`)**
   - Retains `HomeHarvestProvider implements PropertyProvider`, replacing `node:child_process` `spawn("python3", ...)` with `RealtorClient` (constructor accepts `{ client?: RealtorClient; fetch?: typeof fetch }`).
   - `scout(query)`: calls `searchSuggestions(query.location)` and returns `[]` on no match. If `areaType === "address"` and `mprId` is present, calls `getHomeDetails(mprId)`; otherwise calls `homeSearch({ locationText, includeOffMarket, limit })` and normalizes each record into `HomeSummary`.
   - `inspect(idOrUrl)`: resolves the target via `resolveInspectTarget(idOrUrl)` (strips optional `homeharvest:` prefix; numeric IDs matching `/^\d+$/` or Realtor.com detail URLs containing `/_M(\d+)-?(\d+)/` dispatch directly to `getHomeDetails(propertyId)`). Otherwise calls `searchSuggestions(query)` -> if `areaType === "address"` and `mprId`, calls `getHomeDetails(mprId)`; else falls back to `homeSearch({ locationText, includeOffMarket: true, limit: 1 })`. Returns `null` when nothing matches so the CLI emits `NOT_FOUND`.
   - Preserves the exact `HomeSummary` and `HomeDetails` output contract:
     - Photo upscaling (`s.jpg` -> `od-w480_h360_x2.webp?w=1080&q=75`)
     - Effective pricing via `resolveEffectivePrice`
     - AVM extraction from `current_estimates[0].estimate` or `estimates.currentValues[0].estimate`
     - Bath count computation (`full + half * 0.5`)
     - Comma-joined `neighborhoods`
     - `hasPool` heuristic (`true` if tags/description mention a pool, else `null`)

4. **Single-Bundle Packaging & Docs Cleanup (`src/bundler/`, `skills/`, `plugins/`, `README.md`, `NOTES.md`)**
   - Delete `src/providers/homeharvest.py`.
   - Update `src/bundler/build.ts` and `src/bundler/validation.ts` to inject and require **only** `scripts/home-scout.mjs` (removing `helperPath`, `requirementsContent`, `scripts/homeharvest.py`, and `scripts/requirements.txt`).
   - Update `skills/scouting-homes/references/home-scout-cli.md`, `README.md`, and `NOTES.md` to remove Python, `pip`, and `HOME_SCOUT_PYTHON` prerequisites.
   - Rebuild the plugin via `mise run bundle` so `plugins/home-scout/skills/scouting-homes/scripts/` contains only `home-scout.mjs`.

### Bundle Layout (per skill)

```text
<out-dir>/<name>/                  (and <out-dir>/<name>.zip)
├── SKILL.md                       # Copied verbatim from <skills-dir>/<name>/
├── ...                            # All other skill files (e.g., references/)
└── scripts/
    └── home-scout.mjs             # Single-file zero-Python Node.js ESM bundle
```

## Pure Rules

### Listing Status Normalization

When normalizing a Realtor.com listing into `ListingStatus` (`ForSale`, `Pending`, `Sold`, `OffMarket`):
- If `isPending` is `true`, the status always resolves to `Pending` regardless of the raw status or `isContingent`.
- If `isContingent` is `true`, the status always resolves to `Pending` regardless of the raw status.
- When neither `isPending` nor `isContingent` is `true`, the normalized raw status is preserved unchanged.

Laws: `pending_flag_overrides_status`, `contingent_flag_overrides_status`, `unflagged_preserves_status`

### Inspect Target Dispatch

After stripping an optional `homeharvest:` prefix from the `inspect` argument:
- Any numeric property ID dispatches directly to `DirectId` (`GetHomeDetails`).
- Any Realtor.com detail URL containing an `_M...` property ID dispatches directly to `DirectId` (`GetHomeDetails`).
- All other inputs (addresses, slugs, free text) dispatch to `SearchFallback` (`Search_suggestions` -> `GetHomeDetails` when an address `mprId` resolves, otherwise `GetHomeSearch` with `limit: 1`).

Laws: `direct_id_dispatches_to_home_details`, `realtor_url_dispatches_to_home_details`, `other_input_dispatches_to_search`

### Pagination Capping and Continuation

Sequential pagination in `homeSearch` relies on two pure arithmetic helpers:
- `pageTakeCount(fetched, limit, pageLen) = min(max(limit - fetched, 0), pageLen)`:
  - Whenever `fetched <= limit`, taking `pageTakeCount` items never pushes total fetched past `limit` (`fetched + taken <= limit`).
  - `taken` never exceeds `pageLen`.
  - When a page fits within remaining capacity (`fetched + pageLen <= limit`), all `pageLen` items are taken.
  - When a page exceeds remaining capacity (`limit = fetched + remaining` and `pageLen = remaining + extra`), exactly `remaining` items are taken.
- `shouldFetchNextPage(fetched, total, limit, pageSize, lastPageLen)`:
  - Returns `false` whenever `fetched >= limit`, `fetched >= total`, `lastPageLen == 0`, or `pageSize == 0`.
  - Returns `true` when `fetched < limit`, `fetched < total`, `pageSize > 0`, and `lastPageLen > 0`.

Laws: `page_take_respects_limit`, `page_take_respects_page_len`, `page_take_exact_when_page_fits`, `page_take_fills_remaining_when_page_exceeds`, `stop_paging_at_or_past_limit`, `stop_paging_at_or_past_total`, `stop_paging_on_empty_page`, `stop_paging_on_zero_page_size`, `continue_paging_when_more_needed`

### Required Skill Assets

Updating the approved bundler rule per partner approval: every packaged skill bundle must include `scripts/home-scout.mjs`. The legacy Python helper (`scripts/homeharvest.py`) and `scripts/requirements.txt` are no longer injected or required.

Laws: `required_assets_iff_cli_present`

### Aggregate Bundle Validity

Updating the approved bundler rule per partner approval: a skill bundle is valid if and only if all six checks pass simultaneously:
1. `passesFileCount`
2. `allFileSizesWithin`
3. `passesZipSize`
4. `passesManifest`
5. `passesPathSafety`
6. `hasRequiredAssets(hasCli)`

Laws: `valid_bundle_iff_all_pass`

## Data Flow

1. **`scout` command:**
   a. `HomeHarvestProvider.scout(query)` calls `client.searchSuggestions(query.location)`.
   b. If no geo result is returned, returns `[]`.
   c. If `areaType === "address"` and `mprId` is present, calls `client.getHomeDetails(mprId)` and normalizes `[home]` (or `[]` if `null`).
   d. Otherwise calls `client.homeSearch({ locationText: suggestion.text, includeOffMarket: query.includeOffMarket, limit: query.limit })`, paginating sequentially in chunks of 200 bounded by `pageTakeCount` and `shouldFetchNextPage`.
   e. Normalizes raw GraphQL records into `HomeSummary[]`.
2. **`inspect` command:**
   a. `HomeHarvestProvider.inspect(idOrUrl)` strips any `homeharvest:` prefix and classifies the target via `resolveInspectTarget`.
   b. On `DirectId`, calls `client.getHomeDetails(propertyId)`.
   c. On `SearchFallback`, calls `client.searchSuggestions(query)`. If `areaType === "address"` and `mprId` is present, calls `client.getHomeDetails(mprId)`; otherwise calls `client.homeSearch({ locationText: suggestion.text, includeOffMarket: true, limit: 1 })`.
   d. Normalizes the first record into `HomeDetails`, or returns `null` (CLI emits `NOT_FOUND`).

## Error Handling

- **403 Forbidden / non-retryable 4xx:** Excluded from `ky` `retry.statusCodes`, so `RealtorClient` fails fast and throws `AppError("UPSTREAM_ERROR", ...)` with status and reason.
- **429 Rate Limit / 5xx / timeout:** Retried by `ky` up to 3 times with exponential backoff, jitter, and `Retry-After` support (20s per-request timeout, 30s backoff cap). If page 1 still fails after retries, throws `AppError("UPSTREAM_ERROR", ...)`. If a later page fails during `homeSearch` pagination after page 1 succeeded, stops pagination and returns the partial results collected so far.
- **Missing or malformed GraphQL payload:** Returns `null` (for `searchSuggestions` / `getHomeDetails`) or stops pagination cleanly without crashing on null nested fields.
- **Unknown `inspect` target:** Returns `null`, and the CLI exits with `NOT_FOUND` (code `1`).
- **Missing Python:** No longer applicable; Python is not invoked or required anywhere.

## Testing & Verification

1. **Bend proof gate:** Both `bend spec/PROOF.bend` and `bend spec/PROOF.bend --verdict` must print `ALL PROOFS CHECK`.
2. **Differential property tests against compiled Bend models:**
   - Add `spec/laws/realtor-harness.bend` compiled to `dist/realtor-model.mjs` and `tests/realtor.prop.test.ts` using `fast-check` to assert `src/providers/realtor-client.ts` and `src/providers/homeharvest.ts` match `spec/laws/realtor.bend` across generated inputs.
   - Update `spec/laws/bundler-harness.bend` and `tests/bundler.prop.test.ts` for the single-asset `hasRequiredAssets(hasCli)` / `isValidBundle` signature.
3. **Provider & client unit tests (`tests/providers.test.ts`):** Test `RealtorClient` GraphQL query construction, `ky` retry/fail-fast behavior (403 fail-fast, 429/5xx retry + exhaustion), partial pagination survival after page 1 succeeds, direct `property_id` and `_M...` URL `inspect` dispatch, address/slug fallback, and normalization of `HomeSummary` / `HomeDetails`.
4. **Standalone Node.js compatibility test (`tests/node-compat.test.ts`):** Build the single `home-scout.mjs` bundle with `Bun.build({ target: "node", format: "esm" })`, verify zero Python files are needed or shipped, and run `node home-scout.mjs --help`, `scout`, and `inspect` against a local mock HTTP server / injected endpoint.
5. **Live smoke test:** Run `node plugins/home-scout/skills/scouting-homes/scripts/home-scout.mjs scout --location "Bellevue, WA" --max-price 1200000 --min-sqft 1800 --limit 5 --json` and `inspect` on a returned ID/URL.

## Laws

The pure Realtor provider rules are modeled in [spec/laws/realtor.bend](../../../spec/laws/realtor.bend), the updated bundler required-assets rule is modeled in [spec/laws/bundler.bend](../../../spec/laws/bundler.bend), and all laws and proofs live in [spec/LAWS.bend](../../../spec/LAWS.bend) and [spec/PROOF.bend](../../../spec/PROOF.bend).

The approved bundler laws `required_assets_iff_all_present` and `valid_bundle_iff_all_pass` are updated per partner approval to require only `scripts/home-scout.mjs` (removing `has_helper` and `has_requirements`). All existing scouting laws and all other bundler laws remain unchanged.

The following existential witness law confirms that the premise on `page_take_respects_limit` is reachable with realistic non-empty values:
- `some_page_take_within_limit` (witness: `fetched = 20n`, `limit = 100n`)

There are no behavioral (multi-actor, concurrency, or crash-recovery) rules in this design, as `home-scout` performs sequential single-process requests per invocation; therefore no FizzBee `.fizz` spec is needed.
