# ChatGPT Skill Bundler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local TypeScript bundler (`src/bundler/`) that packages Agent Skills under `skills/` together with a Node.js-compatible single-file `home-scout` build (`scripts/home-scout.mjs`), `scripts/homeharvest.py`, and `scripts/requirements.txt` into validated unpacked directories (`dist/skills/<name>/`) and deterministic `.zip` archives (`dist/skills/<name>.zip`).

**Architecture:** Fix two Node.js compatibility gaps in `home-scout` (`node:child_process` `spawn` + `fileURLToPath` in `src/providers/homeharvest.ts` and a thin `src/bundle-entry.ts` entrypoint), add a pure validation layer (`src/bundler/validation.ts`) verified differentially against a compiled Bend harness (`spec/laws/bundler-harness.bend` -> `dist/bundler-model.mjs`), implement a pure-TS deterministic ZIP writer (`src/bundler/zip.ts`) using `node:zlib`, and wire multi-skill discovery/staging/atomic writes behind a Commander.js CLI (`src/bundler/build.ts`, `src/bundler/cli.ts`).

**Tech Stack:** Bun (runtime, `Bun.build`, `bun test`), TypeScript (strict), `commander`, `fast-check` (dev), `node:child_process`, `node:zlib`, Node.js (runtime smoke verification), Python 3 `zipfile` (archive roundtrip verification), Bend `2.0.40`.

## Global Constraints

- Do **not** modify `skills/` (`skills/home-scout-cli/`, `skills/scouting-homes/` are authored and owned on `main`).
- Do **not** modify `spec/LAWS.bend`, `spec/PROOF.bend`, or `spec/laws/bundler.bend` (approved laws; `spec/LAWS.bend` is locked).
- Production OpenAI Agent Skills limits (decimal MB ceilings): `MAX_FILE_COUNT = 500`, `MAX_FILE_BYTES = 25_000_000`, `MAX_ZIP_BYTES = 50_000_000`.
- Required injected runtime assets in every skill bundle: `scripts/home-scout.mjs`, `scripts/homeharvest.py`, `scripts/requirements.txt` (`homeharvest\n`). Never silently overwrite colliding source files.
- Manifest rules: exactly 1 root `SKILL.md` (case-insensitive); YAML frontmatter requires `name` matching `/^[a-z0-9]+(-[a-z0-9]+)*$/` (length 1–64) and non-empty `description` (length 1–1024).
- Path safety: normalized `/` separators, stripped leading `./`, no absolute paths or drive prefixes, no `..` traversal segment, no hidden dot-segments (`.` prefix), no duplicate normalized paths.
- Deterministic ZIP: sorted lexicographically by normalized UTF-8 path, fixed DOS timestamp `1980-01-01 00:00:00` (time `0x0000`, date `0x0021`), DEFLATE, CRC-32, UTF-8 flag bit `0x0800`, Unix mode `0o100755` for `scripts/*` and `0o100644` elsewhere, atomic temp-file write + rename.
- Exit codes: `NO_SKILLS_FOUND`, `MISSING_SOURCE`, `BUILD_FAILED` exit `1`; `BUNDLE_INVALID`, `INVALID_ARGS` exit `2`. Failed validation leaves any previous valid `.zip` untouched.
- Zero new runtime npm dependencies.
- Bundled `scripts/home-scout.mjs` must run cleanly under Node.js (no `Bun.spawn`, no reliance on `import.meta.main`).

---

### Task 1: Node.js Compatibility for `home-scout`

**Files:**
- Modify: `src/providers/homeharvest.ts`
- Create: `src/bundle-entry.ts`
- Create: `tests/node-compat.test.ts`

**Interfaces:**
- Consumes: `createProgram()` from `src/cli.ts`, `HelperResult` from `src/providers/homeharvest.ts`.
- Produces: Node.js- and Bun-compatible `defaultRunHelper` in `src/providers/homeharvest.ts`; executable ESM bundle entrypoint `src/bundle-entry.ts` that compiles cleanly with `Bun.build({ entrypoints: ["src/bundle-entry.ts"], target: "node", format: "esm" })`.

- [ ] **Step 1: Write the failing Node.js compatibility test (`tests/node-compat.test.ts`)**

```ts
import { afterEach, describe, expect, it } from "bun:test";
import { chmodSync, copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("Node.js bundle compatibility", () => {
  it("runs compiled home-scout.mjs under node for --help, scout, and inspect", async () => {
    const dir = mkdtempSync(join(tmpdir(), "home-scout-node-compat-"));
    tempDirs.push(dir);

    const buildResult = await Bun.build({
      entrypoints: [resolve("src/bundle-entry.ts")],
      target: "node",
      format: "esm",
      outdir: dir,
      naming: "home-scout.mjs",
    });
    expect(buildResult.success).toBe(true);

    copyFileSync(resolve("src/providers/homeharvest.py"), join(dir, "homeharvest.py"));

    const fakePythonPath = join(dir, "fake-python.sh");
    writeFileSync(
      fakePythonPath,
      `#!/usr/bin/env bash
set -euo pipefail
cat <<'EOF'
{"records":[{"property_id":"1","property_url":"https://example.com/1","formatted_address":"100 Main St, Austin, TX 78701","status":"for_sale","list_price":500000,"estimated_value":495000,"sqft":2000,"beds":3,"full_baths":2,"half_baths":1,"year_built":2010,"lot_sqft":6000,"latitude":30.2672,"longitude":-97.7431,"text":"Pool in backyard","tags":["pool"],"neighborhoods":"Downtown","county":"Travis","zip_code":"78701"}]}
EOF
`,
      "utf8"
    );
    chmodSync(fakePythonPath, 0o755);

    const bundlePath = join(dir, "home-scout.mjs");
    const env = { ...process.env, HOME_SCOUT_PYTHON: fakePythonPath };

    const helpProc = Bun.spawn(["node", bundlePath, "--help"], { stdout: "pipe", stderr: "pipe", env });
    const [helpOut, helpErr, helpCode] = await Promise.all([
      new Response(helpProc.stdout).text(),
      new Response(helpProc.stderr).text(),
      helpProc.exited,
    ]);
    expect(helpCode).toBe(0);
    expect(helpErr).toBe("");
    expect(helpOut).toContain("scout");
    expect(helpOut).toContain("inspect");

    const scoutProc = Bun.spawn(
      ["node", bundlePath, "scout", "--location", "Austin, TX", "--json"],
      { stdout: "pipe", stderr: "pipe", env }
    );
    const [scoutOut, scoutErr, scoutCode] = await Promise.all([
      new Response(scoutProc.stdout).text(),
      new Response(scoutProc.stderr).text(),
      scoutProc.exited,
    ]);
    expect(scoutCode).toBe(0);
    expect(scoutErr).toBe("");
    const scoutJson = JSON.parse(scoutOut) as { count: number; homes: Array<{ id: string }> };
    expect(scoutJson.count).toBe(1);
    expect(scoutJson.homes[0]?.id).toBe("homeharvest:1");

    const inspectProc = Bun.spawn(
      ["node", bundlePath, "inspect", "homeharvest:1", "--json"],
      { stdout: "pipe", stderr: "pipe", env }
    );
    const [inspectOut, inspectErr, inspectCode] = await Promise.all([
      new Response(inspectProc.stdout).text(),
      new Response(inspectProc.stderr).text(),
      inspectProc.exited,
    ]);
    expect(inspectCode).toBe(0);
    expect(inspectErr).toBe("");
    const inspectJson = JSON.parse(inspectOut) as {
      id: string;
      features: { hasPool: boolean | null };
    };
    expect(inspectJson.id).toBe("homeharvest:1");
    expect(inspectJson.features.hasPool).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/node-compat.test.ts`
Expected: FAIL because `src/bundle-entry.ts` does not exist (and `homeharvest.ts` uses `Bun.spawn`).

- [ ] **Step 3: Implement Node.js compatibility in `src/providers/homeharvest.ts` and create `src/bundle-entry.ts`**

Update the top import and `defaultRunHelper` in `src/providers/homeharvest.ts`:

```ts
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
```

Replace `defaultRunHelper` with:

```ts
async function defaultRunHelper(args: string[]): Promise<HelperResult> {
  const scriptPath = fileURLToPath(new URL("./homeharvest.py", import.meta.url));
  const venvPython = fileURLToPath(new URL("../../.venv/bin/python3", import.meta.url));
  const pythonBin =
    process.env.HOME_SCOUT_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");

  return new Promise<HelperResult>((resolve, reject) => {
    const proc = spawn(pythonBin, [scriptPath, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    proc.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    proc.on("error", (err) => reject(err));
    proc.on("close", (code) => {
      resolve({
        exitCode: code ?? 1,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
  });
}
```

Create `src/bundle-entry.ts`:

```ts
import { createProgram } from "./cli";

await createProgram().parseAsync(process.argv);
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun test tests/providers.test.ts tests/cli.test.ts tests/node-compat.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/providers/homeharvest.ts src/bundle-entry.ts tests/node-compat.test.ts
git commit -m "feat(cli): support Node.js runtime in home-scout bundle entry"
```

---

### Task 2: Bundler Bend Harness & Pure Validation Domain

**Files:**
- Create: `spec/laws/bundler-harness.bend`
- Modify: `mise.toml` (`[tasks.build-model]`)
- Create: `src/bundler/types.ts`
- Create: `src/bundler/validation.ts`
- Create: `tests/bundler-model.d.ts`
- Create: `tests/bundler.prop.test.ts`
- Create: `tests/bundler.validation.test.ts`

**Interfaces:**
- Consumes: `spec/laws/bundler.bend` (pure Bend model functions).
- Produces:
  - Compiled Bend harness `dist/bundler-model.mjs`
  - From `src/bundler/types.ts`:
    - `MAX_FILE_COUNT = 500`, `MAX_FILE_BYTES = 25_000_000`, `MAX_ZIP_BYTES = 50_000_000`
    - `REQUIRED_SCRIPT_ASSETS = ["scripts/home-scout.mjs", "scripts/homeharvest.py", "scripts/requirements.txt"] as const`
    - `BundlerErrorCode`, `BundlerError`, `BundleLimits`, `DEFAULT_BUNDLE_LIMITS`, `BundleEntry`, `ManifestFrontmatter`, `BundleViolationCode`, `BundleViolation`, `BundleValidationResult`
  - From `src/bundler/validation.ts`:
    - `normalizeArchivePath(rawPath: string): string`
    - `parseFrontmatter(markdown: string): ManifestFrontmatter`
    - `passesFileCount(count: number, maxFiles: number): boolean`
    - `fileSizeWithin(size: number, maxBytes: number): boolean`
    - `allFileSizesWithin(sizes: readonly number[], maxBytes: number): boolean`
    - `passesZipSize(zipBytes: number, maxZipBytes: number): boolean`
    - `passesManifest(manifestCount: number, hasName: boolean, hasDescription: boolean): boolean`
    - `passesPathSafety(hasAbs: boolean, hasTraversal: boolean, hasHidden: boolean, hasDuplicate: boolean): boolean`
    - `hasRequiredAssets(hasCli: boolean, hasHelper: boolean, hasRequirements: boolean): boolean`
    - `isValidBundle(input: ValidBundleInput): boolean`
    - `analyzeEntryPaths(rawPaths: readonly string[]): PathAnalysis`
    - `countRootManifests(normalizedPaths: readonly string[]): number`
    - `validateBundleEntries(entries: readonly BundleEntry[], limits?: BundleLimits): BundleValidationResult`
    - `validateBundle(entries: readonly BundleEntry[], zipBytes: number, limits?: BundleLimits): BundleValidationResult`

- [ ] **Step 1: Create `spec/laws/bundler-harness.bend` and update `mise.toml`**

Create `spec/laws/bundler-harness.bend`:

```bend
import Base
import ./bundler.bend as B

def passes_file_count(count: Nat, max_files: Nat) -> Bool:
  B.passes_file_count(count, max_files)

def file_size_within(size: Nat, max_bytes: Nat) -> Bool:
  B.file_size_within(size, max_bytes)

def all_file_sizes_within(sizes: List<&2, Nat>, +max_bytes: Nat) -> Bool:
  B.all_file_sizes_within(sizes, max_bytes)

def passes_zip_size(zip_bytes: Nat, max_zip_bytes: Nat) -> Bool:
  B.passes_zip_size(zip_bytes, max_zip_bytes)

def passes_manifest(manifest_count: Nat, has_name: Bool, has_description: Bool) -> Bool:
  B.passes_manifest(manifest_count, has_name, has_description)

def passes_path_safety(has_abs: Bool, has_traversal: Bool, has_hidden: Bool, has_duplicate: Bool) -> Bool:
  B.passes_path_safety(has_abs, has_traversal, has_hidden, has_duplicate)

def has_required_assets(has_cli: Bool, has_helper: Bool, has_requirements: Bool) -> Bool:
  B.has_required_assets(has_cli, has_helper, has_requirements)

def is_valid_bundle(
  file_count: Nat,
  max_files: Nat,
  file_sizes: List<&2, Nat>,
  +max_file_bytes: Nat,
  zip_bytes: Nat,
  max_zip_bytes: Nat,
  manifest_count: Nat,
  has_name: Bool,
  has_description: Bool,
  has_abs: Bool,
  has_traversal: Bool,
  has_hidden: Bool,
  has_duplicate: Bool,
  has_cli: Bool,
  has_helper: Bool,
  has_requirements: Bool
) -> Bool:
  B.is_valid_bundle(
    file_count,
    max_files,
    file_sizes,
    max_file_bytes,
    zip_bytes,
    max_zip_bytes,
    manifest_count,
    has_name,
    has_description,
    has_abs,
    has_traversal,
    has_hidden,
    has_duplicate,
    has_cli,
    has_helper,
    has_requirements
  )

def main() -> IO(Unit):
  do IO<Unit>:
    _ : List<&1, String> <- IO.args
    IO.print("bundler-model")
```

Update `[tasks.build-model]` in `mise.toml`:

```toml
[tasks.build-model]
dir = "{{cwd}}"
run = "mkdir -p dist && (cd spec && bend laws/harness.bend -o ../dist/scouting-model.mjs && bend laws/bundler-harness.bend -o ../dist/bundler-model.mjs)"
sources = ["spec/laws/*.bend"]
outputs = ["dist/scouting-model.mjs", "dist/bundler-model.mjs"]
```

- [ ] **Step 2: Build the compiled Bend harness**

Run: `mkdir -p dist && (cd spec && bend laws/bundler-harness.bend -o ../dist/bundler-model.mjs)`
Expected: `dist/bundler-model.mjs` created with exit `0`.

- [ ] **Step 3: Create `tests/bundler-model.d.ts`, `tests/bundler.prop.test.ts`, and `tests/bundler.validation.test.ts` (failing tests)**

Create `tests/bundler-model.d.ts`:

```ts
declare module "*/dist/bundler-model.mjs" {
  const model: {
    passes_file_count(count: number, maxFiles: number): boolean;
    file_size_within(size: number, maxBytes: number): boolean;
    all_file_sizes_within(sizes: unknown, maxBytes: number): boolean;
    passes_zip_size(zipBytes: number, maxZipBytes: number): boolean;
    passes_manifest(
      manifestCount: number,
      hasName: boolean,
      hasDescription: boolean
    ): boolean;
    passes_path_safety(
      hasAbs: boolean,
      hasTraversal: boolean,
      hasHidden: boolean,
      hasDuplicate: boolean
    ): boolean;
    has_required_assets(
      hasCli: boolean,
      hasHelper: boolean,
      hasRequirements: boolean
    ): boolean;
    is_valid_bundle(
      fileCount: number,
      maxFiles: number,
      fileSizes: unknown,
      maxFileBytes: number,
      zipBytes: number,
      maxZipBytes: number,
      manifestCount: number,
      hasName: boolean,
      hasDescription: boolean,
      hasAbs: boolean,
      hasTraversal: boolean,
      hasHidden: boolean,
      hasDuplicate: boolean,
      hasCli: boolean,
      hasHelper: boolean,
      hasRequirements: boolean
    ): boolean;
  };
  export default model;
}
```

Create `tests/bundler.prop.test.ts`:

```ts
/// <reference path="./bundler-model.d.ts" />
import { describe, expect, it } from "bun:test";
import fc from "fast-check";
import {
  allFileSizesWithin,
  fileSizeWithin,
  hasRequiredAssets,
  isValidBundle,
  passesFileCount,
  passesManifest,
  passesPathSafety,
  passesZipSize,
} from "../src/bundler/validation";
import model from "../dist/bundler-model.mjs";

function toBendList(xs: number[]): unknown {
  let acc: unknown = { $: "Nil" };
  for (let i = xs.length - 1; i >= 0; i--) {
    acc = { $: "Con", head: xs[i], tail: acc };
  }
  return acc;
}

describe("differential property tests vs compiled bundler Bend model", () => {
  it("passesFileCount matches Bend passes_file_count", () => {
    fc.assert(
      fc.property(fc.nat({ max: 100 }), fc.nat({ max: 100 }), (count, maxFiles) => {
        expect(passesFileCount(count, maxFiles)).toBe(
          Boolean(model.passes_file_count(count, maxFiles))
        );
      })
    );
  });

  it("fileSizeWithin matches Bend file_size_within", () => {
    fc.assert(
      fc.property(fc.nat({ max: 100 }), fc.nat({ max: 100 }), (size, maxBytes) => {
        expect(fileSizeWithin(size, maxBytes)).toBe(
          Boolean(model.file_size_within(size, maxBytes))
        );
      })
    );
  });

  it("allFileSizesWithin matches Bend all_file_sizes_within", () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat({ max: 50 }), { maxLength: 15 }),
        fc.nat({ max: 50 }),
        (sizes, maxBytes) => {
          expect(allFileSizesWithin(sizes, maxBytes)).toBe(
            Boolean(model.all_file_sizes_within(toBendList(sizes), maxBytes))
          );
        }
      )
    );
  });

  it("passesZipSize matches Bend passes_zip_size", () => {
    fc.assert(
      fc.property(fc.nat({ max: 100 }), fc.nat({ max: 100 }), (zipBytes, maxZip) => {
        expect(passesZipSize(zipBytes, maxZip)).toBe(
          Boolean(model.passes_zip_size(zipBytes, maxZip))
        );
      })
    );
  });

  it("passesManifest matches Bend passes_manifest", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 5 }),
        fc.boolean(),
        fc.boolean(),
        (count, hasName, hasDesc) => {
          expect(passesManifest(count, hasName, hasDesc)).toBe(
            Boolean(model.passes_manifest(count, hasName, hasDesc))
          );
        }
      )
    );
  });

  it("passesPathSafety matches Bend passes_path_safety", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (hasAbs, hasTraversal, hasHidden, hasDuplicate) => {
          expect(passesPathSafety(hasAbs, hasTraversal, hasHidden, hasDuplicate)).toBe(
            Boolean(
              model.passes_path_safety(hasAbs, hasTraversal, hasHidden, hasDuplicate)
            )
          );
        }
      )
    );
  });

  it("hasRequiredAssets matches Bend has_required_assets", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (hasCli, hasHelper, hasRequirements) => {
          expect(hasRequiredAssets(hasCli, hasHelper, hasRequirements)).toBe(
            Boolean(model.has_required_assets(hasCli, hasHelper, hasRequirements))
          );
        }
      )
    );
  });

  it("isValidBundle matches Bend is_valid_bundle", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 20 }),
        fc.nat({ max: 20 }),
        fc.array(fc.nat({ max: 20 }), { maxLength: 8 }),
        fc.nat({ max: 20 }),
        fc.nat({ max: 20 }),
        fc.nat({ max: 20 }),
        fc.nat({ max: 3 }),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (
          fileCount,
          maxFiles,
          fileSizes,
          maxFileBytes,
          zipBytes,
          maxZipBytes,
          manifestCount,
          hasName,
          hasDescription,
          hasAbs,
          hasTraversal,
          hasHidden,
          hasDuplicate,
          hasCli,
          hasHelper,
          hasRequirements
        ) => {
          const tsVal = isValidBundle({
            fileCount,
            maxFiles,
            fileSizes,
            maxFileBytes,
            zipBytes,
            maxZipBytes,
            manifestCount,
            hasName,
            hasDescription,
            hasAbs,
            hasTraversal,
            hasHidden,
            hasDuplicate,
            hasCli,
            hasHelper,
            hasRequirements,
          });
          const bendVal = Boolean(
            model.is_valid_bundle(
              fileCount,
              maxFiles,
              toBendList(fileSizes),
              maxFileBytes,
              zipBytes,
              maxZipBytes,
              manifestCount,
              hasName,
              hasDescription,
              hasAbs,
              hasTraversal,
              hasHidden,
              hasDuplicate,
              hasCli,
              hasHelper,
              hasRequirements
            )
          );
          expect(tsVal).toBe(bendVal);
        }
      )
    );
  });
});
```

Create `tests/bundler.validation.test.ts`:

```ts
import { describe, expect, it } from "bun:test";
import {
  DEFAULT_BUNDLE_LIMITS,
  MAX_FILE_BYTES,
  MAX_FILE_COUNT,
  MAX_ZIP_BYTES,
  type BundleEntry,
} from "../src/bundler/types";
import {
  normalizeArchivePath,
  parseFrontmatter,
  validateBundle,
} from "../src/bundler/validation";

const enc = new TextEncoder();

function validEntries(overrides?: Partial<Record<string, string>>): BundleEntry[] {
  const base: Record<string, string> = {
    "SKILL.md": "---\nname: home-scout-cli\ndescription: Use when scouting US homes.\n---\n# Body\n",
    "scripts/home-scout.mjs": "export {};\n",
    "scripts/homeharvest.py": "print('ok')\n",
    "scripts/requirements.txt": "homeharvest\n",
    ...overrides,
  };
  return Object.entries(base).map(([path, content]) => ({
    path,
    data: enc.encode(content ?? ""),
  }));
}

describe("bundle limits constants", () => {
  it("uses decimal OpenAI Agent Skills ceilings", () => {
    expect(MAX_FILE_COUNT).toBe(500);
    expect(MAX_FILE_BYTES).toBe(25_000_000);
    expect(MAX_ZIP_BYTES).toBe(50_000_000);
    expect(DEFAULT_BUNDLE_LIMITS).toEqual({
      maxFiles: 500,
      maxFileBytes: 25_000_000,
      maxZipBytes: 50_000_000,
    });
  });
});

describe("normalizeArchivePath", () => {
  it("converts backslashes and strips leading ./", () => {
    expect(normalizeArchivePath("./scripts\\home-scout.mjs")).toBe("scripts/home-scout.mjs");
    expect(normalizeArchivePath("references/output-schemas.md")).toBe("references/output-schemas.md");
  });
});

describe("parseFrontmatter", () => {
  it("accepts valid lowercase hyphenated name and description", () => {
    const fm = parseFrontmatter(
      "---\nname: home-scout-cli\ndescription: Use when invoking home-scout.\n---\n# Title"
    );
    expect(fm.valid).toBe(true);
    expect(fm.hasValidName).toBe(true);
    expect(fm.hasValidDescription).toBe(true);
    expect(fm.name).toBe("home-scout-cli");
    expect(fm.description).toBe("Use when invoking home-scout.");
  });

  it("rejects uppercase/underscore names, >64 char names, and missing/oversized descriptions", () => {
    expect(parseFrontmatter("---\nname: Home_Scout\ndescription: ok\n---").hasValidName).toBe(false);
    expect(parseFrontmatter(`---\nname: ${"a".repeat(65)}\ndescription: ok\n---`).hasValidName).toBe(false);
    expect(parseFrontmatter("---\nname: valid-name\n---").hasValidDescription).toBe(false);
    expect(parseFrontmatter(`---\nname: valid-name\ndescription: ${"x".repeat(1025)}\n---`).hasValidDescription).toBe(false);
    expect(parseFrontmatter("# No frontmatter").valid).toBe(false);
  });
});

describe("validateBundle", () => {
  it("accepts a clean bundle with all required assets", () => {
    const res = validateBundle(validEntries(), 512);
    expect(res.valid).toBe(true);
    expect(res.violations).toEqual([]);
  });

  it("rejects case-colliding root manifests SKILL.md and skill.md", () => {
    const entries = validEntries({
      "skill.md": "---\nname: home-scout-cli\ndescription: Duplicate.\n---\n",
    });
    const res = validateBundle(entries, 512);
    expect(res.valid).toBe(false);
    expect(res.violations.some((v) => v.code === "MANIFEST_COUNT")).toBe(true);
  });

  it("rejects absolute, traversal, hidden, and duplicate paths", () => {
    const entries = validEntries({
      "/etc/passwd": "nope",
      "../escape.txt": "nope",
      ".DS_Store": "nope",
      "references/.hidden": "nope",
    });
    entries.push({ path: "scripts/home-scout.mjs", data: enc.encode("dup") });
    const res = validateBundle(entries, 512);
    expect(res.valid).toBe(false);
    const codes = new Set(res.violations.map((v) => v.code));
    expect(codes.has("ABSOLUTE_PATH")).toBe(true);
    expect(codes.has("TRAVERSAL_PATH")).toBe(true);
    expect(codes.has("HIDDEN_PATH")).toBe(true);
    expect(codes.has("DUPLICATE_PATH")).toBe(true);
  });

  it("rejects missing required assets, empty zip, and limit overflows", () => {
    const missing = validEntries().filter((e) => e.path !== "scripts/requirements.txt");
    expect(validateBundle(missing, 100).violations.some((v) => v.code === "MISSING_ASSET")).toBe(true);
    expect(validateBundle(validEntries(), 0).violations.some((v) => v.code === "ZIP_SIZE")).toBe(true);
    expect(
      validateBundle(validEntries(), 100, { maxFiles: 2, maxFileBytes: 5, maxZipBytes: 50 }).valid
    ).toBe(false);
  });
});
```

- [ ] **Step 4: Run tests to verify they fail**

Run: `bun test tests/bundler.validation.test.ts tests/bundler.prop.test.ts`
Expected: FAIL because `src/bundler/types.ts` and `src/bundler/validation.ts` do not exist yet.

- [ ] **Step 5: Implement `src/bundler/types.ts` and `src/bundler/validation.ts`**

Create `src/bundler/types.ts`:

```ts
export const MAX_FILE_COUNT = 500;
export const MAX_FILE_BYTES = 25_000_000;
export const MAX_ZIP_BYTES = 50_000_000;

export const REQUIRED_SCRIPT_ASSETS = [
  "scripts/home-scout.mjs",
  "scripts/homeharvest.py",
  "scripts/requirements.txt",
] as const;

export interface BundleLimits {
  maxFiles: number;
  maxFileBytes: number;
  maxZipBytes: number;
}

export const DEFAULT_BUNDLE_LIMITS: BundleLimits = {
  maxFiles: MAX_FILE_COUNT,
  maxFileBytes: MAX_FILE_BYTES,
  maxZipBytes: MAX_ZIP_BYTES,
};

export interface BundleEntry {
  path: string;
  data: Uint8Array;
}

export interface ManifestFrontmatter {
  name: string | null;
  description: string | null;
  hasValidName: boolean;
  hasValidDescription: boolean;
  valid: boolean;
}

export type BundleViolationCode =
  | "FILE_COUNT"
  | "FILE_SIZE"
  | "ZIP_SIZE"
  | "MANIFEST_COUNT"
  | "MANIFEST_NAME"
  | "MANIFEST_DESCRIPTION"
  | "ABSOLUTE_PATH"
  | "TRAVERSAL_PATH"
  | "HIDDEN_PATH"
  | "DUPLICATE_PATH"
  | "MISSING_ASSET";

export interface BundleViolation {
  code: BundleViolationCode;
  message: string;
  path?: string;
}

export interface BundleValidationResult {
  valid: boolean;
  violations: BundleViolation[];
  manifest: ManifestFrontmatter | null;
}

export type BundlerErrorCode =
  | "INVALID_ARGS"
  | "NO_SKILLS_FOUND"
  | "MISSING_SOURCE"
  | "BUILD_FAILED"
  | "BUNDLE_INVALID";

export class BundlerError extends Error {
  readonly code: BundlerErrorCode;
  readonly exitCode: number;
  readonly violations?: BundleViolation[];

  constructor(
    code: BundlerErrorCode,
    message: string,
    exitCode = 1,
    violations?: BundleViolation[]
  ) {
    super(message);
    this.name = "BundlerError";
    this.code = code;
    this.exitCode = exitCode;
    this.violations = violations;
  }
}
```

Create `src/bundler/validation.ts`:

```ts
import {
  DEFAULT_BUNDLE_LIMITS,
  type BundleEntry,
  type BundleLimits,
  type BundleValidationResult,
  type BundleViolation,
  type ManifestFrontmatter,
} from "./types";

const SKILL_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DRIVE_PREFIX_RE = /^[A-Za-z]:/;

export interface ValidBundleInput {
  fileCount: number;
  maxFiles: number;
  fileSizes: readonly number[];
  maxFileBytes: number;
  zipBytes: number;
  maxZipBytes: number;
  manifestCount: number;
  hasName: boolean;
  hasDescription: boolean;
  hasAbs: boolean;
  hasTraversal: boolean;
  hasHidden: boolean;
  hasDuplicate: boolean;
  hasCli: boolean;
  hasHelper: boolean;
  hasRequirements: boolean;
}

export interface PathAnalysis {
  normalizedPaths: string[];
  hasAbs: boolean;
  hasTraversal: boolean;
  hasHidden: boolean;
  hasDuplicate: boolean;
  absPaths: string[];
  traversalPaths: string[];
  hiddenPaths: string[];
  duplicatePaths: string[];
}

export function normalizeArchivePath(rawPath: string): string {
  let normalized = rawPath.replace(/\\/g, "/");
  while (normalized.startsWith("./")) {
    normalized = normalized.slice(2);
  }
  return normalized;
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function parseFrontmatter(markdown: string): ManifestFrontmatter {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") {
    return {
      name: null,
      description: null,
      hasValidName: false,
      hasValidDescription: false,
      valid: false,
    };
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === "---") {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) {
    return {
      name: null,
      description: null,
      hasValidName: false,
      hasValidDescription: false,
      valid: false,
    };
  }

  let name: string | null = null;
  let description: string | null = null;
  for (let i = 1; i < endIndex; i++) {
    const line = lines[i] ?? "";
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = unquoteYamlScalar(match[2] ?? "");
    if (key === "name") {
      name = value.length > 0 ? value : null;
    } else if (key === "description") {
      description = value.length > 0 ? value : null;
    }
  }

  const hasValidName =
    name !== null && name.length >= 1 && name.length <= 64 && SKILL_NAME_RE.test(name);
  const hasValidDescription =
    description !== null && description.length >= 1 && description.length <= 1024;

  return {
    name,
    description,
    hasValidName,
    hasValidDescription,
    valid: hasValidName && hasValidDescription,
  };
}

export function passesFileCount(count: number, maxFiles: number): boolean {
  if (count <= 0) return false;
  return count <= maxFiles;
}

export function fileSizeWithin(size: number, maxBytes: number): boolean {
  return size <= maxBytes;
}

export function allFileSizesWithin(sizes: readonly number[], maxBytes: number): boolean {
  for (const size of sizes) {
    if (!fileSizeWithin(size, maxBytes)) return false;
  }
  return true;
}

export function passesZipSize(zipBytes: number, maxZipBytes: number): boolean {
  if (zipBytes <= 0) return false;
  return zipBytes <= maxZipBytes;
}

export function passesManifest(
  manifestCount: number,
  hasName: boolean,
  hasDescription: boolean
): boolean {
  if (manifestCount !== 1) return false;
  return hasName && hasDescription;
}

export function passesPathSafety(
  hasAbs: boolean,
  hasTraversal: boolean,
  hasHidden: boolean,
  hasDuplicate: boolean
): boolean {
  return !hasAbs && !hasTraversal && !hasHidden && !hasDuplicate;
}

export function hasRequiredAssets(
  hasCli: boolean,
  hasHelper: boolean,
  hasRequirements: boolean
): boolean {
  return hasCli && hasHelper && hasRequirements;
}

export function isValidBundle(input: ValidBundleInput): boolean {
  return (
    passesFileCount(input.fileCount, input.maxFiles) &&
    allFileSizesWithin(input.fileSizes, input.maxFileBytes) &&
    passesZipSize(input.zipBytes, input.maxZipBytes) &&
    passesManifest(input.manifestCount, input.hasName, input.hasDescription) &&
    passesPathSafety(
      input.hasAbs,
      input.hasTraversal,
      input.hasHidden,
      input.hasDuplicate
    ) &&
    hasRequiredAssets(input.hasCli, input.hasHelper, input.hasRequirements)
  );
}

export function analyzeEntryPaths(rawPaths: readonly string[]): PathAnalysis {
  const normalizedPaths: string[] = [];
  const absPaths: string[] = [];
  const traversalPaths: string[] = [];
  const hiddenPaths: string[] = [];
  const duplicatePaths: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawPaths) {
    const p = normalizeArchivePath(raw);
    normalizedPaths.push(p);

    if (p.startsWith("/") || DRIVE_PREFIX_RE.test(p)) {
      absPaths.push(p);
    }

    const segments = p.split("/");
    if (segments.some((seg) => seg === "..")) {
      traversalPaths.push(p);
    }
    if (segments.some((seg) => seg.length > 0 && seg.startsWith("."))) {
      hiddenPaths.push(p);
    }

    if (seen.has(p)) {
      duplicatePaths.push(p);
    } else {
      seen.add(p);
    }
  }

  return {
    normalizedPaths,
    hasAbs: absPaths.length > 0,
    hasTraversal: traversalPaths.length > 0,
    hasHidden: hiddenPaths.length > 0,
    hasDuplicate: duplicatePaths.length > 0,
    absPaths,
    traversalPaths,
    hiddenPaths,
    duplicatePaths,
  };
}

export function countRootManifests(normalizedPaths: readonly string[]): number {
  let count = 0;
  for (const p of normalizedPaths) {
    if (!p.includes("/") && p.toLowerCase() === "skill.md") {
      count += 1;
    }
  }
  return count;
}

function validateEntriesInternal(
  entries: readonly BundleEntry[],
  zipBytes: number | null,
  limits: BundleLimits
): BundleValidationResult {
  const decoder = new TextDecoder();
  const pathAnalysis = analyzeEntryPaths(entries.map((e) => e.path));
  const fileSizes = entries.map((e) => e.data.byteLength);
  const violations: BundleViolation[] = [];

  if (!passesFileCount(entries.length, limits.maxFiles)) {
    violations.push({
      code: "FILE_COUNT",
      message: `Bundle must contain between 1 and ${limits.maxFiles} files (got ${entries.length}).`,
    });
  }

  for (let i = 0; i < entries.length; i++) {
    const size = fileSizes[i]!;
    if (!fileSizeWithin(size, limits.maxFileBytes)) {
      violations.push({
        code: "FILE_SIZE",
        path: pathAnalysis.normalizedPaths[i],
        message: `File "${pathAnalysis.normalizedPaths[i]}" exceeds ${limits.maxFileBytes} bytes (${size} bytes).`,
      });
    }
  }

  if (zipBytes !== null && !passesZipSize(zipBytes, limits.maxZipBytes)) {
    violations.push({
      code: "ZIP_SIZE",
      message: `Zip archive must be between 1 and ${limits.maxZipBytes} bytes (got ${zipBytes} bytes).`,
    });
  }

  const manifestCount = countRootManifests(pathAnalysis.normalizedPaths);
  const manifestIndices: number[] = [];
  for (let i = 0; i < pathAnalysis.normalizedPaths.length; i++) {
    const p = pathAnalysis.normalizedPaths[i]!;
    if (!p.includes("/") && p.toLowerCase() === "skill.md") {
      manifestIndices.push(i);
    }
  }

  let manifest: ManifestFrontmatter | null = null;
  if (manifestCount === 1) {
    const entry = entries[manifestIndices[0]!]!;
    manifest = parseFrontmatter(decoder.decode(entry.data));
    if (!manifest.hasValidName) {
      violations.push({
        code: "MANIFEST_NAME",
        path: pathAnalysis.normalizedPaths[manifestIndices[0]!],
        message: `Invalid or missing frontmatter "name" (must match ^[a-z0-9]+(-[a-z0-9]+)*$, 1-64 chars).`,
      });
    }
    if (!manifest.hasValidDescription) {
      violations.push({
        code: "MANIFEST_DESCRIPTION",
        path: pathAnalysis.normalizedPaths[manifestIndices[0]!],
        message: `Invalid or missing frontmatter "description" (1-1024 non-empty chars).`,
      });
    }
  } else {
    violations.push({
      code: "MANIFEST_COUNT",
      message: `Bundle must contain exactly 1 root SKILL.md (found ${manifestCount}).`,
    });
  }

  for (const p of pathAnalysis.absPaths) {
    violations.push({
      code: "ABSOLUTE_PATH",
      path: p,
      message: `Entry path must be relative: "${p}".`,
    });
  }
  for (const p of pathAnalysis.traversalPaths) {
    violations.push({
      code: "TRAVERSAL_PATH",
      path: p,
      message: `Entry path must not contain ".." traversal: "${p}".`,
    });
  }
  for (const p of pathAnalysis.hiddenPaths) {
    violations.push({
      code: "HIDDEN_PATH",
      path: p,
      message: `Entry path must not contain hidden dot-segments: "${p}".`,
    });
  }
  for (const p of pathAnalysis.duplicatePaths) {
    violations.push({
      code: "DUPLICATE_PATH",
      path: p,
      message: `Duplicate normalized entry path: "${p}".`,
    });
  }

  const pathSet = new Set(pathAnalysis.normalizedPaths);
  const hasCli = pathSet.has("scripts/home-scout.mjs");
  const hasHelper = pathSet.has("scripts/homeharvest.py");
  const hasRequirements = pathSet.has("scripts/requirements.txt");

  if (!hasCli) {
    violations.push({
      code: "MISSING_ASSET",
      path: "scripts/home-scout.mjs",
      message: `Missing required asset "scripts/home-scout.mjs".`,
    });
  }
  if (!hasHelper) {
    violations.push({
      code: "MISSING_ASSET",
      path: "scripts/homeharvest.py",
      message: `Missing required asset "scripts/homeharvest.py".`,
    });
  }
  if (!hasRequirements) {
    violations.push({
      code: "MISSING_ASSET",
      path: "scripts/requirements.txt",
      message: `Missing required asset "scripts/requirements.txt".`,
    });
  }

  const modelValid = isValidBundle({
    fileCount: entries.length,
    maxFiles: limits.maxFiles,
    fileSizes,
    maxFileBytes: limits.maxFileBytes,
    zipBytes: zipBytes ?? 1,
    maxZipBytes: limits.maxZipBytes,
    manifestCount,
    hasName: manifest?.hasValidName ?? false,
    hasDescription: manifest?.hasValidDescription ?? false,
    hasAbs: pathAnalysis.hasAbs,
    hasTraversal: pathAnalysis.hasTraversal,
    hasHidden: pathAnalysis.hasHidden,
    hasDuplicate: pathAnalysis.hasDuplicate,
    hasCli,
    hasHelper,
    hasRequirements,
  });

  return {
    valid: modelValid && violations.length === 0,
    violations,
    manifest,
  };
}

export function validateBundleEntries(
  entries: readonly BundleEntry[],
  limits: BundleLimits = DEFAULT_BUNDLE_LIMITS
): BundleValidationResult {
  return validateEntriesInternal(entries, null, limits);
}

export function validateBundle(
  entries: readonly BundleEntry[],
  zipBytes: number,
  limits: BundleLimits = DEFAULT_BUNDLE_LIMITS
): BundleValidationResult {
  return validateEntriesInternal(entries, zipBytes, limits);
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `bun test tests/bundler.validation.test.ts tests/bundler.prop.test.ts`
Expected: PASS (all unit tests and all 8 `fast-check` differential property tests vs `dist/bundler-model.mjs`).

- [ ] **Step 7: Commit**

```bash
git add spec/laws/bundler-harness.bend mise.toml src/bundler/types.ts src/bundler/validation.ts tests/bundler-model.d.ts tests/bundler.prop.test.ts tests/bundler.validation.test.ts
git commit -m "feat(bundler): add Bend harness and pure validation domain"
```

---

### Task 3: Deterministic Pure-TS ZIP Writer

**Files:**
- Create: `src/bundler/zip.ts`
- Create: `tests/bundler.zip.test.ts`

**Interfaces:**
- Consumes: `BundleEntry` from `src/bundler/types.ts`, `normalizeArchivePath` from `src/bundler/validation.ts`.
- Produces: `crc32(data: Uint8Array): number`, `createDeterministicZip(entries: readonly BundleEntry[]): Uint8Array`.

- [ ] **Step 1: Write the failing ZIP writer test (`tests/bundler.zip.test.ts`)**

```ts
import { describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BundleEntry } from "../src/bundler/types";
import { crc32, createDeterministicZip } from "../src/bundler/zip";

const enc = new TextEncoder();

describe("createDeterministicZip", () => {
  it("computes standard CRC-32 for '123456789'", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
  });

  it("produces byte-identical output regardless of input ordering", () => {
    const a: BundleEntry[] = [
      { path: "scripts/home-scout.mjs", data: enc.encode("console.log('hi');\n") },
      { path: "SKILL.md", data: enc.encode("---\nname: demo\ndescription: Demo.\n---\n") },
      { path: "references/notes.md", data: enc.encode("hello notes\n") },
    ];
    const b: BundleEntry[] = [a[2]!, a[0]!, a[1]!];

    const zip1 = createDeterministicZip(a);
    const zip2 = createDeterministicZip(b);
    expect(Buffer.from(zip1).equals(Buffer.from(zip2))).toBe(true);
  });

  it("passes Python zipfile integrity, timestamp, mode, and order checks", async () => {
    const entries: BundleEntry[] = [
      { path: "scripts/home-scout.mjs", data: enc.encode("export const x = 1;\n") },
      { path: "scripts/homeharvest.py", data: enc.encode("print('ok')\n") },
      { path: "SKILL.md", data: enc.encode("---\nname: demo\ndescription: Demo.\n---\n") },
    ];
    const zipBytes = createDeterministicZip(entries);
    const dir = mkdtempSync(join(tmpdir(), "bundler-zip-test-"));
    try {
      const zipPath = join(dir, "bundle.zip");
      writeFileSync(zipPath, zipBytes);

      const py = `
import json, stat, zipfile
with zipfile.ZipFile(${JSON.stringify(zipPath)}, "r") as zf:
    assert zf.testzip() is None
    infos = zf.infolist()
    out = [
        {
            "name": i.filename,
            "date": list(i.date_time),
            "mode": oct(stat.S_IMODE(i.external_attr >> 16)),
            "text": zf.read(i.filename).decode("utf-8"),
        }
        for i in infos
    ]
    print(json.dumps(out))
`;
      const proc = Bun.spawn(["python3", "-c", py], { stdout: "pipe", stderr: "pipe" });
      const [out, err, code] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      expect(code).toBe(0);
      expect(err).toBe("");
      const parsed = JSON.parse(out) as Array<{
        name: string;
        date: number[];
        mode: string;
        text: string;
      }>;
      expect(parsed.map((p) => p.name)).toEqual([
        "SKILL.md",
        "scripts/home-scout.mjs",
        "scripts/homeharvest.py",
      ]);
      expect(parsed[0]?.mode).toBe("0o644");
      expect(parsed[1]?.mode).toBe("0o755");
      expect(parsed[2]?.mode).toBe("0o755");
      for (const item of parsed) {
        expect(item.date).toEqual([1980, 1, 1, 0, 0, 0]);
      }
      expect(parsed[1]?.text).toBe("export const x = 1;\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun test tests/bundler.zip.test.ts`
Expected: FAIL because `src/bundler/zip.ts` does not exist.

- [ ] **Step 3: Implement `src/bundler/zip.ts`**

```ts
import { deflateRawSync } from "node:zlib";
import type { BundleEntry } from "./types";
import { normalizeArchivePath } from "./validation";

const DOS_TIME_FIXED = 0x0000;
const DOS_DATE_FIXED = 0x0021; // 1980-01-01
const FLAG_UTF8 = 0x0800;
const METHOD_DEFLATE = 8;
const VERSION_NEEDED = 20;
const VERSION_MADE_BY = (3 << 8) | 20; // Unix (3) + ZIP 2.0

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function compareUtf8Lex(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function createDeterministicZip(entries: readonly BundleEntry[]): Uint8Array {
  const sorted = entries
    .map((e) => ({ path: normalizeArchivePath(e.path), data: e.data }))
    .sort((a, b) => compareUtf8Lex(a.path, b.path));

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of sorted) {
    const nameBytes = Buffer.from(entry.path, "utf8");
    const raw = Buffer.from(entry.data);
    const compressed = deflateRawSync(raw, { level: 9 });
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(VERSION_NEEDED, 4);
    localHeader.writeUInt16LE(FLAG_UTF8, 6);
    localHeader.writeUInt16LE(METHOD_DEFLATE, 8);
    localHeader.writeUInt16LE(DOS_TIME_FIXED, 10);
    localHeader.writeUInt16LE(DOS_DATE_FIXED, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBytes, compressed);

    const unixMode = entry.path.startsWith("scripts/") ? 0o100755 : 0o100644;
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(VERSION_MADE_BY, 4);
    centralHeader.writeUInt16LE(VERSION_NEEDED, 6);
    centralHeader.writeUInt16LE(FLAG_UTF8, 8);
    centralHeader.writeUInt16LE(METHOD_DEFLATE, 10);
    centralHeader.writeUInt16LE(DOS_TIME_FIXED, 12);
    centralHeader.writeUInt16LE(DOS_DATE_FIXED, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((unixMode << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + compressed.length;
  }

  const centralBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralBuffer, eocd]));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun test tests/bundler.zip.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/bundler/zip.ts tests/bundler.zip.test.ts
git commit -m "feat(bundler): add deterministic pure-TS ZIP writer"
```

---

### Task 4: Multi-Skill Discovery, Build Pipeline & CLI

**Files:**
- Create: `src/bundler/build.ts`
- Create: `src/bundler/cli.ts`
- Modify: `package.json` (add `"bundle": "bun run src/bundler/cli.ts"`)
- Modify: `mise.toml` (add `[tasks.bundle]`)
- Create: `tests/fixtures/skills/home-scout-cli/SKILL.md`
- Create: `tests/fixtures/skills/home-scout-cli/references/output-schemas.md`
- Create: `tests/fixtures/skills/scouting-homes/SKILL.md`
- Create: `tests/bundler.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_BUNDLE_LIMITS`, `BundleEntry`, `BundleLimits`, `BundlerError`, `BundleViolation` from `src/bundler/types.ts`; `normalizeArchivePath`, `validateBundleEntries`, `validateBundle` from `src/bundler/validation.ts`; `createDeterministicZip` from `src/bundler/zip.ts`.
- Produces:
  - From `src/bundler/build.ts`: `BundleSkillResult`, `BundleOptions`, `discoverSkills`, `buildCliBundle`, `writeSkillOutputsAtomic`, `bundleSkills`.
  - From `src/bundler/cli.ts`: `BundlerCliDeps`, `createBundlerProgram(deps?)`.
  - Scripts: `bun run bundle` and `mise run bundle`.

- [ ] **Step 1: Create fixture skills under `tests/fixtures/skills/`**

Create `tests/fixtures/skills/home-scout-cli/SKILL.md`:

```markdown
---
name: home-scout-cli
description: Use when invoking the home-scout CLI or interpreting its output.
---

# home-scout CLI

Run `node scripts/home-scout.mjs scout --json`.
```

Create `tests/fixtures/skills/home-scout-cli/references/output-schemas.md`:

```markdown
# Output Schemas

Fixture reference document.
```

Create `tests/fixtures/skills/scouting-homes/SKILL.md`:

```markdown
---
name: scouting-homes
description: Use when scouting US homes by price, sqft, school district, or distance.
---

# Scouting Homes

Follow the scouting workflow using `home-scout-cli`.
```

- [ ] **Step 2: Write the failing integration test (`tests/bundler.test.ts`)**

```ts
import { afterEach, describe, expect, it } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { bundleSkills } from "../src/bundler/build";
import { createBundlerProgram } from "../src/bundler/cli";
import { BundlerError } from "../src/bundler/types";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("bundleSkills", () => {
  it("builds all discovered fixture skills into deterministic zips and unpacked dirs", async () => {
    const out1 = makeTempDir("bundle-out1-");
    const out2 = makeTempDir("bundle-out2-");
    const skillsDir = resolve("tests/fixtures/skills");

    const res1 = await bundleSkills({ skillsDir, outDir: out1 });
    const res2 = await bundleSkills({ skillsDir, outDir: out2 });

    expect(res1.map((r) => r.name)).toEqual(["home-scout-cli", "scouting-homes"]);
    for (const skill of res1) {
      expect(existsSync(join(out1, skill.name, "SKILL.md"))).toBe(true);
      expect(existsSync(join(out1, skill.name, "scripts", "home-scout.mjs"))).toBe(true);
      expect(existsSync(join(out1, skill.name, "scripts", "homeharvest.py"))).toBe(true);
      expect(existsSync(join(out1, skill.name, "scripts", "requirements.txt"))).toBe(true);
      const z1 = readFileSync(join(out1, `${skill.name}.zip`));
      const z2 = readFileSync(join(out2, `${skill.name}.zip`));
      expect(z1.equals(z2)).toBe(true);
    }
    expect(res2.length).toBe(2);
  });

  it("supports --skill filtering and --validate-only without writing files", async () => {
    const outDir = makeTempDir("bundle-valonly-");
    const res = await bundleSkills({
      skillsDir: resolve("tests/fixtures/skills"),
      skill: "home-scout-cli",
      outDir,
      validateOnly: true,
    });
    expect(res.map((r) => r.name)).toEqual(["home-scout-cli"]);
    expect(existsSync(join(outDir, "home-scout-cli"))).toBe(false);
    expect(existsSync(join(outDir, "home-scout-cli.zip"))).toBe(false);
  });

  it("rejects missing source files with MISSING_SOURCE", async () => {
    const outDir = makeTempDir("bundle-miss-");
    await expect(
      bundleSkills({
        skillsDir: join(outDir, "does-not-exist"),
        outDir,
      })
    ).rejects.toMatchObject({ code: "MISSING_SOURCE", exitCode: 1 });
  });

  it("rejects empty skills directory or unknown --skill filter with NO_SKILLS_FOUND", async () => {
    const empty = makeTempDir("bundle-empty-");
    const outDir = makeTempDir("bundle-out-");
    await expect(bundleSkills({ skillsDir: empty, outDir })).rejects.toMatchObject({
      code: "NO_SKILLS_FOUND",
      exitCode: 1,
    });
    await expect(
      bundleSkills({
        skillsDir: resolve("tests/fixtures/skills"),
        skill: "missing-skill",
        outDir,
      })
    ).rejects.toMatchObject({
      code: "NO_SKILLS_FOUND",
      exitCode: 1,
    });
  });

  it("rejects duplicate injected path and hidden file, preserving prior valid zip", async () => {
    const skillsDir = makeTempDir("bundle-bad-");
    const outDir = makeTempDir("bundle-preserve-");
    const skillDir = join(skillsDir, "my-skill");
    mkdirSync(join(skillDir, "scripts"), { recursive: true });
    writeFileSync(
      join(skillDir, "SKILL.md"),
      "---\nname: my-skill\ndescription: Valid description.\n---\n# Body\n"
    );

    await bundleSkills({ skillsDir, outDir });
    const zipPath = join(outDir, "my-skill.zip");
    const previousZip = readFileSync(zipPath);

    writeFileSync(join(skillDir, ".DS_Store"), "junk");
    writeFileSync(join(skillDir, "scripts", "requirements.txt"), "collision\n");

    let caught: unknown;
    try {
      await bundleSkills({ skillsDir, outDir });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(BundlerError);
    const be = caught as BundlerError;
    expect(be.code).toBe("BUNDLE_INVALID");
    expect(be.exitCode).toBe(2);
    expect(be.violations?.some((v) => v.code === "HIDDEN_PATH")).toBe(true);
    expect(be.violations?.some((v) => v.code === "DUPLICATE_PATH")).toBe(true);
    expect(readFileSync(zipPath).equals(previousZip)).toBe(true);
  });

  it("reports BUILD_FAILED when buildCli fails", async () => {
    const outDir = makeTempDir("bundle-buildfail-");
    await expect(
      bundleSkills({
        skillsDir: resolve("tests/fixtures/skills"),
        outDir,
        buildCli: async () => {
          throw new BundlerError("BUILD_FAILED", "synthetic failure", 1);
        },
      })
    ).rejects.toMatchObject({ code: "BUILD_FAILED", exitCode: 1 });
  });

  it("runs emitted scripts/home-scout.mjs under node with mocked HOME_SCOUT_PYTHON", async () => {
    const outDir = makeTempDir("bundle-node-");
    await bundleSkills({
      skillsDir: resolve("tests/fixtures/skills"),
      skill: "home-scout-cli",
      outDir,
    });

    const fakePy = join(outDir, "fake-python.sh");
    writeFileSync(
      fakePy,
      `#!/usr/bin/env bash
echo '{"records":[{"property_id":"42","formatted_address":"42 Oak St, Austin, TX 78701","status":"off_market","estimated_value":600000,"sqft":2200,"text":"Sunny pool","tags":["pool"]}]}'
`
    );
    chmodSync(fakePy, 0o755);

    const script = join(outDir, "home-scout-cli", "scripts", "home-scout.mjs");
    const env = { ...process.env, HOME_SCOUT_PYTHON: fakePy };

    const helpProc = Bun.spawn(["node", script, "--help"], { stdout: "pipe", stderr: "pipe", env });
    const [helpOut, helpCode] = await Promise.all([new Response(helpProc.stdout).text(), helpProc.exited]);
    expect(helpCode).toBe(0);
    expect(helpOut).toContain("scout");

    const scoutProc = Bun.spawn(["node", script, "scout", "--location", "Austin, TX", "--json"], {
      stdout: "pipe",
      stderr: "pipe",
      env,
    });
    const [scoutOut, scoutCode] = await Promise.all([
      new Response(scoutProc.stdout).text(),
      scoutProc.exited,
    ]);
    expect(scoutCode).toBe(0);
    expect((JSON.parse(scoutOut) as { count: number }).count).toBe(1);

    const inspectProc = Bun.spawn(["node", script, "inspect", "homeharvest:42", "--json"], {
      stdout: "pipe",
      stderr: "pipe",
      env,
    });
    const [inspectOut, inspectCode] = await Promise.all([
      new Response(inspectProc.stdout).text(),
      inspectProc.exited,
    ]);
    expect(inspectCode).toBe(0);
    expect((JSON.parse(inspectOut) as { features: { hasPool: boolean } }).features.hasPool).toBe(true);
  });
});

describe("bundler CLI", () => {
  it("emits JSON summary when --validate-only --json is passed", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const program = createBundlerProgram({
      stdout: (s) => out.push(s),
      stderr: (s) => err.push(s),
      throwOnError: true,
    });
    await program.parseAsync([
      "node",
      "bundle",
      "--skills-dir",
      resolve("tests/fixtures/skills"),
      "--validate-only",
      "--json",
    ]);
    expect(err).toEqual([]);
    const parsed = JSON.parse(out.join("\n")) as {
      ok: boolean;
      skills: Array<{ name: string; valid: boolean }>;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.skills.map((s) => s.name)).toEqual(["home-scout-cli", "scouting-homes"]);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `bun test tests/bundler.test.ts`
Expected: FAIL because `src/bundler/build.ts` and `src/bundler/cli.ts` do not exist.

- [ ] **Step 4: Implement `src/bundler/build.ts`, `src/bundler/cli.ts`, and wire `package.json` + `mise.toml`**

Create `src/bundler/build.ts`:

```ts
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  DEFAULT_BUNDLE_LIMITS,
  type BundleEntry,
  type BundleLimits,
  BundlerError,
  type BundleViolation,
} from "./types";
import {
  normalizeArchivePath,
  validateBundle,
  validateBundleEntries,
} from "./validation";
import { createDeterministicZip } from "./zip";

export interface DiscoveredSkill {
  name: string;
  dir: string;
}

export interface BundleSkillResult {
  name: string;
  fileCount: number;
  zipBytes: number;
  valid: boolean;
  outputDir: string | null;
  zipPath: string | null;
}

export interface BundleOptions {
  skillsDir?: string;
  skill?: string;
  outDir?: string;
  validateOnly?: boolean;
  entryPath?: string;
  helperPath?: string;
  requirementsContent?: string;
  limits?: BundleLimits;
  buildCli?: (entryPath: string) => Promise<Uint8Array>;
}

export function discoverSkills(skillsDir: string, filterName?: string): DiscoveredSkill[] {
  if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) {
    throw new BundlerError("MISSING_SOURCE", `Skills directory not found: "${skillsDir}"`, 1);
  }

  const dirs = readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const discovered: DiscoveredSkill[] = [];
  for (const name of dirs) {
    if (filterName && name !== filterName) continue;
    const dir = join(skillsDir, name);
    const hasRootManifest = readdirSync(dir, { withFileTypes: true }).some(
      (entry) => entry.isFile() && entry.name.toLowerCase() === "skill.md"
    );
    if (hasRootManifest) {
      discovered.push({ name, dir });
    }
  }

  if (discovered.length === 0) {
    const suffix = filterName ? ` matching --skill "${filterName}"` : "";
    throw new BundlerError(
      "NO_SKILLS_FOUND",
      `No skill directories containing root SKILL.md found in "${skillsDir}"${suffix}.`,
      1
    );
  }

  return discovered;
}

function collectFilesRecursive(rootDir: string, currentDir = rootDir): BundleEntry[] {
  const entries: BundleEntry[] = [];
  const items = readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );
  for (const item of items) {
    const fullPath = join(currentDir, item.name);
    if (item.isDirectory()) {
      entries.push(...collectFilesRecursive(rootDir, fullPath));
    } else if (item.isFile()) {
      const rel = normalizeArchivePath(relative(rootDir, fullPath));
      entries.push({ path: rel, data: new Uint8Array(readFileSync(fullPath)) });
    }
  }
  return entries;
}

export async function buildCliBundle(entryPath: string): Promise<Uint8Array> {
  const result = await Bun.build({
    entrypoints: [entryPath],
    target: "node",
    format: "esm",
  });
  if (!result.success || result.outputs.length === 0) {
    const details = result.logs.map((l) => l.message).join("; ");
    throw new BundlerError(
      "BUILD_FAILED",
      `Failed to bundle "${entryPath}": ${details || "unknown Bun.build error"}`,
      1
    );
  }
  const buf = await result.outputs[0]!.arrayBuffer();
  return new Uint8Array(buf);
}

export function writeSkillOutputsAtomic(
  outDir: string,
  name: string,
  entries: readonly BundleEntry[],
  zipBytes: Uint8Array
): { outputDir: string; zipPath: string } {
  mkdirSync(outDir, { recursive: true });

  const targetDir = join(outDir, name);
  const tmpDir = join(outDir, `.tmp-${name}-${process.pid}-${Date.now()}`);
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  for (const entry of entries) {
    const norm = normalizeArchivePath(entry.path);
    const dest = join(tmpDir, norm);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, entry.data);
    if (norm.startsWith("scripts/")) {
      chmodSync(dest, 0o755);
    }
  }

  rmSync(targetDir, { recursive: true, force: true });
  renameSync(tmpDir, targetDir);

  const zipPath = join(outDir, `${name}.zip`);
  const tmpZip = join(outDir, `.tmp-${name}-${process.pid}-${Date.now()}.zip`);
  writeFileSync(tmpZip, zipBytes);
  renameSync(tmpZip, zipPath);

  return { outputDir: targetDir, zipPath };
}

export async function bundleSkills(options: BundleOptions = {}): Promise<BundleSkillResult[]> {
  const skillsDir = resolve(options.skillsDir ?? "skills");
  const outDir = resolve(options.outDir ?? "dist/skills");
  const entryPath = resolve(options.entryPath ?? "src/bundle-entry.ts");
  const helperPath = resolve(options.helperPath ?? "src/providers/homeharvest.py");
  const requirementsBytes = new TextEncoder().encode(
    options.requirementsContent ?? "homeharvest\n"
  );
  const limits = options.limits ?? DEFAULT_BUNDLE_LIMITS;
  const validateOnly = options.validateOnly ?? false;
  const buildFn = options.buildCli ?? buildCliBundle;

  if (!existsSync(entryPath)) {
    throw new BundlerError("MISSING_SOURCE", `CLI entry not found: "${entryPath}"`, 1);
  }
  if (!existsSync(helperPath)) {
    throw new BundlerError("MISSING_SOURCE", `Python helper not found: "${helperPath}"`, 1);
  }

  const skills = discoverSkills(skillsDir, options.skill);
  const cliBytes = await buildFn(entryPath);
  const helperBytes = new Uint8Array(readFileSync(helperPath));

  const staged: Array<{
    name: string;
    entries: BundleEntry[];
    zipBytes: Uint8Array;
  }> = [];
  const allViolations: Array<BundleViolation & { skill: string }> = [];

  for (const skill of skills) {
    const entries: BundleEntry[] = [
      ...collectFilesRecursive(skill.dir),
      { path: "scripts/home-scout.mjs", data: cliBytes },
      { path: "scripts/homeharvest.py", data: helperBytes },
      { path: "scripts/requirements.txt", data: requirementsBytes },
    ];

    const preCheck = validateBundleEntries(entries, limits);
    if (!preCheck.valid) {
      for (const v of preCheck.violations) {
        allViolations.push({ ...v, skill: skill.name });
      }
      continue;
    }

    const zipBytes = createDeterministicZip(entries);
    const postCheck = validateBundle(entries, zipBytes.byteLength, limits);
    if (!postCheck.valid) {
      for (const v of postCheck.violations) {
        allViolations.push({ ...v, skill: skill.name });
      }
      continue;
    }

    staged.push({ name: skill.name, entries, zipBytes });
  }

  if (allViolations.length > 0) {
    const summary = allViolations
      .map((v) => `[${v.skill}] ${v.code}: ${v.message}`)
      .join("\n");
    throw new BundlerError("BUNDLE_INVALID", summary, 2, allViolations);
  }

  const results: BundleSkillResult[] = [];
  for (const item of staged) {
    if (validateOnly) {
      results.push({
        name: item.name,
        fileCount: item.entries.length,
        zipBytes: item.zipBytes.byteLength,
        valid: true,
        outputDir: null,
        zipPath: null,
      });
    } else {
      const paths = writeSkillOutputsAtomic(outDir, item.name, item.entries, item.zipBytes);
      results.push({
        name: item.name,
        fileCount: item.entries.length,
        zipBytes: item.zipBytes.byteLength,
        valid: true,
        outputDir: paths.outputDir,
        zipPath: paths.zipPath,
      });
    }
  }

  return results;
}
```

Create `src/bundler/cli.ts`:

```ts
#!/usr/bin/env bun
import { Command, CommanderError } from "commander";
import { bundleSkills } from "./build";
import { BundlerError } from "./types";

export interface BundlerCliDeps {
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  throwOnError?: boolean;
}

export function createBundlerProgram(deps: BundlerCliDeps = {}): Command {
  const stdout = deps.stdout ?? ((s: string) => process.stdout.write(s + "\n"));
  const stderr = deps.stderr ?? ((s: string) => process.stderr.write(s));

  const program = new Command();
  program
    .name("bundle-skills")
    .description("Package Agent Skills with Node-compatible home-scout runtime")
    .option("--skills-dir <dir>", "Root directory containing skill folders", "skills")
    .option("--skill <name>", "Package only the named skill directory")
    .option("--out-dir <dir>", "Output directory for unpacked skills and zips", "dist/skills")
    .option("--validate-only", "Validate without writing output files", false)
    .option("--json", "Output JSON", false)
    .action(
      async (opts: {
        skillsDir: string;
        skill?: string;
        outDir: string;
        validateOnly: boolean;
        json: boolean;
      }) => {
        try {
          const skills = await bundleSkills({
            skillsDir: opts.skillsDir,
            skill: opts.skill,
            outDir: opts.outDir,
            validateOnly: opts.validateOnly,
          });
          if (opts.json) {
            stdout(JSON.stringify({ ok: true, validateOnly: opts.validateOnly, skills }, null, 2));
          } else {
            for (const s of skills) {
              const target = opts.validateOnly ? "(validated only)" : `-> ${s.zipPath}`;
              stdout(`${s.name}: ${s.fileCount} files, ${s.zipBytes} bytes ${target}`);
            }
          }
        } catch (err) {
          if (err instanceof BundlerError) {
            stderr(
              opts.json
                ? JSON.stringify({
                    ok: false,
                    error: err.code,
                    message: err.message,
                    ...(err.violations ? { violations: err.violations } : {}),
                  }) + "\n"
                : `Error [${err.code}]: ${err.message}\n`
            );
            if (deps.throwOnError) {
              throw new CommanderError(err.exitCode, err.code, err.message);
            }
            process.exitCode = err.exitCode;
            return;
          }
          const message = err instanceof Error ? err.message : String(err);
          stderr(
            opts.json
              ? JSON.stringify({ ok: false, error: "UNKNOWN_ERROR", message }) + "\n"
              : `Error: ${message}\n`
          );
          if (deps.throwOnError) {
            throw new CommanderError(1, "UNKNOWN_ERROR", message);
          }
          process.exitCode = 1;
        }
      }
    );

  return program;
}

if (import.meta.main) {
  await createBundlerProgram().parseAsync(process.argv);
}
```

Update `package.json` `"scripts"` to add `"bundle"`:

```json
  "scripts": {
    "dev": "bun run src/cli.ts",
    "bundle": "bun run src/bundler/cli.ts",
    "test": "bun test"
  },
```

Add `[tasks.bundle]` to `mise.toml`:

```toml
[tasks.bundle]
dir = "{{cwd}}"
depends = ["install"]
run = "bun run bundle"
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `bun test tests/bundler.test.ts`
Expected: PASS (all fixture, error-preservation, deterministic zip, Node.js execution, and CLI JSON tests pass).

- [ ] **Step 6: Commit**

```bash
git add src/bundler/build.ts src/bundler/cli.ts package.json mise.toml tests/fixtures/skills tests/bundler.test.ts
git commit -m "feat(bundler): add multi-skill discovery, atomic build pipeline, and CLI"
```

---

### Task 5: Final Full Verification Gate

**Files:** None (verification only).

- [ ] **Step 1: Rebuild both Bend harnesses**

Run: `mkdir -p dist && (cd spec && bend laws/harness.bend -o ../dist/scouting-model.mjs && bend laws/bundler-harness.bend -o ../dist/bundler-model.mjs)`
Expected: Exit `0`; both `dist/scouting-model.mjs` and `dist/bundler-model.mjs` exist.

- [ ] **Step 2: Type-check**

Run: `bunx tsc --noEmit`
Expected: Exit `0`, no errors.

- [ ] **Step 3: Run full test suite**

Run: `bun test`
Expected: PASS (all existing CLI tests + Node compat + bundler unit/zip/integration + both Bend differential property suites).

- [ ] **Step 4: Run Bend proof gate**

Run: `bend spec/PROOF.bend && bend spec/PROOF.bend --verdict`
Expected: Both print `ALL PROOFS CHECK` with exit `0`.

- [ ] **Step 5: Validate real repo skills without mutating `skills/`**

Run: `bun run bundle --validate-only --json`
Expected: Exit `0`, JSON contains `"ok": true` with both `home-scout-cli` and `scouting-homes` marked `"valid": true`.
