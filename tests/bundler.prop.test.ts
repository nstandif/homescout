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
