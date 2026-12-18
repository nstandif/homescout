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
