# Home Scouting CLI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `home-scout`, a standalone TypeScript CLI on Bun using Commander.js that scouts US homes (for-sale and off-market via `HomeHarvest`) against pricing, sqft, and straight-line distance to work, and inspects individual homes for descriptions and features.

**Architecture:** Four focused layers: (1) Commander.js CLI + JSON/text formatter (`src/cli.ts`, `src/formatters/output.ts`), (2) pure domain logic matching the proved Bend model (`src/domain/types.ts`, `src/domain/scouting.ts`), (3) `HomeHarvestProvider` shelling out to a small Python helper (`src/providers/homeharvest.py` + `src/providers/homeharvest.ts`), and (4) `Nominatim` / `"lat,lng"` geocoding (`src/providers/nominatim.ts`).

**Tech Stack:** Bun (TypeScript runtime & `bun test`), `commander`, `fast-check` (dev), Python 3 + `homeharvest`, Bend (`2.0.40`).

## Global Constraints

- Runtime: Bun + TypeScript (`src/cli.ts`), CLI framework: `commander`.
- Data source: `ZacharyHampton/HomeHarvest` (Realtor.com), supporting `for_sale`, `off_market`, `sold`, `pending`.
- School district filtering and school ratings are **deferred** to a later iteration.
- Distance to work: straight-line haversine distance in miles (offline math).
- Effective pricing: `listPrice` when `forSale && listPrice > 0`, else `avm` when `avm > 0`, else `null`.
- Output: JSON by default when `--json` is passed or stdout is non-TTY; concise text when interactive TTY without `--json`.
- Note on `spec/LAWS.bend`: `spec/LAWS.bend` is a locked path and must be committed by Nathan directly (do not modify `spec/LAWS.bend`).

---

### Task 1: Project Scaffolding & Python HomeHarvest Helper

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `src/providers/homeharvest.py`
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces: `bun test` test runner, `src/providers/homeharvest.py` CLI accepting `--mode scout|inspect`, `--location`, `--listing-types`, `--limit`, `--property-id`, outputting JSON to stdout.

- [ ] **Step 1: Create `package.json` and `tsconfig.json`**

```json
{
  "name": "home-scout",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "home-scout": "./src/cli.ts"
  },
  "scripts": {
    "dev": "bun run src/cli.ts",
    "test": "bun test"
  },
  "dependencies": {
    "commander": "^13.1.0"
  },
  "devDependencies": {
    "@types/bun": "latest",
    "fast-check": "^3.23.2",
    "typescript": "^5.7.0"
  }
}
```

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["bun"]
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

- [ ] **Step 2: Install dependencies**

Run: `bun install`
Expected: `node_modules/` and `bun.lock` created with `commander` and `fast-check`.

- [ ] **Step 3: Create `src/providers/homeharvest.py` and smoke test**

Write `src/providers/homeharvest.py` using `argparse` and `homeharvest.scrape_property` returning clean JSON (`NaN` converted to `None`) to stdout, and add `tests/smoke.test.ts` verifying `bun test` runs and `python3 src/providers/homeharvest.py --help` exits 0.

- [ ] **Step 4: Run smoke test & commit**

Run: `bun test tests/smoke.test.ts`
Expected: PASS.
Commit: `git add package.json tsconfig.json bun.lock src/providers/homeharvest.py tests/smoke.test.ts && git commit -m "chore: scaffold home-scout CLI and homeharvest helper"`

---

### Task 2: Domain Types & Pure Scouting Logic

**Files:**
- Create: `src/domain/types.ts`
- Create: `src/domain/scouting.ts`
- Test: `tests/scouting.test.ts`

**Interfaces:**
- Produces:
  - `HomeSummary`, `HomeDetails`, `ScoutCriteria`, `WorkLocation`, `PropertyProvider`
  - `resolveEffectivePrice(home: Pick<HomeSummary, "status" | "price">): { value: number; source: "list_price" | "avm" } | null`
  - `haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number`
  - `passesPrice(home, criteria): boolean`
  - `passesSqft(home, criteria): boolean`
  - `passesDistance(distanceMiles: number | null, criteria): boolean`
  - `matchesCriteria(home, criteria): boolean`
  - `sortAndLimitHomes(homes: HomeSummary[], limit: number): HomeSummary[]`

- [ ] **Step 1: Write failing unit tests in `tests/scouting.test.ts`**

Test:
- `resolveEffectivePrice`: `for_sale` prefers `listPrice` over `avm`; `off_market` uses `avm` even if `listPrice` is present; missing both returns `null`.
- `haversineMiles`: same point is `0`; Seattle `(47.6062, -122.3321)` to Bellevue `(47.6101, -122.2015)` is ~6.1 miles.
- `matchesCriteria`: excludes homes with `null` effective price when `minPrice`/`maxPrice` is set; excludes homes with `null`/`0` sqft when `minSqft`/`maxSqft` is set; enforces `maxDistanceMiles`.
- `sortAndLimitHomes`: sorts by `distanceMiles` ascending (nulls last), then effective price ascending, and caps to `limit`.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/scouting.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `src/domain/types.ts` and `src/domain/scouting.ts`**

Implement the types and pure functions cleanly, matching the exact rules from the design doc.

- [ ] **Step 4: Run tests to verify they pass & commit**

Run: `bun test tests/scouting.test.ts`
Expected: PASS.
Commit: `git add src/domain/ tests/scouting.test.ts && git commit -m "feat(domain): add types and pure scouting filter logic"`

---

### Task 3: Bend Model Harness & `fast-check` Differential Property Tests

**Files:**
- Create: `spec/laws/harness.bend`
- Create: `tests/scouting.prop.test.ts`

**Interfaces:**
- Consumes: `spec/laws/scouting.bend`, `src/domain/scouting.ts`
- Produces: compiled Bend JS module `dist/scouting-model.mjs` and differential property tests for `resolve_price`, `passes_price`, `passes_sqft`, `passes_distance`, `matches_criteria`, and `take_n`.

- [ ] **Step 1: Write `spec/laws/harness.bend`**

Write a Bend module importing `./scouting.bend as S` with a `main` reading `IO.args` (and/or exported pure wrapper functions if imported via `.mjs`) so `mise exec -- bend laws/harness.bend -o ../dist/scouting-model.mjs` builds cleanly.

- [ ] **Step 2: Build the compiled model**

Run: `cd spec && mise exec -- bend laws/harness.bend -o ../dist/scouting-model.mjs`
Expected: `dist/scouting-model.mjs` generated with exit 0.

- [ ] **Step 3: Write `tests/scouting.prop.test.ts` using `fast-check`**

One property test per model function (`resolve_price`, `passes_price`, `passes_sqft`, `passes_distance`, `matches_criteria`, `take_n`), generating random inputs via `fast-check`, calling both the compiled Bend model (`dist/scouting-model.mjs`) and the TypeScript implementation (`src/domain/scouting.ts`), and asserting equal results.

- [ ] **Step 4: Run property tests & commit**

Run: `bun test tests/scouting.prop.test.ts`
Expected: PASS across all generated cases.
Commit: `git add spec/laws/harness.bend tests/scouting.prop.test.ts && git commit -m "test(prop): add Bend harness and fast-check differential tests"`

---

### Task 4: Geocoding & HomeHarvest Provider

**Files:**
- Create: `src/providers/nominatim.ts`
- Create: `src/providers/homeharvest.ts`
- Test: `tests/providers.test.ts`

**Interfaces:**
- Consumes: `src/domain/types.ts`, `src/providers/homeharvest.py`
- Produces:
  - `parseOrGeocodeLocation(input: string, fetchImpl?: typeof fetch): Promise<WorkLocation>`
  - `HomeHarvestProvider` implementing `PropertyProvider` (`scout(query)` and `inspect(idOrUrl)`), with an injectable command runner for deterministic testing.

- [ ] **Step 1: Write failing tests in `tests/providers.test.ts`**

Test:
- `parseOrGeocodeLocation("47.6101,-122.2015")` parses coordinates directly without calling `fetch`.
- `parseOrGeocodeLocation("Bellevue, WA", mockFetch)` parses Nominatim JSON and throws `GEOCODE_FAILED` on empty results.
- `HomeHarvestProvider.scout` normalizes raw HomeHarvest JSON rows (on-market and off-market) into `HomeSummary[]`.
- `HomeHarvestProvider.inspect` normalizes a full HomeHarvest row into `HomeDetails` (`description`, `features`, `locationDetails`).
- Missing `homeharvest` binary/module throws `PROVIDER_UNAVAILABLE`.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/providers.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/providers/nominatim.ts` and `src/providers/homeharvest.ts`**

Implement both modules cleanly with structured error classes (`AppError` with `code`: `GEOCODE_FAILED | PROVIDER_UNAVAILABLE | UPSTREAM_ERROR`).

- [ ] **Step 4: Run tests to verify they pass & commit**

Run: `bun test tests/providers.test.ts`
Expected: PASS.
Commit: `git add src/providers/ tests/providers.test.ts && git commit -m "feat(providers): add Nominatim geocoder and HomeHarvest provider"`

---

### Task 5: Commander.js CLI, Formatters & Final Verification

**Files:**
- Create: `src/formatters/output.ts`
- Create: `src/cli.ts`
- Test: `tests/cli.test.ts`

**Interfaces:**
- Consumes: `src/domain/scouting.ts`, `src/providers/nominatim.ts`, `src/providers/homeharvest.ts`
- Produces: `createProgram(deps)` and executable `src/cli.ts` (`scout` and `inspect` subcommands).

- [ ] **Step 1: Write failing CLI tests in `tests/cli.test.ts`**

Test via `createProgram` with a stub `PropertyProvider` and geocoder:
- `scout` without `--location` and without `--work` exits with code 2.
- `scout --max-distance 5 --location "Seattle, WA"` without `--work` exits with code 2.
- `scout --work "47.61,-122.20" --max-price 1500000 --min-sqft 1500 --max-distance 10 --json` returns filtered, sorted JSON capped to `--limit`.
- `inspect redfin-or-id --json` returns `HomeDetails` JSON.

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/cli.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/formatters/output.ts` and `src/cli.ts`**

Wire `commander` subcommands (`scout`, `inspect`), validation, JSON/TTY formatting, and structured error handling.

- [ ] **Step 4: Run full test suite and Bend proof gate**

Run:
- `bun test`
- `cd spec && mise exec -- bend PROOF.bend`
- `cd spec && mise exec -- bend PROOF.bend --verdict`
Expected: All Bun tests pass, and both Bend checks print `ALL PROOFS CHECK`.

- [ ] **Step 5: Commit**

Commit: `git add src/cli.ts src/formatters/ tests/cli.test.ts && git commit -m "feat(cli): add Commander.js scout and inspect commands"`
