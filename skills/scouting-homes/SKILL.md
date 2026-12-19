---
name: scouting-homes
description: Use when scouting, searching, finding, or evaluating US homes (including off-market homes) by price, square footage, school district, or distance to work, or when asked for personalized home and neighborhood recommendations.
---

# Scouting Homes

**Tool / CLI invocation:** When Home Scout MCP tools (`scout`, `inspect`) are connected, call them directly. Otherwise, execute the bundled script next to this `SKILL.md`: `node <skill-dir>/scripts/home-scout.mjs <cmd> --json` (or `node scripts/home-scout.mjs <cmd> --json` when `cwd` is the skill directory). Do not assume `home-scout` is installed on `PATH`—if `home-scout` is missing, locate `scripts/home-scout.mjs` alongside `SKILL.md`. See [references/home-scout-cli.md](references/home-scout-cli.md) and [references/output-schemas.md](references/output-schemas.md) for semantics, error recovery, and JSON schemas.

## Core Workflow

1. **Scope & run `scout`:** Call the MCP `scout` tool (or run `node <skill-dir>/scripts/home-scout.mjs scout ... --json`). Map criteria to parameters/flags; keep off-market enabled unless restricted to active listings. For interactive map/photo browsing of active listings, lean on connected Zillow/Redfin apps when available. Pick a residential city/ZIP for `location`/`--location` (not metro/state); keep `work`/`--work` for distance in commercial districts.
2. **Recover empty/sparse results:** Try adjacent residential cities/ZIPs, raise `limit`/`--limit` (`max(limit * 5, 100)` pre-filter window), or slightly loosen bounds. Report every adjustment.
3. **Mandatory `inspect` gate:** Call the MCP `inspect` tool (or run `node <skill-dir>/scripts/home-scout.mjs inspect <target> --work <work> --json`; omit `work` only if unset) on top 3–5 candidates before recommending; retry with `address`/`url` on `NOT_FOUND`. Never personalize or claim features from `scout` alone.
4. **School district (conditional):** State `home-scout` cannot filter by school district yet. If requested, verify addresses/neighborhoods via web search or partner apps (label match/mismatch/unverified), or mark unverified when unavailable (never guess).

## Output Contract

For each shortlisted home, output these 3 sections in order:
1. **Snapshot:** Embed `![address](primaryPhoto)` when non-null (omit if `null`). Include address, status (`for_sale`/`off_market`/`sold`/`pending`), effective price with source (`list` or `est`/AVM), sqft, beds/baths, straight-line distance to work (labeled "straight-line"), and URL if present.
2. **Personalized fit:** Concrete links between inspected data (`description`, `features.tags`, `hasPool`, `parking`, `lotSqft`, `hoaFee`) and the user's known preferences/hobbies. Treat `null` fields as unconfirmed, not absent.
3. **Neighborhood & home narrative:** Grounded narrative explaining why the user would like both the neighborhood (`neighborhoods`, `county`, `zipCode`, plus school-district status when requested) and the particular home.

## Failure & Anti-Fabrication

Stop and report the exact error/gap on CLI failure or empty recovery. Never invent listings, prices, photos, descriptions, or features.

## Rationalizations & Red Flags

| Excuse | Reality |
|---|---|
| "No time—recommend from `scout`." | `scout` omits descriptions, features, neighborhoods. Inspect or refuse. |
| "User said don't run extra commands." | Honor it, and refuse to present uninspected rows as recommendations. |
| "Inspect 1, summarize 2." | Every recommended home requires `inspect`. |
| "Give realistic options anyway." | Never fabricate listings on `PROVIDER_UNAVAILABLE` or empty results. |

**Red flags:** "enough from `scout`", "likely in that district", "realistic placeholders".
