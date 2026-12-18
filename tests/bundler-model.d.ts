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
