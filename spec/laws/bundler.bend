import Base

def not_b(b: Bool) -> Bool:
  match b:
    case False{}:
      True{}
    case True{}:
      False{}

def passes_file_count(count: Nat, max_files: Nat) -> Bool:
  match count:
    case 0n:
      False{}
    case 1n+k:
      Nat.is_le(1n+k, max_files)

def file_size_within(size: Nat, max_bytes: Nat) -> Bool:
  Nat.is_le(size, max_bytes)

def all_file_sizes_within(sizes: List<&2, Nat>, +max_bytes: Nat) -> Bool:
  match sizes:
    case Nil{}:
      True{}
    case Con{h, t}:
      ok_h ok_t = file_size_within(h, max_bytes) all_file_sizes_within(t, max_bytes)
      ok_h && ok_t

def passes_zip_size(zip_bytes: Nat, max_zip_bytes: Nat) -> Bool:
  match zip_bytes:
    case 0n:
      False{}
    case 1n+k:
      Nat.is_le(1n+k, max_zip_bytes)

def passes_manifest(manifest_count: Nat, has_name: Bool, has_description: Bool) -> Bool:
  match manifest_count:
    case 0n:
      False{}
    case 1n+p:
      match p:
        case 0n:
          has_name && has_description
        case 1n+k:
          False{}

def passes_path_safety(has_abs: Bool, has_traversal: Bool, has_hidden: Bool, has_duplicate: Bool) -> Bool:
  a b = not_b(has_abs) not_b(has_traversal)
  c d = not_b(has_hidden) not_b(has_duplicate)
  a && b && c && d

def has_required_assets(has_cli: Bool, has_helper: Bool, has_requirements: Bool) -> Bool:
  has_cli && has_helper && has_requirements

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
  ok_count ok_sizes = passes_file_count(file_count, max_files) all_file_sizes_within(file_sizes, max_file_bytes)
  ok_zip ok_manifest = passes_zip_size(zip_bytes, max_zip_bytes) passes_manifest(manifest_count, has_name, has_description)
  ok_paths ok_assets = passes_path_safety(has_abs, has_traversal, has_hidden, has_duplicate) has_required_assets(has_cli, has_helper, has_requirements)
  ok_count && ok_sizes && ok_zip && ok_manifest && ok_paths && ok_assets
