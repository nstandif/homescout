# `home-scout`

A CLI and single-file **Agent Skill** bundle (`scouting-homes`) for scouting US homes — including off-market properties — by price, square footage, and straight-line distance to work.

## What's in the bundle

The packaged skill archive lives at [`dist/skills/scouting-homes.zip`](dist/skills/scouting-homes.zip) (single root `SKILL.md`, deterministic build):

- `SKILL.md` — scouting workflow, mandatory `inspect` gate, and output contract
- `references/home-scout-cli.md` — CLI invocation, semantics, and error recovery
- `references/output-schemas.md` — `scout`, `inspect`, and error JSON schemas
- `scripts/home-scout.mjs` — standalone Node.js-compatible ESM bundle
- `scripts/homeharvest.py` — thin Python wrapper around `homeharvest`
- `scripts/requirements.txt` — Python dependency (`homeharvest`)

## Using the skill zip

1. Download or locate `dist/skills/scouting-homes.zip`.
2. Upload the `.zip` to ChatGPT (or unzip it into your agent's skills directory).
3. Ensure the runtime environment has:
   - **Node.js** (to run `scripts/home-scout.mjs`)
   - **Python 3** with `homeharvest` installed:
     ```bash
     pip install -r scripts/requirements.txt
     ```
     (You can point to a virtualenv interpreter via `HOME_SCOUT_PYTHON`.)
   - **Outbound network access** for Nominatim geocoding and HomeHarvest.

### Smoke check

After unzipping `scouting-homes.zip`:

```bash
node scripts/home-scout.mjs --help
node scripts/home-scout.mjs scout --location "Bellevue, WA" --max-price 1200000 --min-sqft 1800 --limit 5 --json
```

## Building from source

Requires [Bun](https://bun.sh/) (and optionally [mise](https://mise.jdx.dev/) for formal proof/model tasks):

```bash
bun install
bun run bundle   # builds dist/skills/scouting-homes.zip and dist/skills/scouting-homes/
```

Other scripts:

```bash
bun run dev -- --help   # run CLI directly with Bun
bun test                # run tests
bunx tsc --noEmit       # typecheck
mise run verify         # full test, typecheck, and Bend proof gate
```

## Known limitations

- **School districts:** `home-scout` does not filter by school district yet; the skill verifies districts via web search or partner apps when available and labels unverified results clearly.
- **Distance:** `distanceMiles` and `--max-distance` use straight-line (haversine) miles, not driving distance or commute time.
- **Data source:** Property data is fetched via `homeharvest` (upstream scraping), so rate limits, anti-bot responses, or schema changes can occur.
