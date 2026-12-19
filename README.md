# `home-scout`

A CLI and portable **Agent Plugin** (`home-scout`) for scouting US homes — including off-market properties — by price, square footage, and straight-line distance to work.

## Installing via ChatGPT Plugin Marketplace

This repo includes a plugin marketplace manifest at [`.agents/plugins/marketplace.json`](.agents/plugins/marketplace.json) pointing to the self-contained plugin at [`plugins/home-scout/`](plugins/home-scout/).

1. In ChatGPT, open **Add plugin marketplace**.
2. Enter `https://github.com/nstandif/homescout` (leave the path blank).
3. Install **Home Scout**.

Verified working in ChatGPT Desktop (`v0.3.0`) via the bundled local stdio MCP server (`plugins/home-scout/mcp.json` → `plugins/home-scout/server/home-scout-mcp.mjs`).

### Runtime prerequisites

Wherever the plugin executes its scripts or MCP server, ensure:
- **Node.js 22+** (to run the self-contained `scripts/home-scout.mjs` CLI bundle and `server/home-scout-mcp.mjs` stdio MCP server; required by `ky@2.3.0` for `AbortSignal.any`)
- **Outbound network access** for Nominatim geocoding and Realtor.com GraphQL queries.

### Smoke check

```bash
node plugins/home-scout/skills/scouting-homes/scripts/home-scout.mjs --help
node plugins/home-scout/skills/scouting-homes/scripts/home-scout.mjs scout --location "Bellevue, WA" --max-price 1200000 --min-sqft 1800 --limit 5 --json
```

## Building from source

Requires [Bun](https://bun.sh/) and optionally [mise](https://mise.jdx.dev/):

```bash
bun install
mise run bundle   # builds dist/skills/scouting-homes{,.zip} and syncs plugins/home-scout/skills/scouting-homes/
```

The generated `dist/skills/scouting-homes.zip` is gitignored; use it if you need a standalone zip upload (e.g., manual Skill upload or plugin directory submission).

Other commands:

```bash
bun run dev -- --help   # run CLI directly with Bun
bun test                # run tests
bunx tsc --noEmit       # typecheck
mise run verify         # full test, typecheck, and Bend proof gate
```

## Known limitations

- **School districts:** `home-scout` does not filter by school district yet; the skill verifies districts via web search or partner apps when available and labels unverified results clearly.
- **Distance:** `distanceMiles` and `--max-distance` use straight-line (haversine) miles, not driving distance or commute time.
- **Data source:** Property data is queried from Realtor.com's GraphQL API, so rate limits, anti-bot responses, or schema changes can occur.
