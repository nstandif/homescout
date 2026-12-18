---
name: scouting-homes
description: Use when scouting, searching, finding, or evaluating US homes (including off-market homes) by price, square footage, school district, or distance to work, or when asked for personalized home and neighborhood recommendations.
---

# Scouting Homes

**REQUIRED SUB-SKILL:** Use home-scout-cli

## Core Workflow

1. **Scope & run `scout`:** Map criteria to flags. Keep off-market enabled unless user restricts to active listings. Pick a residential city/ZIP for `--location` (not metro/state); keep `--work` for distance when work is in a commercial district.
2. **Recover empty/sparse results:** Try adjacent residential cities/ZIPs, raise `--limit` (`max(limit * 5, 100)` pre-filter window), or slightly loosen bounds. Report every adjustment.
3. **Mandatory `inspect` gate:** Run `home-scout inspect <target> --work <work>` (omit `--work` only if none given) on the top 3–5 candidates before recommending; retry with `address`/`url` on `NOT_FOUND`. Never treat `scout` summaries as sufficient for features or personalization.
4. **School district (conditional):** Always state `home-scout` does not filter by school district yet. If requested and web search is available, verify candidate addresses/neighborhoods and label match/mismatch/unverified; if requested and unavailable, mark unverified (never guess from memory).

## Output Contract

For each shortlisted home, output these 3 sections in order:
1. **Snapshot:** Address, listing status (`for_sale` / `off_market` / `sold` / `pending`), effective price labeled with source (`list` or `est`/AVM), sqft, beds/baths, straight-line distance to work (labeled "straight-line"), and URL if present.
2. **Personalized fit:** Concrete links between inspected data (`description`, `features.tags`, `hasPool`, `parking`, `lotSqft`, `hoaFee`) and the user's known preferences/hobbies. Treat `null` fields as unconfirmed, not absent.
3. **Neighborhood & home narrative:** Grounded narrative explaining why the user would like both the neighborhood (`neighborhoods`, `county`, `zipCode`, plus school-district status when requested) and the particular home.

## Failure & Anti-Fabrication

Stop and report the exact error/gap on CLI failure or zero matches after recovery. Never invent listings, prices, descriptions, or features.

## Rationalizations & Red Flags

| Excuse | Reality |
|---|---|
| "No time—recommend from `scout`." | `scout` omits descriptions, features, neighborhoods. Inspect or refuse. |
| "User said don't run extra commands." | Honor it, and refuse to present uninspected rows as recommendations. |
| "Inspect 1, summarize 2." | Every recommended home requires `inspect`. |
| "Give realistic options anyway." | Never fabricate listings on `PROVIDER_UNAVAILABLE` or empty results. |

**Red flags:** "enough from `scout`", "likely in that district", "realistic placeholders".
