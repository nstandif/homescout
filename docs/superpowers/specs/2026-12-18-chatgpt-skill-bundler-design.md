# ChatGPT Skill Bundler Design

- Date: 2026-12-18
- Intent: [intent/2026-12-15-chatgpt-home-scouting.md](../../../intent/2026-12-15-chatgpt-home-scouting.md)
- CLI Design: [docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md](./2026-12-15-home-scouting-cli-design.md)
- Status: Approved

## Overview

This design specifies a local bundler (`src/bundler/`) that packages Agent Skills authored under `skills/` together with a Node.js-compatible single-file build of `home-scout` (`scripts/home-scout.mjs`), the Python helper (`scripts/homeharvest.py`), and `scripts/requirements.txt` into validated unpacked directories (`dist/skills/<name>/`) and deterministic `.zip` archives (`dist/skills/<name>.zip`) that comply with OpenAI Agent Skills packaging limits.

### Boundary with `feat/home-scout-skills`

The separate `feat/home-scout-skills` worktree owns authoring the Agent Skill Markdown files under `skills/` (including `skills/home-scout-cli/` and `skills/scouting-homes/`). To avoid stepping on that work:

- This bundler does **not** author a competing `SKILL.md` and does **not** modify `skills/`.
- It treats `--skills-dir` (default `./skills`) as an external input, discovering every immediate subdirectory that contains a root `SKILL.md` (case-insensitive) and packaging each one independently.
- `skills/` (`skills/home-scout-cli/` and `skills/scouting-homes/`) is present on `main`, so `bun run bundle` packages the real repo skills directly while unit/negative tests use isolated fixture skills under `tests/fixtures/skills/` (or temp directories) so tests never mutate `skills/`.

## Architecture

The bundler is organized into four focused components plus two targeted Node.js compatibility fixes in `home-scout`:

1. **Node.js Compatibility Fixes (`src/providers/homeharvest.ts`, `src/bundle-entry.ts`)**
   - In `src/providers/homeharvest.ts`, replace `Bun.spawn` with `node:child_process` `spawn`, and resolve `homeharvest.py` via `fileURLToPath(new URL("./homeharvest.py", import.meta.url))` so the bundled script runs under both Node.js and Bun and locates `scripts/homeharvest.py` next to `scripts/home-scout.mjs`.
   - Add `src/bundle-entry.ts` (`await createProgram().parseAsync(process.argv)`) as the `Bun.build({ target: "node", format: "esm" })` entrypoint instead of relying on Bun-only `import.meta.main`. Keep `src/cli.ts` side-effect-free when imported by tests.

2. **Multi-Skill Discovery, Build & Staging (`src/bundler/build.ts`, `src/bundler/cli.ts`)**
   - Exposed via `bun run bundle` and `mise run bundle`.
   - CLI options:
     - `--skills-dir <dir>`: Root directory scanned for skill subdirectories (default: `./skills`).
     - `--skill <name>`: Package only the named skill subdirectory (repeatable or single filter; errors if not found).
     - `--out-dir <dir>`: Output root directory for `dist/skills/<name>/` and `dist/skills/<name>.zip` (default: `./dist/skills`).
     - `--validate-only`: Build, stage in memory, validate entries and zip size, and report results without writing output files.
     - `--json`: Emit structured JSON summary/errors.
   - Builds `scripts/home-scout.mjs` **once per invocation** via `Bun.build({ entrypoints: ["src/bundle-entry.ts"], target: "node", format: "esm" })` into memory.
   - For each discovered skill directory, collects all files recursively, copies them verbatim under normalized archive paths, and injects:
     - `scripts/home-scout.mjs` (compiled CLI + `commander`, zero external JS dependencies)
     - `scripts/homeharvest.py` (copied from `src/providers/homeharvest.py`)
     - `scripts/requirements.txt` (generated/sourced declaring `homeharvest`)
   - If a source skill already contains any of those three exact injected paths (`scripts/home-scout.mjs`, `scripts/homeharvest.py`, `scripts/requirements.txt`), the path enters the duplicate-path check and fails validation rather than silently overwriting source files.

3. **Pure Validation Layer (`src/bundler/types.ts`, `src/bundler/validation.ts`)**
   - Defines canonical bundle entry types (`BundleEntry`, `ManifestFrontmatter`, `BundleViolation`, `BundleValidationResult`) and OpenAI Agent Skills limits.
   - Normalizes entry paths (`\` converted to `/`, leading `./` stripped).
   - Parses YAML frontmatter from the root `SKILL.md` and checks `name` (`^[a-z0-9]+(-[a-z0-9]+)*$`, length 1–64) and non-empty `description` (length 1–1024).
   - Evaluates the pure validation rules formally modeled in `spec/laws/bundler.bend` and proved in `spec/LAWS.bend` / `spec/PROOF.bend`.

4. **Deterministic ZIP Writer (`src/bundler/zip.ts`)**
   - Pure TypeScript implementation using `node:zlib` (`deflateRawSync`) with no external `zip` binary requirement.
   - Computes CRC-32, sorts entries lexicographically by normalized UTF-8 path, stamps every entry with fixed DOS timestamp `1980-01-01 00:00:00`, and sets Unix file mode `0o100755` for `scripts/*` and `0o100644` for all other entries.
   - Identical inputs always produce byte-identical `.zip` archives.
   - Writes output zips atomically via temp file + rename inside `--out-dir` so failed builds or validation errors never corrupt a prior valid archive.

### Bundle Layout (per skill)

```text
<out-dir>/<name>/                  (and <out-dir>/<name>.zip)
├── SKILL.md                       # Copied verbatim from <skills-dir>/<name>/
├── ...                            # All other skill files (e.g., references/, agents/)
└── scripts/
    ├── home-scout.mjs             # Single-file Node-compatible ESM bundle
    ├── homeharvest.py             # Copied from src/providers/homeharvest.py
    └── requirements.txt           # Declares homeharvest Python dependency
```

## Validation Rules

All validation rules below are pure functions in `src/bundler/validation.ts` mirrored by `spec/laws/bundler.bend`.

### Bundle Limits

Production constants use decimal MB ceilings so both MB and MiB limits are always satisfied:
- `MAX_FILE_COUNT = 500`
- `MAX_FILE_BYTES = 25_000_000` (25 MB per uncompressed file)
- `MAX_ZIP_BYTES = 50_000_000` (50 MB per zip archive)

Rules:
- File count must be at least `1` and at most `maxFiles` (`500`). An empty bundle fails.
- Every individual entry's uncompressed byte size must be at most `maxFileBytes` (`25_000_000`). Empty file lists vacuously pass the per-file size check.
- Final zip archive size must be at least `1` and at most `maxZipBytes` (`50_000_000`). Zero-byte archives fail.

Laws: `empty_bundle_rejected`, `file_count_limit_enforced`, `file_count_within_limit_passes`, `oversized_file_rejected`, `file_size_within_limit_passes`, `all_file_sizes_empty_passes`, `all_file_sizes_enforces_head`, `all_file_sizes_enforces_tail`, `empty_zip_rejected`, `zip_size_limit_enforced`, `zip_size_within_limit_passes`

### Manifest Uniqueness and Frontmatter

- A bundle must contain **exactly 1** root manifest file (`SKILL.md`, matched case-insensitively at archive root). Zero manifests or two or more case-colliding manifests (e.g., `SKILL.md` and `skill.md`) fail.
- The root manifest's YAML frontmatter must contain both a non-empty `name` (lowercase alphanumeric with single hyphens, max 64 chars) and a non-empty `description` (max 1024 chars).

Laws: `missing_manifest_rejected`, `duplicate_manifest_rejected`, `missing_manifest_name_rejected`, `missing_manifest_description_rejected`, `valid_manifest_passes`

### Path Safety

Every entry path in the bundle must be safe and unique after normalization:
- No absolute paths (no leading `/` or drive prefix).
- No parent-directory traversal (`..` segment).
- No hidden dot-segments (segments starting with `.`, such as `.DS_Store` or `.git`).
- No duplicate normalized paths across all source and injected entries.

Laws: `absolute_path_rejected`, `traversal_path_rejected`, `hidden_path_rejected`, `duplicate_path_rejected`, `clean_paths_pass`

### Required Skill Assets

Every packaged skill bundle must include all three runtime script assets:
- `scripts/home-scout.mjs`
- `scripts/homeharvest.py`
- `scripts/requirements.txt`

The check passes if and only if all three are present.

Laws: `required_assets_iff_all_present`

### Aggregate Bundle Validity

A skill bundle is valid if and only if **all six** checks pass simultaneously:
1. `passesFileCount`
2. `allFileSizesWithin`
3. `passesZipSize`
4. `passesManifest`
5. `passesPathSafety`
6. `hasRequiredAssets`

Laws: `valid_bundle_iff_all_pass`

## Data Flow

1. Parse CLI options (`--skills-dir`, `--skill`, `--out-dir`, `--validate-only`, `--json`).
2. Verify required source files exist (`src/bundle-entry.ts`, `src/providers/homeharvest.py`, and `--skills-dir`).
3. Discover matching skill directories containing a root `SKILL.md` (case-insensitive); if `--skill <name>` is given, restrict to that directory.
4. Build `scripts/home-scout.mjs` once in memory with `Bun.build({ entrypoints: ["src/bundle-entry.ts"], target: "node", format: "esm" })`.
5. For each skill:
   a. Collect all source files recursively and normalize paths.
   b. Append injected entries (`scripts/home-scout.mjs`, `scripts/homeharvest.py`, `scripts/requirements.txt`) without overwriting collisions.
   c. Run pre-zip validation checks (file count, per-file size, manifest uniqueness/frontmatter, path safety, required assets).
   d. Build the deterministic `.zip` buffer in memory using `node:zlib`.
   e. Validate final zip byte size (`1 <= zipBytes <= 50_000_000`).
   f. Collect all violations; if any check fails, record `BUNDLE_INVALID` for that skill and leave any existing valid output untouched.
6. If `--validate-only` is false and all targeted skills pass:
   a. Replace `<out-dir>/<name>/` cleanly with the staged files (preserving `0755` on `scripts/*`).
   b. Write `<out-dir>/<name>.zip` atomically via temp file + rename.
7. Emit a concise human summary (or structured JSON with `--json`).

## Error Handling

- **`NO_SKILLS_FOUND` (exit `1`):** `--skills-dir` contains no matching skill directory (or the `--skill <name>` filter matched nothing).
- **`MISSING_SOURCE` (exit `1`):** Required source file (`src/bundle-entry.ts`, `src/providers/homeharvest.py`, or `--skills-dir`) does not exist.
- **`BUILD_FAILED` (exit `1`):** `Bun.build` failed; prints bundler diagnostics.
- **`BUNDLE_INVALID` (exit `2`):** One or more validation rules failed; lists every violation with skill name, rule code, and offending path/value, and leaves any previous valid `<out-dir>/<name>.zip` untouched.

## Testing & Verification

1. **Bend proof gate:** `bend spec/PROOF.bend` and `bend spec/PROOF.bend --verdict` must both print `ALL PROOFS CHECK`.
2. **Differential property tests (`tests/bundler.prop.test.ts`):** Build the compiled Bend harness for `spec/laws/bundler.bend` and use `fast-check` to assert `src/bundler/validation.ts` matches `spec/laws/bundler.bend` across generated inputs for every validation function.
3. **Unit & ZIP tests (`tests/bundler.test.ts`):** Use fixture skills under `tests/fixtures/skills/` to test frontmatter parsing, path normalization, duplicate injected-path rejection, all error codes (`NO_SKILLS_FOUND`, `MISSING_SOURCE`, `BUILD_FAILED`, `BUNDLE_INVALID`), deterministic byte-for-byte zip reproducibility, and archive roundtrip unpacking.
4. **Node.js runtime check:** Execute `node <out-dir>/<name>/scripts/home-scout.mjs --help` and verify no Bun-only APIs (`Bun.spawn`, `import.meta.main`) remain or throw under Node.js, including mocked-provider `scout`/`inspect` execution via `HOME_SCOUT_PYTHON`.

## Laws

The pure validation rules above are modeled in [spec/laws/bundler.bend](../../../spec/laws/bundler.bend), stated in [spec/LAWS.bend](../../../spec/LAWS.bend), and proved in [spec/PROOF.bend](../../../spec/PROOF.bend). The existing approved CLI scouting laws in [spec/LAWS.bend](../../../spec/LAWS.bend) and [spec/PROOF.bend](../../../spec/PROOF.bend) remain unchanged.

The following existential witness laws confirm that every premised law's precondition is reachable with realistic non-empty inputs:
- `some_file_count_passes` (witness: `5n` files under limit `500n`)
- `some_nonempty_file_sizes_pass` (witness: `[12n, 34n, 56n]` under limit `100n`)
- `some_zip_size_passes` (witness: `42n` bytes under limit `200n`)

There are no behavioral (multi-actor, concurrency, or crash-recovery) rules in this design, as the bundler is a single-user, single-invocation local build command; therefore no FizzBee `.fizz` spec is needed.
