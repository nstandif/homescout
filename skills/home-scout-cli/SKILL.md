---
name: home-scout-cli
description: Use when invoking the home-scout CLI (scout or inspect), interpreting its JSON output or filtering behavior, or recovering from INVALID_ARGS, GEOCODE_FAILED, PROVIDER_UNAVAILABLE, UPSTREAM_ERROR, or NOT_FOUND errors.
---

# `home-scout` CLI

## Invocation

Run `node scripts/home-scout.mjs <cmd>` (in a bundled skill dir), `home-scout <cmd>` (if on `PATH`), or `bun run src/cli.ts <cmd>` from repo root. Auto-JSON on non-TTY; pass `--json` interactively (TTY `inspect` omits `hasPool`/`neighborhoods`). Run `--help` or `<cmd> --help` for full flags.

## Non-Obvious Semantics

1. **`scout` is summary-only:** omits `description`, `features`, and `locationDetails.neighborhoods`. Run `inspect <id-or-url> --json` and pass `--work` again for `distanceMiles`.
2. **Off-market default:** includes `for_sale`, `off_market`, `sold`, and `pending`. Pass `--no-include-off-market` for active `for_sale` only.
3. **Effective price:** `listPrice` (`source: "list_price"`) if `for_sale` and `> 0`; else `avm` (`source: "avm"`, estimate) if `> 0`; else `null`.
4. **Straight-line distance:** `distanceMiles` and `--max-distance` are haversine miles, not driving distance or commute time.
5. **Missing values dropped:** active price/sqft/distance filters exclude homes missing that field (`null`, or `sqft <= 0`).
6. **Pre-filter window:** `scout` fetches `max(limit * 5, 100)` raw records *before* filtering; broad `--location` (state/metro) can return `0`—narrow to city/ZIP or raise `--limit`.
7. **Sort order:** `distanceMiles` asc, `price.effective` asc (both nulls last), `id` asc, capped at `--limit`.
8. **`hasPool`:** `true` only if tags/`description` mention a pool, else `null` (unconfirmed, never confirmed absent).

## Error Recovery

| Error | Exit | Action |
|---|---|---|
| `INVALID_ARGS` | 2 | Fix flags (`--max-distance` needs `--work`; pass `--location` or `--work`). |
| `GEOCODE_FAILED` | 1 | Retry `--work` with a street address or literal `"lat,lng"`. |
| `PROVIDER_UNAVAILABLE` | 1 | Stop—never fabricate listings. Report `pip install -r scripts/requirements.txt` or `pip install homeharvest` (`.venv/bin/python3` / `HOME_SCOUT_PYTHON`). |
| `UPSTREAM_ERROR` | 1 | Retry once with a narrower `--location` or lower `--limit` if transient, then report `message`. |
| `NOT_FOUND` | 1 | Retry `inspect` with `address`, then `url` (keep `--work`). |

## Schemas

See [references/output-schemas.md](references/output-schemas.md).
