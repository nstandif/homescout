# Home Scout MCP Wrapper Design

## Context & Problem

On ChatGPT Desktop / Codex, Home Scout was packaged as a skills-only plugin (`plugins/home-scout/`) invoking a bundled Node.js CLI (`node <skill-dir>/scripts/home-scout.mjs <cmd> --json`). In Desktop chat sessions, the model reported it could not access Home Scout's search tools.

Per `create-plugin`'s local plugin guidance, Desktop/Codex plugins expose callable tools via a local `stdio` MCP server declared in `plugins/home-scout/mcp.json` using `${PLUGIN_ROOT}`.

## Goals

- Expose Home Scout's existing `scout` and `inspect` capabilities as MCP tools over `stdio` for Desktop/Codex plugins.
- Use the official `@modelcontextprotocol/sdk` (`McpServer` + `StdioServerTransport`) so protocol framing, initialization, capabilities, notifications, and error handling follow the MCP spec.
- Share core `scout` and `inspect` execution logic directly in-process with `src/cli.ts` so CLI and MCP behavior cannot drift, and bundle the server into a single self-contained Node ESM file (`plugins/home-scout/server/home-scout-mcp.mjs`).
- Keep scope strictly to wrapping the existing `scout` and `inspect` surface (new filters such as `minBeds` / `hasPool` are out of scope for this design).

## Non-Goals

- Adding new scouting filters (`minBeds`, `hasPool`) in this change.
- Remote HTTP/SSE MCP hosting for web/mobile (local `stdio` is for Desktop/Codex only).
- Changing HomeHarvest GraphQL queries, Nominatim geocoding, or CLI flag semantics.

## Architecture

1. **Shared core (`src/core/scout.ts`, or extracted from `src/cli.ts`):**
   - `executeScout(input, deps)`: validates `location`/`work` and `maxDistanceMiles`, geocodes `work` if given, computes `fetchLimit = Math.max(limit * 5, 100)`, queries `provider.scout(...)`, computes straight-line `distanceMiles`, filters with `matchesCriteria`, and sorts/limits with `sortAndLimitHomes`.
   - `executeInspect(input, deps)`: validates `idOrUrl`, geocodes `work` if given, calls `provider.inspect(idOrUrl)`, throws `AppError("NOT_FOUND", ...)` when missing, and enriches with `distanceMiles`.
   - Both `src/cli.ts` and `src/mcp-server.ts` call these shared functions with injectable `provider` and `geocode` dependencies.
2. **MCP server (`src/mcp-server.ts` + `src/mcp-entry.ts`):**
   - Uses `McpServer` and `StdioServerTransport` from `@modelcontextprotocol/sdk`.
   - Registers two tools: `scout` and `inspect`, with schemas matching the existing CLI options and defaults (`includeOffMarket: true`, `limit: 20`).
   - Maps structured results to JSON text content and `AppError` / unexpected errors to `{ isError: true, content: [{ type: "text", text: JSON.stringify({ error, message }) }] }`.
   - Uses a separate `src/mcp-entry.ts` calling `startStdioServer()` because `bun build --target=node --format=esm` replaces `import.meta.main` with `false`.
3. **Plugin manifest & bundling:**
   - `plugins/home-scout/mcp.json` declares `home-scout` as a `stdio` server running `node ${PLUGIN_ROOT}/server/home-scout-mcp.mjs` with `cwd: ${PLUGIN_ROOT}`.
   - `mise.toml` `[tasks.bundle]` builds `plugins/home-scout/server/home-scout-mcp.mjs` via `bun build src/mcp-entry.ts --target=node --format=esm --outfile plugins/home-scout/server/home-scout-mcp.mjs`.
   - `skills/scouting-homes/SKILL.md` (and synced `plugins/home-scout/skills/scouting-homes/SKILL.md`) prefers the MCP `scout`/`inspect` tools when available and falls back to `node <skill-dir>/scripts/home-scout.mjs <cmd> --json`.

## Rules

### Scout Argument Validation

A `scout` call is valid if and only if at least one of `location` or `work` is provided, and whenever `maxDistanceMiles` is provided, `work` is also provided. Invalid calls return `INVALID_ARGS` before calling the geocoder or provider.

- Law: `scout_missing_location_and_work_rejected`
- Law: `scout_max_distance_without_work_rejected`
- Law: `scout_with_work_passes`
- Law: `scout_with_location_no_distance_passes`

### Inspect Argument Validation

An `inspect` call is valid if and only if a non-empty `idOrUrl` is provided. A missing `idOrUrl` returns `INVALID_ARGS` before calling the geocoder or provider.

- Law: `inspect_missing_target_rejected`
- Law: `inspect_with_target_passes`

### Fetch Limit Computation

When `scout` calls the provider, the upstream `fetchLimit` is `max(limit * 5, 100)` so downstream client-side filtering (price, sqft, distance) has headroom even for small `limit` values.

- Law: `fetch_limit_at_least_floor`
- Law: `fetch_limit_at_least_scaled_limit`
- Law: `fetch_limit_is_floor_when_scaled_small`
- Law: `fetch_limit_is_scaled_when_above_floor`

### Tool Error Mapping

MCP tool outcomes never silently turn errors into successful responses: `Success` maps to `isError: false` with no error code, and every failure outcome (`InvalidArgs`, `NotFound`, `ProviderError`, `UnknownError`) maps to `isError: true` with its corresponding error code.

- Law: `tool_success_is_not_error`
- Law: `tool_failure_sets_is_error`
- Law: `tool_invalid_args_code_preserved`
- Law: `tool_not_found_code_preserved`
- Law: `tool_provider_error_code_preserved`
- Law: `tool_unknown_error_code_preserved`

## Laws

The pure model lives in [spec/laws/mcp.bend](../../../spec/laws/mcp.bend), with laws in [spec/LAWS.bend](../../../spec/LAWS.bend) and proofs in [spec/PROOF.bend](../../../spec/PROOF.bend).

There are no FizzBee behavioral specs for this design: `@modelcontextprotocol/sdk` owns stdio framing, initialization handshake, notifications, and request-id correlation, and the two registered tool handlers are stateless request/response calls with no shared mutable state or multi-step actor protocol.

## Migration Note

Uncommitted work-in-progress files currently contain a zero-dependency JSON-RPC 2.0 draft in `src/mcp-server.ts`, plus `src/mcp-entry.ts`, `plugins/home-scout/mcp.json`, and the `mise.toml` bundle step. Implementation under this design will replace the hand-rolled JSON-RPC handler in `src/mcp-server.ts` with `@modelcontextprotocol/sdk` and extract the shared `executeScout`/`executeInspect` core from `src/cli.ts`.

## Verification Plan (for Implementation Phase)

1. Build the Bend harness for `spec/laws/mcp.bend` (or extend an existing harness) and run `fast-check` differential property tests against the compiled model for `validate_scout_args`, `validate_inspect_args`, `compute_fetch_limit`, and `map_tool_outcome`.
2. Add unit and stdio integration tests verifying `initialize`, `tools/list`, `tools/call` for `scout`/`inspect`, `INVALID_ARGS`, `NOT_FOUND`, and unknown tools against the bundled `plugins/home-scout/server/home-scout-mcp.mjs`.
3. Run `mise run verify` (`bun test`, `bunx tsc --noEmit`, `bend spec/PROOF.bend`).
