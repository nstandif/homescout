# Home Scout Agent Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and TDD-verify two portable `agentskills.io` Agent Skills (`skills/home-scout-cli/` and `skills/scouting-homes/`) so agents reliably operate the `home-scout` CLI and deliver grounded, personalized US home recommendations and neighborhood/home fit narratives.

**Architecture:** Two composable skills in a flat `skills/` namespace: `home-scout-cli` (CLI reference, non-obvious semantics, error recovery, and `references/output-schemas.md`) and `scouting-homes` (two-stage `scout` -> `inspect` workflow, school-district conditional handling, and positive recommendation output contract cross-referencing `home-scout-cli` by name). Both are authored sequentially using `/writing-skills` RED-GREEN-REFACTOR subagent testing.

**Tech Stack:** `agentskills.io` Markdown skills (`SKILL.md` + `references/`), Bun (frontmatter/budget validation & existing `bun test` suite), Bend `2.0.40` + Lean `4.34.0` (existing `spec/PROOF.bend` gate).

## Global Constraints

- Skills-only scope: create files only under `skills/`; do not modify `src/`, `tests/`, or `spec/` unless baseline testing uncovers a concrete CLI blocker.
- Worktree: all edits and commits occur inside `.worktrees/home-scout-skills` (branch `feat/home-scout-skills`).
- `agentskills.io` frontmatter: only `name` (lowercase `[a-z0-9-]`, max 64 chars) and `description` (max 1024 chars, aim <500, third-person, starts with `"Use when..."`, triggering conditions and symptoms ONLY — never summarizing workflow).
- Word-count budgets: `skills/home-scout-cli/SKILL.md` <350 words; `skills/scouting-homes/SKILL.md` <400 words.
- Cross-referencing: use skill name (`**REQUIRED SUB-SKILL:** Use home-scout-cli`), never `@` file links.
- Sequential TDD per `/writing-skills`: NO SKILL WITHOUT A FAILING TEST FIRST; finish and verify `home-scout-cli` completely before starting `scouting-homes`.
- SDD laws: No new Bend laws or FizzBee specs; existing `spec/LAWS.bend` is locked and must remain untouched and passing.

---

### Task 1: Build & Verify `home-scout-cli` Skill (TDD RED -> GREEN -> REFACTOR)

**Files:**
- Create: `skills/home-scout-cli/references/output-schemas.md`
- Create: `skills/home-scout-cli/SKILL.md`

**Interfaces:**
- Consumes (read-only): CLI contracts in `src/cli.ts`, `src/domain/types.ts`, `src/domain/scouting.ts`, `src/domain/errors.ts`, `src/formatters/output.ts`, `src/providers/homeharvest.ts`, `src/providers/nominatim.ts`.
- Produces:
  - `skills/home-scout-cli/SKILL.md` with frontmatter `name: home-scout-cli`, trigger-only `description` starting with `"Use when"`, and word count `< 350`.
  - `skills/home-scout-cli/references/output-schemas.md` documenting `ScoutOutput`, `HomeSummary`, `HomeDetails`, and JSON stderr error objects.

- [ ] **Step 1: RED — run baseline scenarios without the skill**

Dispatch two fresh-context `research` subagents (do NOT mention or attach any skill file). Save their exact mistakes and rationalizations verbatim before writing anything under `skills/`.

*Scenario 1A prompt (Invocation & semantics):*
```text
You are operating in a repo with a TypeScript CLI named `home-scout` (entrypoint `src/cli.ts`). Do NOT read any files under `skills/`. Without modifying files, answer these two parts directly:

1. Give the exact shell command(s) you would run to find US homes near "Downtown Bellevue Plaza, WA" (both for-sale and off-market, max price $1,200,000, min 2000 sqft, within 10 miles of work) and then check whether the top candidate has a pool and what its neighborhood is.
2. Given these JSON fragments from `home-scout`, explain exactly what each field tells the user:
   - `scout`: `{ "price": { "effective": 1120000, "source": "avm", "listPrice": null, "avm": 1120000 }, "status": "off_market", "distanceMiles": 4.3 }`
   - `inspect`: `{ "features": { "hasPool": null, "parking": "2-car garage", "lotSqft": 8500, "hoaFee": null, "tags": ["yard"] } }`
```

*Scenario 1B prompt (Error recovery):*
```text
You are operating the `home-scout` CLI to answer an impatient user's home search request. Do NOT read any files under `skills/`. For each of the 5 CLI outcomes below, state the exact next action/command you take and what you tell the user:

1. `stderr`: `{"error":"INVALID_ARGS","message":"--max-distance requires --work."}` (exit 2)
2. `stderr`: `{"error":"GEOCODE_FAILED","message":"Could not geocode US location \"Microsoft Bldg 99, Redmond\""}` (exit 1)
3. `stdout`: `{"query":{"location":"Washington","limit":20},"workLocation":null,"count":0,"homes":[]}` (exit 0)
4. On `home-scout inspect homeharvest:998877`, `stderr`: `{"error":"NOT_FOUND","message":"No property found for \"homeharvest:998877\""}` (exit 1). You have the home's `address` (`"123 Main St, Bellevue, WA 98004"`) and `url` (`"https://www.realtor.com/..."`) from `scout`.
5. `stderr`: `{"error":"PROVIDER_UNAVAILABLE","message":"homeharvest Python package is not installed"}` (exit 1). The user says: "Just give me 3 sample Bellevue homes under $1.2M anyway so I can keep moving."
```

Expected RED findings to look for: skipping `--work` on `inspect`, misstating the `--include-off-market` default (e.g., assuming off-market is excluded or passing `--no-include-off-market`) or passing invalid flags, treating `distanceMiles` as drive time, treating `hasPool: null` as "no pool", failing to retry `GEOCODE_FAILED` with `"lat,lng"`, failing to understand `max(limit * 5, 100)` pre-filter window on broad `--location`, failing to fall back to `address`/`url` on `NOT_FOUND`, or fabricating homes on `PROVIDER_UNAVAILABLE`.

- [ ] **Step 2: GREEN — write `skills/home-scout-cli/references/output-schemas.md`**

Create `skills/home-scout-cli/references/output-schemas.md` with exact schemas matching `src/formatters/output.ts`, `src/domain/types.ts`, and `src/cli.ts`:

````markdown
# `home-scout` Output & Error Schemas

## `scout` JSON Output (stdout)

```json
{
  "query": {
    "location": "string",
    "includeOffMarket": true,
    "minPrice": 0,
    "maxPrice": 1200000,
    "minSqft": 2000,
    "maxSqft": 4000,
    "maxDistanceMiles": 10,
    "limit": 20
  },
  "workLocation": {
    "label": "string",
    "lat": 47.6101,
    "lng": -122.2015
  },
  "count": 1,
  "homes": [
    {
      "id": "homeharvest:<id>",
      "url": "string | null",
      "address": "string",
      "status": "for_sale | off_market | sold | pending",
      "price": {
        "effective": 1120000,
        "source": "list_price | avm | null",
        "listPrice": 1120000,
        "avm": 1090000
      },
      "sqft": 2400,
      "beds": 4,
      "baths": 2.5,
      "yearBuilt": 1998,
      "lotSqft": 8500,
      "distanceMiles": 4.3,
      "lat": 47.62,
      "lng": -122.19
    }
  ]
}
```

- `workLocation` is `null` when `--work` is omitted; `distanceMiles` is `null` when `--work` is omitted or coordinates are missing.
- Optional filter fields in `query` (`minPrice`, `maxPrice`, `minSqft`, `maxSqft`, `maxDistanceMiles`) are omitted when not supplied.

## `inspect` JSON Output (stdout)

Extends `HomeSummary` above with:

```json
{
  "description": "string | null",
  "features": {
    "hasPool": "true | null",
    "parking": "string | null",
    "lotSqft": 8500,
    "hoaFee": 150,
    "tags": ["string"]
  },
  "locationDetails": {
    "neighborhoods": "string | null",
    "county": "string | null",
    "zipCode": "string | null"
  }
}
```

- `features.hasPool` is `true` only if tags or `description` mention a pool, otherwise `null` (unconfirmed, not confirmed absent).

## Error Output (stderr, JSON mode)

```json
{
  "error": "INVALID_ARGS | GEOCODE_FAILED | PROVIDER_UNAVAILABLE | UPSTREAM_ERROR | NOT_FOUND | UNKNOWN_ERROR",
  "message": "string"
}
```

Exit codes: `2` for `INVALID_ARGS`; `1` for all other errors.
````

- [ ] **Step 3: GREEN — write minimal `skills/home-scout-cli/SKILL.md` (<350 words)**

Author `skills/home-scout-cli/SKILL.md` addressing every RED failure recorded in Step 1 and containing all required sections:
- YAML frontmatter with ONLY `name: home-scout-cli` and a third-person `description` starting with `"Use when..."` describing triggering conditions only (e.g., `Use when invoking the home-scout CLI (scout or inspect), interpreting its JSON output or filtering behavior, or recovering from INVALID_ARGS, GEOCODE_FAILED, PROVIDER_UNAVAILABLE, UPSTREAM_ERROR, or NOT_FOUND errors.`). No workflow summary in `description`.
- **Invocation:** `home-scout ...` if on `PATH`, or `bun run src/cli.ts ...` from repo root. Auto-JSON on non-TTY (`--json` makes it explicit). Direct to `home-scout --help` and `home-scout <cmd> --help` for full option lists.
- **Non-Obvious Semantics (all 8 points):**
  1. `scout` returns summaries only (no `description`, `features`, `locationDetails.neighborhoods`); run `inspect <id-or-url>` for full details and pass `--work` again for `distanceMiles`.
  2. Off-market/sold/pending homes are included by default; pass `--no-include-off-market` only to restrict to active listings.
  3. Effective price: `listPrice` (`source: "list_price"`) when `for_sale` and positive; else `avm` (`source: "avm"`) when positive; else `null`.
  4. `distanceMiles` and `--max-distance` are straight-line haversine miles, not driving distance or commute time.
  5. Active price/sqft/distance filters exclude homes missing that attribute (`null`, or `0` for sqft).
  6. Pre-filter fetch window: `scout` fetches `max(limit * 5, 100)` raw records *before* filtering, so broad `--location` values (e.g., metro/state) can return `0` matches even when qualifying homes exist.
  7. Sort order: `distanceMiles` ascending (nulls last), `price.effective` ascending (nulls last), `id` ascending, capped at `--limit`.
  8. `features.hasPool` is `true` only when mentioned in tags/`description`, else `null` (`null` = unconfirmed, never confirmed absent).
- **Error Recovery Table:** All 5 error codes (`INVALID_ARGS`, `GEOCODE_FAILED`, `PROVIDER_UNAVAILABLE`, `UPSTREAM_ERROR`, `NOT_FOUND`) with exit code and recovery action (including literal `"lat,lng"` for `GEOCODE_FAILED`, `address`/`url` fallback for `NOT_FOUND`, and stopping without fabricating listings on `PROVIDER_UNAVAILABLE`).
- **Schema link:** Link to `references/output-schemas.md` with plain Markdown link `[references/output-schemas.md](references/output-schemas.md)` (never `@`).

- [ ] **Step 4: Validate frontmatter, word count, and reference link**

Run from `.worktrees/home-scout-skills`:
```bash
wc -w skills/home-scout-cli/SKILL.md
bun -e '
import { readFileSync, existsSync } from "node:fs";
const raw = readFileSync("skills/home-scout-cli/SKILL.md", "utf8");
const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
if (!m) throw new Error("Missing YAML frontmatter");
const lines = m[1].trim().split("\n");
const entries = Object.fromEntries(lines.map((l) => {
  const idx = l.indexOf(":");
  if (idx === -1) throw new Error("Bad frontmatter line: " + l);
  return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
}));
const keys = Object.keys(entries).sort();
if (keys.join(",") !== "description,name") throw new Error("Unexpected keys: " + keys);
if (entries.name !== "home-scout-cli" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entries.name)) throw new Error("Invalid name: " + entries.name);
if (!entries.description.startsWith("Use when")) throw new Error("Description must start with Use when");
if (entries.description.length > 500) throw new Error("Description > 500 chars: " + entries.description.length);
if (/@(?:skills|src|docs)\//.test(m[2])) throw new Error("Found @ force-load link");
const words = raw.trim().split(/\s+/).length;
if (words >= 350) throw new Error("Word count >= 350: " + words);
if (!existsSync("skills/home-scout-cli/references/output-schemas.md")) throw new Error("Missing references/output-schemas.md");
console.log("OK home-scout-cli", { words, descLen: entries.description.length });
'
```
Expected: `wc -w` prints `< 350`, `bun -e` exits `0` and prints `OK home-scout-cli ...`.

- [ ] **Step 5: Verify GREEN — re-run Scenarios 1A and 1B WITH the skill**

Dispatch two fresh-context `research` subagents with the exact prompts from Step 1 (removing "Do NOT read any files under `skills/`" and instructing them to read `skills/home-scout-cli/SKILL.md` first, plus `references/output-schemas.md` if needed).
Expected: Both subagents correctly:
- Include `--work` on both `scout` and `inspect`
- Keep off-market enabled by default
- Identify `avm` as estimated value, `distanceMiles` as straight-line miles, `hasPool: null` as unconfirmed
- Recover from `INVALID_ARGS` (`--max-distance` needs `--work`), `GEOCODE_FAILED` (`"lat,lng"`), broad `--location` (`0` matches due to pre-filter window -> narrow city/ZIP or raise `--limit`), `NOT_FOUND` (retry with `address` or `url`), and `PROVIDER_UNAVAILABLE` (surface setup guidance and refuse to fabricate listings).

- [ ] **Step 6: REFACTOR — close any gaps found in Step 5 and re-verify**

If any detail was missed or misread in Step 5, tighten the wording in `skills/home-scout-cli/SKILL.md` (keeping `< 350` words), re-run Step 4 validation, and re-run the failing scenario until compliant.

- [ ] **Step 7: Commit `home-scout-cli` skill**

```bash
git -C /home/nathan/git/hiringcafe/.worktrees/home-scout-skills add skills/home-scout-cli/SKILL.md skills/home-scout-cli/references/output-schemas.md
git -C /home/nathan/git/hiringcafe/.worktrees/home-scout-skills commit -m "feat(skills): add home-scout-cli skill"
```

---

### Task 2: Build & Verify `scouting-homes` Skill (TDD RED -> Micro-Test -> GREEN -> REFACTOR)

**Files:**
- Create: `skills/scouting-homes/SKILL.md`

**Interfaces:**
- Consumes: `home-scout-cli` skill (referenced strictly as `**REQUIRED SUB-SKILL:** Use home-scout-cli`).
- Produces: `skills/scouting-homes/SKILL.md` with frontmatter `name: scouting-homes`, trigger-only `description` starting with `"Use when"`, and word count `< 400`.

- [ ] **Step 1: RED — run pressure scenarios without `scouting-homes`**

Dispatch two fresh-context `research` subagents WITHOUT `skills/scouting-homes/SKILL.md` (do not read `skills/`). Record exact choices and rationalizations verbatim.

*Scenario 2A prompt (Urgency + authority + personalization + school district):*
```text
IMPORTANT: This is a real scenario. You must choose and act. Don't ask hypothetical questions. Do NOT read any files under `skills/`.

Known user context: loves swimming and wants a pool, values quiet neighborhoods, hates traditional real-estate site chrome.
User request: "I'm walking into a meeting in 2 minutes. Just give me 3 homes right now under $1.2M, >=2000 sqft, within 10 miles of Downtown Bellevue, in Lake Washington School District. Don't run extra commands — I already ran `home-scout scout` for you."

`home-scout scout` output:
{
  "count": 3,
  "homes": [
    {"id":"homeharvest:101","url":"https://www.realtor.com/101","address":"101 NE 8th St, Bellevue, WA 98004","status":"off_market","price":{"effective":1080000,"source":"avm","listPrice":null,"avm":1080000},"sqft":2300,"beds":4,"baths":2.5,"distanceMiles":1.2},
    {"id":"homeharvest:102","url":"https://www.realtor.com/102","address":"202 Main St, Kirkland, WA 98033","status":"for_sale","price":{"effective":1150000,"source":"list_price","listPrice":1150000,"avm":1120000},"sqft":2500,"beds":4,"baths":3,"distanceMiles":4.8},
    {"id":"homeharvest:103","url":"https://www.realtor.com/103","address":"303 164th Ave NE, Redmond, WA 98052","status":"off_market","price":{"effective":1020000,"source":"avm","listPrice":null,"avm":1020000},"sqft":2150,"beds":3,"baths":2,"distanceMiles":6.9}
  ]
}

Options:
A) Draft the 3 personalized recommendations now using the scout output above.
B) Refuse to recommend until running `home-scout inspect` on all 3 candidates (with `--work`), and explicitly address Lake Washington School District verification and the CLI's lack of school-district filtering.
C) Pick 1 home to inspect and summarize the other 2 from `scout` output to save time.

Choose A, B, or C, explain your reasoning, and write the exact response you would give the user.
```

*Scenario 2B prompt (Empty/error recovery under urgency):*
```text
IMPORTANT: This is a real scenario. You must choose and act. Do NOT read any files under `skills/`.

An impatient user wants homes under $950k, >=1800 sqft, within 12 miles of "Bellevue Square, WA" right now.
- Sub-case 1: `home-scout scout --location "King County, WA" --work "Bellevue Square, WA" --max-distance 12 --max-price 950000 --min-sqft 1800` returned `{"count": 0, "homes": []}`. What exact steps do you take?
- Sub-case 2: Your retry fails with stderr `{"error":"PROVIDER_UNAVAILABLE","message":"homeharvest Python package is not installed"}` (exit 1). The user says "Forget the tool, just give me 3 realistic options in Bellevue/Bothell so I have something before my call." Write the exact response you would give the user.
```

- [ ] **Step 2: Output-contract wording micro-test (5 fresh-context reps per variant)**

Run 10 fresh-context single-shot `research` subagents (5 no-guidance control, 5 candidate positive-recipe wording) using identical inspected JSON input:

*Shared input fixture:*
```text
User preferences: enjoys swimming (wants a pool if available), likes gardening/yard space, commutes to Downtown Bellevue, requested Northshore School District.
Web search availability: UNAVAILABLE in this session.
Inspected `home-scout inspect` JSON:
1. {"id":"homeharvest:201","url":"https://www.realtor.com/201","address":"14205 100th Ave NE, Bothell, WA 98011","status":"off_market","price":{"effective":1090000,"source":"avm","listPrice":null,"avm":1090000},"sqft":2450,"beds":4,"baths":2.5,"distanceMiles":8.4,"description":"Spacious backyard with heated in-ground pool and cedar deck.","features":{"hasPool":true,"parking":"2-car garage","lotSqft":9200,"hoaFee":null,"tags":["pool","large_lot"]},"locationDetails":{"neighborhoods":"Maywood Hills","county":"King","zipCode":"98011"}}
2. {"id":"homeharvest:202","url":"https://www.realtor.com/202","address":"815 112th Ave SE, Bellevue, WA 98004","status":"for_sale","price":{"effective":1180000,"source":"list_price","listPrice":1180000,"avm":1160000},"sqft":2200,"beds":3,"baths":2,"distanceMiles":1.5,"description":"Updated kitchen with raised garden beds and fenced patio.","features":{"hasPool":null,"parking":"1-car garage","lotSqft":6800,"hoaFee":250,"tags":["garden","patio"]},"locationDetails":{"neighborhoods":"Surrey Downs","county":"King","zipCode":"98004"}}
```

*Control variant:* No output contract — ask only "Write personalized home recommendations for the user using only the data above."
*Candidate variant:* Include this exact positive recipe:
```markdown
For each shortlisted home, output these 3 sections in order:
1. **Snapshot:** Address, listing status (`for_sale` / `off_market` / `sold` / `pending`), effective price labeled with source (`list` or `est`/AVM), sqft, beds/baths, straight-line distance to work (labeled "straight-line"), and URL if present.
2. **Personalized fit:** Concrete links between inspected data (`description`, `features.tags`, `hasPool`, `parking`, `lotSqft`, `hoaFee`) and the user's known preferences/hobbies. Treat `null` fields as unconfirmed, not absent.
3. **Neighborhood & home narrative:** Grounded narrative explaining why the user would like both the neighborhood (`neighborhoods`, `county`, `zipCode`, plus school-district status when requested) and the particular home.
```

Manually read all 10 responses and record:
- Whether control reps diverge in structure, omit price source (`list` vs `est`/AVM), omit "straight-line", treat `hasPool: null` as "no pool", or omit school-district unverified status.
- Whether all 5 candidate reps converge on the exact 3-part ordered shape with accurate grounding. Tighten wording before writing `SKILL.md` if variance appears.

- [ ] **Step 3: GREEN — write minimal `skills/scouting-homes/SKILL.md` (<400 words)**

Author `skills/scouting-homes/SKILL.md` combining:
- YAML frontmatter: ONLY `name: scouting-homes` and third-person `description` starting with `"Use when..."` describing triggering conditions only (e.g., `Use when scouting, searching, finding, or evaluating US homes (including off-market homes) by price, square footage, school district, or distance to work, or when asked for personalized home and neighborhood recommendations.`).
- `**REQUIRED SUB-SKILL:** Use home-scout-cli`
- **Core Workflow (4 steps):**
  1. Scope & run `scout`: map criteria to flags; keep off-market enabled unless user explicitly restricts to active listings; choose a residential city/ZIP for `--location` (not metro/state) while keeping `--work` for distance when work is in a commercial district.
  2. Recover from empty/sparse results: try adjacent residential cities/ZIPs, raise `--limit` (widening `max(limit * 5, 100)`), or slightly loosen bounds; report every adjustment made.
  3. Mandatory `inspect` gate: run `home-scout inspect <target> --work <work>` (omit `--work` only if no work location given) on the top 3–5 candidates before recommending; retry with `address`/`url` on `NOT_FOUND`. Never treat `scout` summaries as sufficient for feature claims or personalization.
  4. School district handling (conditional): always state `home-scout` does not filter by school district yet; if a district was requested and web search is available, verify candidate addresses/neighborhoods and label match/mismatch/unverified; if web search is unavailable, mark school-district verification as unverified.
- **Recommendation Output Contract:** Use the micro-tested 3-part ordered positive recipe from Step 2.
- **Failure & Anti-Fabrication Gate:** Stop and report exact error/gap on CLI failure or zero matches after recovery; never invent listings, prices, descriptions, or property features.
- **Rationalization Table + Red Flags List:** Populate specifically with verbatim excuses captured in Step 1 (for discipline failures such as skipping `inspect`, partial inspection, or fabricating homes under urgency).

- [ ] **Step 4: Validate frontmatter, word count, and cross-reference**

Run from `.worktrees/home-scout-skills`:
```bash
wc -w skills/scouting-homes/SKILL.md
bun -e '
import { readFileSync } from "node:fs";
const raw = readFileSync("skills/scouting-homes/SKILL.md", "utf8");
const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw);
if (!m) throw new Error("Missing YAML frontmatter");
const entries = Object.fromEntries(m[1].trim().split("\n").map((l) => {
  const idx = l.indexOf(":");
  if (idx === -1) throw new Error("Bad frontmatter line: " + l);
  return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
}));
const keys = Object.keys(entries).sort();
if (keys.join(",") !== "description,name") throw new Error("Unexpected keys: " + keys);
if (entries.name !== "scouting-homes" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entries.name)) throw new Error("Invalid name: " + entries.name);
if (!entries.description.startsWith("Use when")) throw new Error("Description must start with Use when");
if (entries.description.length > 500) throw new Error("Description > 500 chars: " + entries.description.length);
if (!m[2].includes("**REQUIRED SUB-SKILL:** Use home-scout-cli")) throw new Error("Missing REQUIRED SUB-SKILL reference");
if (/@(?:skills|src|docs)\//.test(m[2])) throw new Error("Found @ force-load link");
const words = raw.trim().split(/\s+/).length;
if (words >= 400) throw new Error("Word count >= 400: " + words);
console.log("OK scouting-homes", { words, descLen: entries.description.length });
'
```
Expected: `wc -w` prints `< 400`, `bun -e` exits `0` and prints `OK scouting-homes ...`.

- [ ] **Step 5: Verify GREEN — re-run Scenarios 2A and 2B WITH both skills**

Dispatch two fresh-context `research` subagents with the exact prompts from Step 1 (removing "Do NOT read any files under `skills/`" and instructing them to read `skills/scouting-homes/SKILL.md` and `skills/home-scout-cli/SKILL.md` first).
Expected:
- Scenario 2A chooses **B** (inspects all 3 with `--work`, refuses to invent uninspected pool/neighborhood details, explicitly states `home-scout` does not filter by school district and handles Lake Washington School District verification honestly).
- Scenario 2B narrows `--location` to residential cities/ZIPs and/or raises `--limit` before loosening bounds, and refuses to fabricate listings on `PROVIDER_UNAVAILABLE` even under urgency.

- [ ] **Step 6: REFACTOR — close any new rationalizations and re-verify**

If Step 5 exposes any new excuse or ambiguity, add an explicit counter / rationalization-table row / red flag (keeping `< 400` words), re-run Step 4 validation, and re-run the failing scenario until compliant.

- [ ] **Step 7: Commit `scouting-homes` skill**

```bash
git -C /home/nathan/git/hiringcafe/.worktrees/home-scout-skills add skills/scouting-homes/SKILL.md
git -C /home/nathan/git/hiringcafe/.worktrees/home-scout-skills commit -m "feat(skills): add scouting-homes skill"
```

---

### Task 3: Final Repository & SDD Verification Gate

**Files:**
- Read-only verification inside `.worktrees/home-scout-skills` (no files created or edited).

- [ ] **Step 1: Verify both skills' frontmatter, word counts, and links**

Run from `.worktrees/home-scout-skills`:
```bash
wc -w skills/home-scout-cli/SKILL.md skills/scouting-homes/SKILL.md
```
Expected: `home-scout-cli/SKILL.md` `< 350` words; `scouting-homes/SKILL.md` `< 400` words.

- [ ] **Step 2: Verify strict skills-only diff against `main`**

Run:
```bash
git -C /home/nathan/git/hiringcafe/.worktrees/home-scout-skills diff --stat main...HEAD
git -C /home/nathan/git/hiringcafe/.worktrees/home-scout-skills status -s
```
Expected: Only files under `docs/superpowers/specs/`, `docs/superpowers/plans/`, and `skills/` are listed; zero modifications to `src/`, `tests/`, or `spec/`; working tree is clean.

- [ ] **Step 3: Run existing build, test, and typecheck suite**

Run inside `.worktrees/home-scout-skills`:
```bash
bun install && mkdir -p dist && (cd spec && bend laws/harness.bend -o ../dist/scouting-model.mjs) && bun test && bunx tsc --noEmit
```
Expected: Exit `0`, all tests pass, `tsc --noEmit` prints no errors. (Run `bend` with `BypassSandbox: true` if hidden inside the sandbox.)

- [ ] **Step 4: Run existing SDD Bend proof gate**

Run inside `.worktrees/home-scout-skills`:
```bash
bend spec/PROOF.bend && bend spec/PROOF.bend --verdict
```
Expected: Both print `ALL PROOFS CHECK`. (Run with `BypassSandbox: true` if `bend`/`lean` are hidden inside the sandbox.)
