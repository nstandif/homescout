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
