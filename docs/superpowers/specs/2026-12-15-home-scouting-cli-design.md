# Home Scouting CLI Design

- Date: 2026-12-15
- Intent: [intent/2026-12-15-chatgpt-home-scouting.md](../../intent/2026-12-15-chatgpt-home-scouting.md)
- Status: Draft (pending review)

## Overview

`home-scout` is a standalone TypeScript CLI (running on Bun with Commander.js) that serves as the foundation for a personal ChatGPT plugin skill. It lets ChatGPT scout US homes—both for-sale and off-market—against pricing, square footage, and straight-line distance to work, and inspect individual homes for rich descriptions and property features (e.g., pool, yard, lot attributes).

> **Scope note:** School district filtering and school ratings are deferred to a later iteration, as `HomeHarvest` (Realtor.com) covers off-market homes, pricing/AVM, square footage, coordinates, descriptions, and property tags out of the box without school district data.

## Architecture

The CLI is organized into four focused layers with a clear boundary between pure domain logic and external providers:

1. **CLI Layer (`src/cli.ts`, `src/formatters/output.ts`)**
   - Uses `commander` (Click-style subcommands, typed options, and help output).
   - Exposes `scout` and `inspect` subcommands.
   - Outputs structured JSON when `--json` is passed or when stdout is non-TTY (the default for ChatGPT skill invocation), and concise text when run interactively in a terminal without `--json`.

2. **Pure Domain Layer (`src/domain/types.ts`, `src/domain/scouting.ts`)**
   - Defines canonical types (`HomeSummary`, `HomeDetails`, `ScoutCriteria`, `PropertyProvider`).
   - Implements pure, deterministic functions for effective price resolution, haversine distance in miles, criteria matching, and result sorting/capping.

3. **Provider Layer (`src/providers/homeharvest.ts`)**
   - Implements `PropertyProvider` by shelling out to a small Python helper (via `uv run` / `python3`) that calls `ZacharyHampton/HomeHarvest` (`scrape_property`) and emits JSON to stdout.
   - Supports `for_sale`, `off_market`, `sold`, and `pending` listing types from Realtor.com.
   - Normalizes HomeHarvest records (`property_id`, `property_url`, `formatted_address`, `status`, `list_price`, `estimated_value`, `sqft`, `beds`, `full_baths`/`half_baths`, `year_built`, `lot_sqft`, `latitude`, `longitude`, `text`, `tags`/`stories`/`garage`/`pool` attributes) into `HomeSummary` / `HomeDetails`.
   - Isolates HomeHarvest behind `PropertyProvider` so school-district enrichment or additional providers can be added in a later iteration without changing the CLI or domain logic.

4. **Geocoding Layer (`src/providers/nominatim.ts`)**
   - Parses literal `"lat,lng"` coordinates directly without network calls.
   - Geocodes free-text addresses (such as `--work`) via OpenStreetMap Nominatim with a `User-Agent` header so straight-line haversine distance can be computed locally.

## Commands

### `home-scout scout`

Searches for US homes (including off-market homes by default) and filters them by price, square footage, and distance to work.

Options:
- `--location <query>`: City/state, ZIP, or address to search around (defaults to `--work` if omitted).
- `--work <address-or-latlng>`: Work address or `"lat,lng"` used to compute straight-line distance.
- `--max-distance <miles>`: Maximum straight-line distance from `--work` in miles (requires `--work`).
- `--min-price <usd>` / `--max-price <usd>`: Minimum/maximum effective price in USD.
- `--min-sqft <sqft>` / `--max-sqft <sqft>`: Minimum/maximum living area in square feet.
- `--include-off-market` / `--no-include-off-market`: Include off-market/sold homes (default: `true`).
- `--limit <n>`: Maximum number of homes to return (default: `20`).
- `--json`: Force JSON output.

JSON output includes `query`, `workLocation`, `count`, and `homes` (each with `id`, `url`, `address`, `status`, `price`, `sqft`, `beds`, `baths`, `yearBuilt`, `lotSqft`, `distanceMiles`, `lat`, `lng`).

### `home-scout inspect <id-or-url>`

Fetches full details for a single home (accepting a `property_id`, `homeharvest:<id>`, or Realtor.com property URL/address) so ChatGPT can connect property attributes to user preferences and write personalized neighborhood/home fit narratives.

Options:
- `--work <address-or-latlng>`: Optional work location to compute `distanceMiles`.
- `--json`: Force JSON output.

JSON output extends the home summary with `description` (`text`), `features` (`hasPool`, `parking`, `lotSqft`, `tags`, `hoaFee`), and `locationDetails` (`neighborhoods`, `county`, `zipCode`).

## Domain Rules

### Effective Pricing

When evaluating a home's price:
- If the home is currently for sale (`forSale` is true) and has a positive `listPrice`, its effective price is `listPrice`.
- Otherwise, if the home has a positive estimated value (`avm`), its effective price is `avm`.
- Otherwise, the effective price is unavailable (`None`).

Laws: `for_sale_uses_list_price`, `off_market_uses_avm`, `missing_price_returns_none`

### Filtering Criteria

A home is included by `matchesCriteria` if and only if it passes all active filters:
- **Price:** If neither `minPrice` nor `maxPrice` is set, every home passes. If either bound is set, a home with no effective price is excluded; otherwise its effective price must satisfy `minPrice <= price <= maxPrice` for each active bound.
- **Sqft:** If neither `minSqft` nor `maxSqft` is set, every home passes. If either bound is set, a home with missing (`0`) sqft is excluded; otherwise `minSqft <= sqft <= maxSqft` for each active bound.
- **Distance to work:** If `maxDistance` is set, the home's straight-line haversine distance (in miles, modeled in tenths of a mile) must satisfy `distance <= maxDistance`.

Laws: `no_price_filter_passes_all`, `missing_price_excluded_when_filtered`, `price_max_enforced`, `price_min_enforced`, `missing_sqft_excluded_when_filtered`, `sqft_max_enforced`, `distance_bound_enforced`, `matches_iff_all_pass`

### Result Ordering and Limit

`scout` sorts matching homes deterministically (by distance ascending when `--work` is set, then effective price ascending) and caps the returned list with `takeN(homes, limit)`. The output length never exceeds `limit` and never exceeds the number of matching homes.

Laws: `take_n_le_limit`, `take_n_le_input`

## Error Handling

- **Invalid arguments:** Missing both `--location` and `--work` on `scout`, or `--max-distance` without `--work`, exits with code `2` and an explicit validation message (or JSON error object in `--json` mode).
- **Missing Python / HomeHarvest dependency:** If `homeharvest` is not installed or fails to run, exits with a structured `PROVIDER_UNAVAILABLE` error and setup instructions.
- **Upstream rate limiting / fetch failure:** Returns a structured `UPSTREAM_ERROR` with details.
- **Geocoding failure:** Unresolvable `--work` returns `GEOCODE_FAILED`.
- **Missing fields:** Homes missing optional attributes (e.g., pool, tags) are returned with `null`/empty rather than failing the entire query; homes missing a filtered attribute (price or sqft when those filters are active) are excluded per the filtering rules.

## Laws

The pure rules above are modeled and formally proved in [spec/LAWS.bend](../../../spec/LAWS.bend), [spec/laws/scouting.bend](../../../spec/laws/scouting.bend), and [spec/PROOF.bend](../../../spec/PROOF.bend).

There are no behavioral (multi-actor / concurrency / crash-recovery) rules in this design, as `home-scout` is a single-user, stateless-per-invocation CLI; therefore no FizzBee `.fizz` spec is needed.
