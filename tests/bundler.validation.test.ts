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
