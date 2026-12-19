# HomeHarvest TypeScript Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port Python `HomeHarvest` (Realtor.com scraping) into TypeScript using `ky` so `home-scout` distributes via the plugin marketplace as a single, zero-Python Node.js ESM bundle (`scripts/home-scout.mjs`).

**Architecture:** Replace the Python subprocess in `HomeHarvestProvider` with a focused `RealtorClient` built on `ky` (pure ESM `fetch` wrapper with timeout, jittered exponential backoff, and `Retry-After` handling) and minimal GraphQL queries (`Search_suggestions`, `GetHomeSearch`, `GetHomeDetails`). Update the bundler, validation rules, Bend harnesses, differential `fast-check` tests, and docs/plugin bundle to ship and require only `scripts/home-scout.mjs`.

**Tech Stack:** TypeScript, Bun, `ky` (pure ESM HTTP client), Commander.js, Bend 2 (`2.0.40`), `fast-check`, Node.js (runtime target for `scripts/home-scout.mjs`).

## Global Constraints

- Single zero-Python Node.js ESM bundle at `scripts/home-scout.mjs` (built via `Bun.build({ target: "node", format: "esm" })`); no `node:child_process`, no `Bun.spawn`, no `import.meta.main` inside the bundle.
- Use `ky` with `timeout: 20_000`, `retry: { limit: 3, methods: ["post"], statusCodes: [429, 500, 502, 503, 504], retryOnTimeout: true, jitter: true, backoffLimit: 30_000 }`, and injectable `fetch` / `retry` overrides for deterministic tests.
- Fail fast on HTTP `403` and non-retryable `4xx` responses (excluded from `retry.statusCodes`), mapping them to `AppError("UPSTREAM_ERROR", ...)`.
- Realtor.com endpoint: `https://www.realtor.com/frontdoor/graphql` with upstream `DEFAULT_HEADERS` (`Content-Type`, `Accept`, `Accept-Language`, `Cache-Control`, `Pragma`, `Origin`, `Referer`, `rdc-client-name: RDC_WEB_SRP_FS_PAGE`, `rdc-client-version: 3.0.2515`, `sec-ch-ua*`, `sec-fetch-*`, `User-Agent`, `x-is-bot: false`).
- Preserve the existing `PropertyProvider`, `HomeSummary`, and `HomeDetails` contract (photo upscaling `s.jpg` -> `od-w480_h360_x2.webp?w=1080&q=75`, `resolveEffectivePrice`, AVM from `current_estimates[0].estimate` or `estimates.currentValues[0].estimate`, `baths = full + half * 0.5`, comma-joined `neighborhoods`, `hasPool` heuristic).
- Do NOT edit `spec/LAWS.bend` (protected approved laws file).
- Bend verification gate in final verification: `bend PROOF.bend` and `bend PROOF.bend --verdict` (run from `spec/`) must both print `ALL PROOFS CHECK`.

---

### Task 1: Add `ky` and implement Realtor.com GraphQL queries & client

**Files:**
- Modify: `package.json`, `bun.lock`
- Create: `src/providers/realtor-queries.ts`
- Create: `src/providers/realtor-client.ts`
- Test: `tests/realtor-client.test.ts`

**Interfaces:**
- Consumes: `AppError` from `../domain/errors`, `ListingStatus` from `../domain/types`.
- Produces:
  - From `src/providers/realtor-queries.ts`: `REALTOR_GRAPHQL_URL`, `DEFAULT_HEADERS`, `minifyQuery(query: string): string`, `SEARCH_SUGGESTIONS_QUERY`, `HOME_SEARCH_QUERY`, `HOME_DETAILS_QUERY`.
  - From `src/providers/realtor-client.ts`:
    - `export type InspectTarget = { kind: "direct_id"; propertyId: string } | { kind: "search"; query: string };`
    - `export interface GeoSuggestion { text: string; areaType: string | null; mprId: string | null; centroid: { lat: number; lng: number } | null; }`
    - `export type RawRealtorHome = Record<string, unknown>;`
    - `export function resolveListingStatus(rawStatus: unknown, isPending: boolean, isContingent: boolean): ListingStatus`
    - `export function resolveInspectTarget(idOrUrl: string): InspectTarget`
    - `export function pageTakeCount(fetched: number, limit: number, pageLen: number): number`
    - `export function shouldFetchNextPage(fetched: number, total: number, limit: number, pageSize: number, lastPageLen: number): boolean`
    - `export interface RealtorClientOptions { fetch?: typeof fetch; timeout?: number; retryLimit?: number; backoffLimit?: number; delay?: (attemptCount: number) => number; }`
    - `export class RealtorClient` with methods:
      - `searchSuggestions(term: string): Promise<GeoSuggestion | null>`
      - `homeSearch(params: { locationText: string; includeOffMarket: boolean; limit: number }): Promise<RawRealtorHome[]>`
      - `getHomeDetails(propertyId: string): Promise<RawRealtorHome | null>`

- [ ] **Step 1: Install `ky`**

Run: `bun add ky`
Expected: `package.json` includes `"ky"` in `dependencies` and `bun.lock` updates cleanly.

- [ ] **Step 2: Write `src/providers/realtor-queries.ts`**

Create `src/providers/realtor-queries.ts` containing `REALTOR_GRAPHQL_URL`, `DEFAULT_HEADERS`, `minifyQuery`, `SEARCH_SUGGESTIONS_QUERY`, `HOME_SEARCH_QUERY`, and `HOME_DETAILS_QUERY` selecting only the fields `home-scout` needs:
- `Search_suggestions`: `geo_results { text geo { _id mpr_id area_type city state_code postal_code centroid { lat lon } } }`
- `GetHomeSearch`: `home_search(query: { search_location: $search_location, status: ... }, bucket: { sort: "fractal_v1.1.3_fr" }, limit: 200, offset: $offset)` with `count`, `total`, and `results { property_id href status flags { is_pending is_contingent } list_price current_estimates { estimate } description { sqft beds baths_full baths_half lot_sqft year_built garage text } hoa { fee } tags location { address { line street_number street_direction street_name street_suffix unit city state_code postal_code coordinate { lat lon } } county { name } neighborhoods { name } } primary_photo(https: true) { href } source { listing_id } }`
- `GetHomeDetails`: `home(property_id: $property_id)` with the same fields, using `estimates { currentValues: current_values { estimate } }` instead of `current_estimates`.

- [ ] **Step 3: Write failing tests in `tests/realtor-client.test.ts`**

Cover:
- `minifyQuery` collapsing whitespace.
- `resolveListingStatus` (`isPending`, `isContingent`, unflagged `for_sale`/`pending`/`sold`/`off_market`).
- `resolveInspectTarget` (strips `homeharvest:` prefix; numeric ID `12345`, `homeharvest:12345`, Realtor.com URL `https://www.realtor.com/realestateandhomes-detail/100-Main-St_Austin_TX_78701_M12345-67890` -> `{ kind: "direct_id", propertyId: "1234567890" }`; street address -> `{ kind: "search", query: ... }`).
- `pageTakeCount` and `shouldFetchNextPage` boundary cases.
- `RealtorClient.searchSuggestions` (`mpr_id` preferred; fallback stripping `addr:` from `_id`; returns `null` when `geo_results` is empty).
- `RealtorClient.homeSearch` (pagination across 2 pages capped at `limit`, maps `includeOffMarket: true` to `[for_sale, off_market, sold]` and `false` to `[for_sale]`, returns partial page 1 results when page 2 fails).
- `RealtorClient.getHomeDetails` (returns home object or `null`).
- `RealtorClient` fails fast on HTTP `403` (exactly 1 `fetch` call, throws `AppError` with `code: "UPSTREAM_ERROR"`).
- `RealtorClient` retries HTTP `429` / `503` up to `retryLimit` and succeeds on recovery, or throws `AppError("UPSTREAM_ERROR", ...)` when exhausted.

- [ ] **Step 4: Run tests to verify they fail**

Run: `bun test tests/realtor-client.test.ts`
Expected: FAIL because `src/providers/realtor-client.ts` does not exist.

- [ ] **Step 5: Implement `src/providers/realtor-client.ts`**

Use `ky.create({ timeout, retry: { limit, methods: ["post"], statusCodes: [429, 500, 502, 503, 504], retryOnTimeout: true, jitter: true, backoffLimit, delay }, headers: DEFAULT_HEADERS, fetch })`.
Check `json.errors` only when `data` is missing/null for the queried field. On `HTTPError` or `TimeoutError` or network failure, throw `AppError("UPSTREAM_ERROR", ...)`. In `homeSearch`, catch errors on page >= 2 (after `results.length > 0`) and stop pagination returning `results`; rethrow on page 1.

- [ ] **Step 6: Run tests and verify they pass**

Run: `bun test tests/realtor-client.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add package.json bun.lock src/providers/realtor-queries.ts src/providers/realtor-client.ts tests/realtor-client.test.ts
git commit -m "feat(provider): add ky-based Realtor.com GraphQL client and pure helpers"
```

---

### Task 2: Add Realtor Bend harness and differential property tests

**Files:**
- Create: `spec/laws/realtor-harness.bend`
- Modify: `mise.toml` (add `../dist/realtor-model.mjs` to `build-model` task and `outputs`)
- Create: `tests/realtor-model.d.ts`
- Create: `tests/realtor.prop.test.ts`

**Interfaces:**
- Consumes: `spec/laws/realtor.bend`, pure helpers from `src/providers/realtor-client.ts` (`resolveListingStatus`, `resolveInspectTarget`, `pageTakeCount`, `shouldFetchNextPage`).
- Produces: `dist/realtor-model.mjs` built by `mise run build-model`, verified by `tests/realtor.prop.test.ts`.

- [ ] **Step 1: Create `spec/laws/realtor-harness.bend`**

Mirror the style of `spec/laws/bundler-harness.bend`, exposing `resolve_listing_status`, `dispatch_inspect_target`, `page_take_count`, `should_fetch_next_page`, and a `main() -> IO(Unit)` that reads `IO.args` and prints `"realtor-model"`.

- [ ] **Step 2: Update `mise.toml` `build-model` task**

Add `bend laws/realtor-harness.bend -o ../dist/realtor-model.mjs` to `run` and `"dist/realtor-model.mjs"` to `outputs`.

- [ ] **Step 3: Create `tests/realtor-model.d.ts` and `tests/realtor.prop.test.ts`**

Use `fast-check` to differentially test all four model functions:
1. `resolveListingStatus` vs `model.resolve_listing_status`
2. `resolveInspectTarget` dispatch kind vs `model.dispatch_inspect_target`
3. `pageTakeCount` vs `model.page_take_count`
4. `shouldFetchNextPage` vs `model.should_fetch_next_page`

Note: check how Bend compiles `ListingStatus` / `InspectDispatch` constructors to JS objects (inspect generated `dist/realtor-model.mjs` once built).

- [ ] **Step 4: Build models and run property tests**

Run: `mise run build-model && bun test tests/realtor.prop.test.ts`
Expected: `dist/realtor-model.mjs` is generated and all property tests PASS.

- [ ] **Step 5: Commit**

```bash
git add spec/laws/realtor-harness.bend mise.toml tests/realtor-model.d.ts tests/realtor.prop.test.ts
git commit -m "test(realtor): add Bend harness and fast-check differential tests"
```

---

### Task 3: Port `HomeHarvestProvider` to `RealtorClient` and remove Python helper

**Files:**
- Modify: `src/providers/homeharvest.ts`
- Delete: `src/providers/homeharvest.py`
- Modify: `tests/providers.test.ts`
- Modify: `tests/smoke.test.ts`

**Interfaces:**
- Consumes: `RealtorClient`, `resolveInspectTarget`, `resolveListingStatus`, `type RawRealtorHome` from `./realtor-client`.
- Produces: `HomeHarvestProvider` implementing `PropertyProvider` with constructor `constructor(deps: { client?: RealtorClient; fetch?: typeof fetch } = {})`.

- [ ] **Step 1: Update `tests/providers.test.ts` and `tests/smoke.test.ts`**

Replace `runHelper` mocks in `tests/providers.test.ts` with a mocked `RealtorClient` (or injected `fetch`), testing:
- `scout` normalizes GraphQL `home_search` results (including photo upscaling `s.jpg` -> `od-w480_h360_x2.webp?w=1080&q=75`, AVM from `current_estimates[0].estimate`, `baths = full + half * 0.5`, `flags.is_pending`/`is_contingent` -> `"pending"`).
- `scout` returns `[]` when `searchSuggestions` returns `null`.
- `scout` calls `getHomeDetails(mprId)` directly when `areaType === "address"` and `mprId` is present.
- `inspect` calls `getHomeDetails` directly for numeric `property_id`, `homeharvest:<id>`, and Realtor.com `_M...` URL.
- `inspect` falls back to `searchSuggestions` -> `getHomeDetails(mprId)` or `homeSearch(limit: 1)` for addresses/slugs.
- `inspect` extracts `description`, `features.hasPool`, `features.parking`, `features.hoaFee`, `features.tags`, `locationDetails.neighborhoods` (comma-joined), `county`, `zipCode`, and AVM from `estimates.currentValues[0].estimate`.
- Missing/empty `primary_photo` normalizes to `null`.
- Upstream `403` / error throws `AppError("UPSTREAM_ERROR", ...)`.

Replace `tests/smoke.test.ts` Python `--help` test with a CLI `--help` smoke test (`bun run src/cli.ts --help`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `bun test tests/providers.test.ts tests/smoke.test.ts`
Expected: FAIL against the old Python-based `HomeHarvestProvider`.

- [ ] **Step 3: Rewrite `src/providers/homeharvest.ts` and delete `src/providers/homeharvest.py`**

Implement `normalizeHomeSummary` and `normalizeHomeDetails` for the Realtor.com GraphQL shape (`location.address`, `description`, `hoa.fee`, `primary_photo.href`, `flags`, `current_estimates`, `estimates.currentValues`, `location.county.name`, `location.neighborhoods`). Keep `src/providers/homeharvest.ts` completely free of `node:child_process`, `node:fs`, and `node:url`. Delete `src/providers/homeharvest.py`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun test tests/providers.test.ts tests/smoke.test.ts tests/cli.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A src/providers/homeharvest.ts src/providers/homeharvest.py tests/providers.test.ts tests/smoke.test.ts
git commit -m "feat(provider): replace Python homeharvest helper with TypeScript RealtorClient"
```

---

### Task 4: Update bundler, validation, bundler Bend harness, and Node compatibility test

**Files:**
- Modify: `src/bundler/validation.ts`
- Modify: `src/bundler/build.ts`
- Modify: `spec/laws/bundler-harness.bend`
- Modify: `tests/bundler-model.d.ts`
- Modify: `tests/bundler.prop.test.ts`
- Modify: `tests/bundler.validation.test.ts`
- Modify: `tests/bundler.test.ts`
- Modify: `tests/node-compat.test.ts`

**Interfaces:**
- Consumes: Updated `spec/laws/bundler.bend` (`has_required_assets(has_cli)`, `is_valid_bundle` without `has_helper`/`has_requirements`).
- Produces: `bundleSkills()` injecting and validating **only** `scripts/home-scout.mjs`.

- [ ] **Step 1: Update `src/bundler/validation.ts` and `src/bundler/build.ts`**

- In `src/bundler/validation.ts`:
  - Remove `hasHelper` and `hasRequirements` from `ValidBundleInput`, `hasRequiredAssets(hasCli: boolean): boolean`, and `isValidBundle`.
  - Check only `scripts/home-scout.mjs` as a required asset.
- In `src/bundler/build.ts`:
  - Remove `helperPath` and `requirementsContent` from `BundleOptions`.
  - Remove reading `homeharvest.py` and injecting `scripts/homeharvest.py` and `scripts/requirements.txt`.
  - Inject only `{ path: "scripts/home-scout.mjs", data: cliBytes }`.

- [ ] **Step 2: Update `spec/laws/bundler-harness.bend`, `tests/bundler-model.d.ts`, and `tests/bundler.prop.test.ts`**

Drop `has_helper` and `has_requirements` from `has_required_assets` and `is_valid_bundle` across all three files.

- [ ] **Step 3: Update `tests/bundler.validation.test.ts`, `tests/bundler.test.ts`, and `tests/node-compat.test.ts`**

- `tests/bundler.validation.test.ts`: `validEntries()` includes only `SKILL.md` and `scripts/home-scout.mjs`; verify missing `scripts/home-scout.mjs` fails with `MISSING_ASSET`.
- `tests/bundler.test.ts`: assert only `scripts/home-scout.mjs` is emitted (no `homeharvest.py`, no `requirements.txt`); update duplicate-path collision test to collide on `scripts/home-scout.mjs`; remove `helperPath` assertion from `MISSING_SOURCE` test; update the Node execution test to run `scripts/home-scout.mjs --help` and verify zero Python files exist in the emitted `scripts/` directory.
- `tests/node-compat.test.ts`: build `home-scout.mjs` with `Bun.build({ target: "node", format: "esm" })`, run `node home-scout.mjs --help`, `scout`, and `inspect` against an ephemeral in-process `node:http` mock Realtor.com GraphQL server? Or verify the bundle executes cleanly under `node` with zero Python and passes `--help` plus `scout` error handling when mocked/unreachable. Wait: we can pass an env var? Even cleaner: don't add prod env vars just for tests — verify `node home-scout.mjs --help` runs cleanly and assert the bundle contains zero references to `homeharvest.py`, `HOME_SCOUT_PYTHON`, or `child_process`. (Live/mocked `RealtorClient` behavior is thoroughly tested in `tests/realtor-client.test.ts` and `tests/providers.test.ts`.)

- [ ] **Step 4: Rebuild Bend models and run full test suite**

Run: `mise run build-model && bun test`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/bundler/validation.ts src/bundler/build.ts spec/laws/bundler-harness.bend tests/bundler-model.d.ts tests/bundler.prop.test.ts tests/bundler.validation.test.ts tests/bundler.test.ts tests/node-compat.test.ts
git commit -m "feat(bundler): ship single scripts/home-scout.mjs bundle without Python assets"
```

---

### Task 5: Update docs, rebuild plugin bundle, and run full verification

**Files:**
- Modify: `skills/scouting-homes/references/home-scout-cli.md`
- Modify: `README.md`
- Modify: `NOTES.md`
- Regenerate: `plugins/home-scout/skills/scouting-homes/` (via `mise run bundle`)

- [ ] **Step 1: Update docs to remove Python / `requirements.txt` / `HOME_SCOUT_PYTHON` prerequisites**

- `skills/scouting-homes/references/home-scout-cli.md`: update `PROVIDER_UNAVAILABLE` row (no `pip install homeharvest` or `HOME_SCOUT_PYTHON`).
- `README.md`: runtime prerequisites require only **Node.js** and outbound network access (no Python 3 / `pip install`).
- `NOTES.md`: reflect that HomeHarvest is now ported directly to TypeScript using `ky` + `fetch`, shipped as a single zero-Python `scripts/home-scout.mjs` bundle, and remove the resolved `property_id` `inspect` / Python subprocess gaps.

- [ ] **Step 2: Rebuild the plugin bundle**

Run: `mise run bundle`
Verify: `ls -la plugins/home-scout/skills/scouting-homes/scripts/` shows **only** `home-scout.mjs`.

- [ ] **Step 3: Run full verification gates**

Run:
- `mise run verify` (runs `bun test`, `bunx tsc --noEmit`, `bend spec/PROOF.bend`)
- `cd spec && mise exec -- bend PROOF.bend --verdict`
- `node plugins/home-scout/skills/scouting-homes/scripts/home-scout.mjs --help`
Expected: All exit `0`, both Bend runs print `ALL PROOFS CHECK`.

- [ ] **Step 4: Commit**

```bash
git add skills/scouting-homes/references/home-scout-cli.md README.md NOTES.md plugins/home-scout/skills/scouting-homes
git commit -m "docs: update plugin docs and rebuild single-file home-scout.mjs bundle"
```
