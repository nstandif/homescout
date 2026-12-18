# Home Scout Agent Skills Design

- Date: 2026-12-18
- Intent: [intent/2026-12-15-chatgpt-home-scouting.md](../../../intent/2026-12-15-chatgpt-home-scouting.md)
- CLI Design: [docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md](./2026-12-15-home-scouting-cli-design.md)
- Status: Approved

## Overview

This phase adds two portable [agentskills.io](https://agentskills.io/specification) Agent Skills under `skills/` so AI agents can operate the `home-scout` CLI accurately and deliver grounded, personalized US home recommendations and neighborhood/home fit narratives. The skills assume `home-scout` is runnable in the agent's shell (Codex/local agents today, or a ChatGPT skill container/bridge wired in a later phase).

> **Scope note:** This phase is strictly skills-only (`skills/` Markdown documentation). No changes are planned for `src/`, `tests/`, or `spec/` unless baseline skill testing exposes a concrete CLI blocker. Packaging scripts (e.g., `.zip` bundling or symlinking into `~/.agents/skills/`) and school-district CLI providers are deferred.

## Skill Architecture

```text
skills/
├── home-scout-cli/
│   ├── SKILL.md                 # CLI reference & troubleshooting (<350 words)
│   └── references/
│       └── output-schemas.md    # JSON output & error schemas (loaded on demand)
└── scouting-homes/
    └── SKILL.md                 # End-to-end scouting & narrative workflow (<400 words)
```

### Standard Conventions

- **Frontmatter (`agentskills.io`):** Each `SKILL.md` contains only `name` and `description` in YAML frontmatter:
  - `name`: lowercase alphanumeric characters and hyphens only, max 64 characters.
  - `description`: max 1024 characters (aim <500), written in third person, starting with `"Use when..."`, describing **triggering conditions and symptoms only** — never summarizing the skill's workflow or steps (so agents read the full `SKILL.md` rather than shortcutting from the description).
- **Progressive disclosure & token efficiency:**
  - Do not duplicate exhaustive CLI flag lists inline; direct agents to `home-scout --help` and `home-scout <cmd> --help` for full options.
  - Keep non-obvious semantics and error recovery inline in `SKILL.md`.
  - Offload exact JSON shapes to `references/output-schemas.md` so they are loaded only when an agent needs field-level reference.
- **Cross-referencing:** `scouting-homes` references `home-scout-cli` by skill name (`**REQUIRED SUB-SKILL:** Use home-scout-cli`), never with `@` file links that force-load tokens upfront.

## Skill 1: `home-scout-cli`

**Role:** Focused reference and troubleshooting skill for invoking `home-scout`, interpreting its output and filtering rules, and recovering from structured errors.

### Discovery Scope (`description`)

Triggers when an agent needs to invoke `home-scout` (`scout` or `inspect`), interpret its JSON output or filtering behavior, or recover from `INVALID_ARGS`, `GEOCODE_FAILED`, `PROVIDER_UNAVAILABLE`, `UPSTREAM_ERROR`, or `NOT_FOUND` errors.

### Invocation & Output Mode

- Run `home-scout ...` if installed on `PATH`, or `bun run src/cli.ts ...` from the repository root.
- Output is automatically formatted as JSON when stdout is non-TTY; pass `--json` to make JSON output explicit.
- In JSON mode, failures write `{ "error": "<code>", "message": "<msg>" }` to stderr.

### Non-Obvious CLI Semantics

1. **Two-step data model:** `scout` returns `HomeSummary` records only (no `description`, `features`, or `locationDetails.neighborhoods`). Use `inspect <id-or-url>` for full property attributes, and pass `--work` again on `inspect` if `distanceMiles` is needed.
2. **Off-market default:** Off-market, sold, and pending homes are included by default (`--include-off-market`). Pass `--no-include-off-market` only when the user explicitly restricts results to active for-sale listings.
3. **Effective price resolution:** For `for_sale` homes with a positive `listPrice`, `price.effective` uses `listPrice` (`source: "list_price"`). Otherwise, if `avm` is positive, it uses `avm` (`source: "avm"`). If neither is positive, `price.effective` is `null`.
4. **Straight-line distance:** `distanceMiles` and `--max-distance` measure straight-line great-circle (haversine) miles, not driving distance or commute time.
5. **Missing-field exclusion:** When a price (`--min-price`/`--max-price`), sqft (`--min-sqft`/`--max-sqft`), or distance (`--max-distance`) filter is active, homes missing that attribute (`null` or `0` for sqft) are excluded.
6. **Pre-filter fetch window:** `scout` fetches `max(limit * 5, 100)` raw records from the provider *before* applying price/sqft/distance filters. Broad `--location` queries (such as an entire metro or state) can return `0` matches even when qualifying homes exist.
7. **Deterministic sorting:** Matching homes are sorted by `distanceMiles` ascending (nulls last), then `price.effective` ascending (nulls last), then `id` ascending, then capped at `--limit`.
8. **Pool detection heuristic:** `features.hasPool` is `true` only when tags or `description` mention a pool, and `null` otherwise. Treat `null` as *unconfirmed*, never as confirmed absent.

### Error Recovery

| Error Code | Exit | Action |
|---|---|---|
| `INVALID_ARGS` | `2` | Provide at least `--location` or `--work` on `scout`; never pass `--max-distance` without `--work`. Verify numeric options are non-negative (integers for price/sqft/limit). |
| `GEOCODE_FAILED` | `1` | Nominatim could not resolve `--work`. Retry with a simpler US address/ZIP or pass literal `"lat,lng"` (which bypasses Nominatim). |
| `PROVIDER_UNAVAILABLE` | `1` | The Python `homeharvest` package is missing or unreachable. Surface setup instructions (`.venv`, `HOME_SCOUT_PYTHON`, or `pip install homeharvest`) and stop — do not fabricate listings. |
| `UPSTREAM_ERROR` | `1` | HomeHarvest/Realtor.com fetch failed or rate-limited. Retry once with a narrower `--location` or lower `--limit`, then report the error cleanly. |
| `NOT_FOUND` | `1` | On `inspect`, retry with the home's `address` or `url` from `scout` output when the `id` does not match. |

### Supporting Reference (`references/output-schemas.md`)

A concise reference documenting the exact JSON shapes for:
- `scout` stdout payload (`query`, `workLocation`, `count`, `homes[]` as `HomeSummary`)
- `inspect` stdout payload (`HomeDetails`: `HomeSummary` plus `description`, `features`, `locationDetails`)
- JSON stderr error payload (`error`, `message`)

## Skill 2: `scouting-homes`

**Role:** End-to-end workflow skill for scouting US homes, gathering full property details, handling school-district criteria honestly, and writing grounded, personalized recommendations.

### Discovery Scope (`description`)

Triggers when the user wants to scout, search, find, or evaluate US homes (including off-market homes) by price, square footage, school district, or distance to work, or asks for personalized home and neighborhood recommendations.

### Dependency

Starts with `**REQUIRED SUB-SKILL:** Use home-scout-cli` for command invocation, non-obvious CLI semantics, JSON schemas, and error recovery.

### Core Workflow

1. **Scope & run `scout`:**
   - Map the user's criteria to `home-scout scout` flags (`--location`, `--work`, `--max-distance`, `--min-price`, `--max-price`, `--min-sqft`, `--max-sqft`, `--limit`).
   - Keep off-market homes enabled (the default) unless the user explicitly restricts to active listings.
   - Choose a residential city or ZIP for `--location` rather than an entire state or metro so the pre-filter fetch window stays relevant. When `--work` is in a commercial district with few homes, search nearby residential cities/ZIPs via `--location` while keeping `--work` for distance calculation.
2. **Recover from empty or sparse results:**
   - If `count` is `0` or too small, retry systematically by: (a) checking adjacent residential cities/ZIPs, (b) raising `--limit` (which widens the `max(limit * 5, 100)` pre-filter fetch window), or (c) slightly loosening price/sqft/distance bounds.
   - Report every adjustment made to the user's original criteria.
3. **Inspect shortlisted homes (mandatory gate):**
   - Run `home-scout inspect <target> --work <work>` (omitting `--work` only if no work location was given) on the top 3–5 candidates before writing recommendations.
   - If `inspect` returns `NOT_FOUND` for an `id`, retry using the home's `address` or `url` from `scout`.
   - Never treat `scout` summary fields as sufficient for personalized recommendations or feature claims.
4. **School district handling (conditional):**
   - Always state that `home-scout` does not filter by school district yet.
   - If the user requested a school district **and** web search is available: check district assignments/boundaries for the shortlisted addresses or neighborhoods and label each candidate as confirmed match, mismatch, or unverified.
   - If the user requested a school district **and** web search is unavailable: mark school-district verification as unverified for each candidate.

### Recommendation Output Contract

Format recommendations using a positive, ordered contract per shortlisted home:

1. **Snapshot:** Address, listing status (`for_sale` / `off_market` / `sold` / `pending`), effective price labeled with its source (`list` vs `est`/AVM), sqft, beds/baths, straight-line distance to work (explicitly labeled as straight-line), and URL if present.
2. **Personalized fit:** Concrete links between *inspected* data (`description`, `features.tags`, `hasPool`, `parking`, `lotSqft`, `hoaFee`) and the user's known preferences or hobbies. Treat `null` fields (e.g., `hasPool: null`) as unconfirmed rather than absent.
3. **Neighborhood & home narrative:** A grounded narrative explaining why the user would like both the neighborhood (`locationDetails.neighborhoods`, `county`, `zipCode`, plus school-district status when requested) and the particular home.

### Failure & Anti-Fabrication Gate

If `home-scout` fails (e.g., `PROVIDER_UNAVAILABLE`, `UPSTREAM_ERROR`) or returns zero matches after recovery, stop and report the exact gap and error/criteria used. Never invent listings, prices, descriptions, or property features.

## Testing & Verification Strategy

Skills are authored and verified using the `/writing-skills` TDD cycle (**RED -> GREEN -> REFACTOR**), one skill at a time. `home-scout-cli` must be completed and verified before authoring `scouting-homes`.

### Phase A: `home-scout-cli`

1. **RED (baseline without skill):** Run fresh-context subagents on two scenarios and record exact mistakes/rationalizations verbatim:
   - *Invocation & semantics:* Build a `scout` + `inspect` flow for off-market and for-sale homes near an ambiguous work address; interpret `price.source: "avm"`, straight-line distance, and `hasPool: null`.
   - *Error recovery:* Handle `GEOCODE_FAILED` (recover via `"lat,lng"`), `INVALID_ARGS` (`--max-distance` without `--work`), `0`-result broad `--location`, `inspect` `NOT_FOUND` (retry with `address`/`url`), and `PROVIDER_UNAVAILABLE` (must not fabricate listings).
2. **GREEN:** Author minimal `skills/home-scout-cli/SKILL.md` (<350 words) and `references/output-schemas.md` targeting observed failures. Verify `agentskills.io` frontmatter (`name` regex, trigger-only `"Use when..."` `description`), check word count via `wc -w`, and re-run both scenarios WITH the skill.
3. **REFACTOR:** Plug any remaining ambiguities or gaps and re-verify until compliant.

### Phase B: `scouting-homes`

1. **RED (baseline without skill):** Run fresh-context subagents on two pressure scenarios:
   - *Urgency + personalization + school district:* User urgently wants homes under budget near work in a named school district tailored to a known hobby (e.g., a pool). Checks whether the agent skips `inspect`, infers uninspected features from `scout`, silently drops school district, or labels straight-line distance as drive time.
   - *Empty/error recovery under urgency:* `scout` returns `0` matches or fails while the user is in a hurry. Checks whether the agent systematically adjusts search scope or fabricates homes.
2. **Output-contract micro-test:** For the recommendation output contract (`Snapshot` -> `Personalized fit` -> `Neighborhood & home narrative`), run 5+ fresh-context reps per variant against a no-guidance control, reading every response manually to verify convergent structure.
3. **GREEN:** Author minimal `skills/scouting-homes/SKILL.md` (<400 words), matching guidance form to each observed failure type:
   - Discipline skips under pressure -> explicit prohibition + rationalization table + red flags.
   - Wrong output shape -> positive recipe (stated parts in order).
   - Omitted required element -> structural slot in the template.
   - Conditional behavior (school districts) -> conditional keyed to observable predicate (whether district requested + whether web search is available).
   Verify frontmatter, word count (`wc -w`), and re-run scenarios WITH the skill.
4. **REFACTOR:** Capture any new rationalizations surfaced in testing, close loopholes, and re-verify until compliant.

## Laws

No laws: this design only authors Markdown agent skill documentation (`skills/home-scout-cli/SKILL.md`, `skills/home-scout-cli/references/output-schemas.md`, and `skills/scouting-homes/SKILL.md`) and modifies no application code or concurrent protocol, so it states no new pure or behavioral rule for Bend or FizzBee to check. Existing CLI laws in [spec/LAWS.bend](../../../spec/LAWS.bend) remain unchanged.
