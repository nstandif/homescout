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

/**
 * Discovers skill subdirectories containing a root SKILL.md manifest.
 */
export function discoverSkills(skillsDir: string, filterName?: string): DiscoveredSkill[] {
  if (filterName !== undefined && filterName.trim().length === 0) {
    throw new BundlerError("INVALID_ARGS", "--skill must be a non-empty skill name.", 2);
  }
  if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) {
    throw new BundlerError("MISSING_SOURCE", `Skills directory not found: "${skillsDir}"`, 1);
  }

  const dirs = readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const discovered: DiscoveredSkill[] = [];
  for (const name of dirs) {
    if (filterName !== undefined && name !== filterName) continue;
    const dir = join(skillsDir, name);
    const hasRootManifest = readdirSync(dir, { withFileTypes: true }).some(
      (entry) => entry.isFile() && entry.name.toLowerCase() === "skill.md"
    );
    if (hasRootManifest) {
      discovered.push({ name, dir });
    }
  }

  if (discovered.length === 0) {
    const suffix = filterName !== undefined ? ` matching --skill "${filterName}"` : "";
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

function formatBuildErrorItem(item: unknown): string {
  if (item !== null && typeof item === "object" && "message" in item && item.message != null) {
    return String(item.message);
  }
  return String(item);
}

/**
 * Compiles the Node-compatible CLI entrypoint into a standalone ESM bundle.
 */
export async function buildCliBundle(entryPath: string): Promise<Uint8Array> {
  let result: Awaited<ReturnType<typeof Bun.build>>;
  try {
    result = await Bun.build({
      entrypoints: [entryPath],
      target: "node",
      format: "esm",
    });
  } catch (err) {
    const details =
      err instanceof AggregateError
        ? err.errors
            .map(formatBuildErrorItem)
            .filter((s) => s.length > 0)
            .join("; ") || err.message
        : formatBuildErrorItem(err);
    throw new BundlerError(
      "BUILD_FAILED",
      `Failed to bundle "${entryPath}": ${details || "unknown Bun.build error"}`,
      1
    );
  }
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

/**
 * Atomically writes the unpacked skill directory and deterministic zip archive.
 */
export function writeSkillOutputsAtomic(
  outDir: string,
  name: string,
  entries: readonly BundleEntry[],
  zipBytes: Uint8Array,
  fsDeps: { renameSync?: typeof renameSync } = {}
): { outputDir: string; zipPath: string } {
  const rename = fsDeps.renameSync ?? renameSync;
  mkdirSync(outDir, { recursive: true });

  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const targetDir = join(outDir, name);
  const tmpDir = join(outDir, `.tmp-${name}-${suffix}`);
  const backupDir = join(outDir, `.bak-${name}-${suffix}`);
  const zipPath = join(outDir, `${name}.zip`);
  const tmpZip = join(outDir, `.tmp-${name}-${suffix}.zip`);

  rmSync(tmpDir, { recursive: true, force: true });
  rmSync(backupDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  try {
    for (const entry of entries) {
      const norm = normalizeArchivePath(entry.path);
      const dest = join(tmpDir, norm);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, entry.data);
      if (norm.startsWith("scripts/")) {
        chmodSync(dest, 0o755);
      }
    }

    writeFileSync(tmpZip, zipBytes);

    const hadExisting = existsSync(targetDir);
    let backupMoved = false;
    let targetSwapped = false;
    if (hadExisting) {
      rename(targetDir, backupDir);
      backupMoved = true;
    }

    try {
      rename(tmpDir, targetDir);
      targetSwapped = true;
      rename(tmpZip, zipPath);
    } catch (err) {
      const baseMsg = err instanceof Error ? err.message : String(err);
      if (targetSwapped) {
        try {
          rmSync(targetDir, { recursive: true, force: true });
        } catch (rollbackErr) {
          const rbMsg = rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr);
          const backupNote = backupMoved ? ` Original directory remains at "${backupDir}".` : "";
          throw new Error(
            `${baseMsg} (rollback failed removing "${targetDir}": ${rbMsg}).${backupNote}`,
            { cause: err }
          );
        }
      }
      if (backupMoved && existsSync(backupDir) && !existsSync(targetDir)) {
        try {
          rename(backupDir, targetDir);
        } catch (rollbackErr) {
          const rbMsg = rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr);
          throw new Error(
            `${baseMsg} (rollback failed restoring "${backupDir}" to "${targetDir}": ${rbMsg}). Original directory remains at "${backupDir}".`,
            { cause: err }
          );
        }
      }
      throw err;
    }

    if (backupMoved) {
      rmSync(backupDir, { recursive: true, force: true });
    }

    return { outputDir: targetDir, zipPath };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
    rmSync(tmpZip, { force: true });
  }
}

/**
 * Discovers, injects runtime assets into, validates, and packages skill bundles.
 */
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

  if (!existsSync(entryPath) || !statSync(entryPath).isFile()) {
    throw new BundlerError("MISSING_SOURCE", `CLI entry not found: "${entryPath}"`, 1);
  }
  if (!existsSync(helperPath) || !statSync(helperPath).isFile()) {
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
