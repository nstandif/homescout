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
