import Base
import ./laws/scouting.bend as S
import ./laws/bundler.bend as B
import ./laws/realtor.bend as R
import ./laws/mcp.bend as M

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Effective Pricing"
law for_sale_uses_list_price:
  for p: Nat
  for avm: Nat
  {S.resolve_price(True{}, 1n+p, avm) == Some{1n+p} : Maybe<&2, Nat>}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Effective Pricing"
law off_market_uses_avm:
  for lp: Nat
  for a: Nat
  {S.resolve_price(False{}, lp, 1n+a) == Some{1n+a} : Maybe<&2, Nat>}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Effective Pricing"
law missing_price_returns_none:
  for for_sale: Bool
  {S.resolve_price(for_sale, 0n, 0n) == None{} : Maybe<&2, Nat>}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law no_price_filter_passes_all:
  for for_sale: Bool
  for lp: Nat
  for avm: Nat
  for min_p: Nat
  for max_p: Nat
  {S.passes_price(for_sale, lp, avm, False{}, min_p, False{}, max_p) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law missing_price_excluded_when_filtered:
  for for_sale: Bool
  for min_p: Nat
  for max_p: Nat
  for has_min: Bool
  {S.passes_price(for_sale, 0n, 0n, has_min, min_p, True{}, max_p) == False{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law price_max_enforced:
  for for_sale: Bool
  for lp: Nat
  for avm: Nat
  for has_min: Bool
  for +min_p: Nat
  for +max_p: Nat
  for +p: Nat
  for e1: {S.resolve_price(for_sale, lp, avm) == Some{p} : Maybe<&2, Nat>}
  for e2: {S.passes_price(for_sale, lp, avm, has_min, min_p, True{}, max_p) == True{} : Bool}
  {Nat.is_le(p, max_p) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Laws"
law some_home_passes_price_max:
  exs p: Nat
  {S.passes_price(True{}, p, 0n, False{}, 0n, True{}, 500n) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law price_min_enforced:
  for for_sale: Bool
  for lp: Nat
  for avm: Nat
  for +min_p: Nat
  for has_max: Bool
  for +max_p: Nat
  for +p: Nat
  for e1: {S.resolve_price(for_sale, lp, avm) == Some{p} : Maybe<&2, Nat>}
  for e2: {S.passes_price(for_sale, lp, avm, True{}, min_p, has_max, max_p) == True{} : Bool}
  {Nat.is_le(min_p, p) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law missing_sqft_excluded_when_filtered:
  for has_min: Bool
  for min_s: Nat
  for max_s: Nat
  {S.passes_sqft(0n, has_min, min_s, True{}, max_s) == False{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law sqft_max_enforced:
  for +sqft: Nat
  for has_min: Bool
  for +min_s: Nat
  for +max_s: Nat
  for e: {S.passes_sqft(sqft, has_min, min_s, True{}, max_s) == True{} : Bool}
  {Nat.is_le(sqft, max_s) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Laws"
law some_home_passes_sqft_max:
  exs s: Nat
  {S.passes_sqft(s, False{}, 0n, True{}, 2000n) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law distance_bound_enforced:
  for d: Nat
  for max_d: Nat
  for e: {S.passes_distance(d, True{}, max_d) == True{} : Bool}
  {Nat.is_le(d, max_d) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Laws"
law some_distance_passes:
  exs d: Nat
  {S.passes_distance(d, True{}, 10n) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Filtering Criteria"
law matches_iff_all_pass:
  for for_sale: Bool
  for lp: Nat
  for avm: Nat
  for has_min_p: Bool
  for min_p: Nat
  for has_max_p: Bool
  for max_p: Nat
  for sqft: Nat
  for has_min_s: Bool
  for min_s: Nat
  for has_max_s: Bool
  for max_s: Nat
  for dist: Nat
  for has_max_d: Bool
  for max_d: Nat
  {
    S.matches_criteria(for_sale, lp, avm, has_min_p, min_p, has_max_p, max_p, sqft, has_min_s, min_s, has_max_s, max_s, dist, has_max_d, max_d)
    ==
    (S.passes_price(for_sale, lp, avm, has_min_p, min_p, has_max_p, max_p)
      && S.passes_sqft(sqft, has_min_s, min_s, has_max_s, max_s)
      && S.passes_distance(dist, has_max_d, max_d))
    : Bool
  }

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Result Ordering and Limit"
law take_n_le_limit:
  for xs: List<&2, Nat>
  for limit: Nat
  {Nat.is_le(List.length(&2, Nat, S.take_n(xs, limit)), limit) == True{} : Bool}

# docs/superpowers/specs/2026-12-15-home-scouting-cli-design.md, "Result Ordering and Limit"
law take_n_le_input:
  for xs: List<&2, Nat>
  for limit: Nat
  {Nat.is_le(List.length(&2, Nat, S.take_n(xs, limit)), List.length(&2, Nat, xs)) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law empty_bundle_rejected:
  for max_files: Nat
  {B.passes_file_count(0n, max_files) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law file_count_limit_enforced:
  for count: Nat
  for max_files: Nat
  for e: {B.passes_file_count(count, max_files) == True{} : Bool}
  {Nat.is_le(count, max_files) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law file_count_within_limit_passes:
  for k: Nat
  for slack: Nat
  {B.passes_file_count(1n+k, Nat.add(1n+k, slack)) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law oversized_file_rejected:
  for max_bytes: Nat
  for extra: Nat
  {B.file_size_within(Nat.add(1n+max_bytes, extra), max_bytes) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law file_size_within_limit_passes:
  for size: Nat
  for slack: Nat
  {B.file_size_within(size, Nat.add(size, slack)) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law all_file_sizes_empty_passes:
  for +max_bytes: Nat
  {B.all_file_sizes_within([], max_bytes) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law all_file_sizes_enforces_head:
  for h: Nat
  for t: List<&2, Nat>
  for +max_bytes: Nat
  for e: {B.all_file_sizes_within(h <> t, max_bytes) == True{} : Bool}
  {Nat.is_le(h, max_bytes) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law all_file_sizes_enforces_tail:
  for h: Nat
  for t: List<&2, Nat>
  for +max_bytes: Nat
  for e: {B.all_file_sizes_within(h <> t, max_bytes) == True{} : Bool}
  {B.all_file_sizes_within(t, max_bytes) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law empty_zip_rejected:
  for max_zip: Nat
  {B.passes_zip_size(0n, max_zip) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law zip_size_limit_enforced:
  for z: Nat
  for max_zip: Nat
  for e: {B.passes_zip_size(z, max_zip) == True{} : Bool}
  {Nat.is_le(z, max_zip) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Bundle Limits"
law zip_size_within_limit_passes:
  for k: Nat
  for slack: Nat
  {B.passes_zip_size(1n+k, Nat.add(1n+k, slack)) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Laws"
law some_file_count_passes:
  exs c: Nat
  {B.passes_file_count(c, 500n) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Laws"
law some_nonempty_file_sizes_pass:
  exs h: Nat
  exs t: List<&2, Nat>
  {B.all_file_sizes_within(h <> t, 100n) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Laws"
law some_zip_size_passes:
  exs z: Nat
  {B.passes_zip_size(z, 200n) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Manifest Uniqueness and Frontmatter"
law missing_manifest_rejected:
  for has_name: Bool
  for has_description: Bool
  {B.passes_manifest(0n, has_name, has_description) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Manifest Uniqueness and Frontmatter"
law duplicate_manifest_rejected:
  for k: Nat
  for has_name: Bool
  for has_description: Bool
  {B.passes_manifest(2n+k, has_name, has_description) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Manifest Uniqueness and Frontmatter"
law missing_manifest_name_rejected:
  for count: Nat
  for has_description: Bool
  {B.passes_manifest(count, False{}, has_description) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Manifest Uniqueness and Frontmatter"
law missing_manifest_description_rejected:
  for count: Nat
  for has_name: Bool
  {B.passes_manifest(count, has_name, False{}) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Manifest Uniqueness and Frontmatter"
law valid_manifest_passes:
  {B.passes_manifest(1n, True{}, True{}) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Path Safety"
law absolute_path_rejected:
  for has_traversal: Bool
  for has_hidden: Bool
  for has_duplicate: Bool
  {B.passes_path_safety(True{}, has_traversal, has_hidden, has_duplicate) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Path Safety"
law traversal_path_rejected:
  for has_abs: Bool
  for has_hidden: Bool
  for has_duplicate: Bool
  {B.passes_path_safety(has_abs, True{}, has_hidden, has_duplicate) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Path Safety"
law hidden_path_rejected:
  for has_abs: Bool
  for has_traversal: Bool
  for has_duplicate: Bool
  {B.passes_path_safety(has_abs, has_traversal, True{}, has_duplicate) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Path Safety"
law duplicate_path_rejected:
  for has_abs: Bool
  for has_traversal: Bool
  for has_hidden: Bool
  {B.passes_path_safety(has_abs, has_traversal, has_hidden, True{}) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-chatgpt-skill-bundler-design.md, "Path Safety"
law clean_paths_pass:
  {B.passes_path_safety(False{}, False{}, False{}, False{}) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Required Skill Assets"
law required_assets_iff_cli_present:
  for has_cli: Bool
  {B.has_required_assets(has_cli) == has_cli : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Aggregate Bundle Validity"
law valid_bundle_iff_all_pass:
  for file_count: Nat
  for max_files: Nat
  for file_sizes: List<&2, Nat>
  for +max_file_bytes: Nat
  for zip_bytes: Nat
  for max_zip_bytes: Nat
  for manifest_count: Nat
  for has_name: Bool
  for has_description: Bool
  for has_abs: Bool
  for has_traversal: Bool
  for has_hidden: Bool
  for has_duplicate: Bool
  for has_cli: Bool
  {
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
      has_cli
    )
    ==
    (B.passes_file_count(file_count, max_files)
      && B.all_file_sizes_within(file_sizes, max_file_bytes)
      && B.passes_zip_size(zip_bytes, max_zip_bytes)
      && B.passes_manifest(manifest_count, has_name, has_description)
      && B.passes_path_safety(has_abs, has_traversal, has_hidden, has_duplicate)
      && B.has_required_assets(has_cli))
    : Bool
  }

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Listing Status Normalization"
law pending_flag_overrides_status:
  for raw: R.ListingStatus
  for is_contingent: Bool
  {R.resolve_listing_status(raw, True{}, is_contingent) == R.Pending{} : R.ListingStatus}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Listing Status Normalization"
law contingent_flag_overrides_status:
  for raw: R.ListingStatus
  for is_pending: Bool
  {R.resolve_listing_status(raw, is_pending, True{}) == R.Pending{} : R.ListingStatus}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Listing Status Normalization"
law unflagged_preserves_status:
  for +raw: R.ListingStatus
  {R.resolve_listing_status(raw, False{}, False{}) == raw : R.ListingStatus}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Inspect Target Dispatch"
law direct_id_dispatches_to_home_details:
  for is_realtor_m_url: Bool
  {R.dispatch_inspect_target(True{}, is_realtor_m_url) == R.DirectId{} : R.InspectDispatch}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Inspect Target Dispatch"
law realtor_url_dispatches_to_home_details:
  for is_numeric_id: Bool
  {R.dispatch_inspect_target(is_numeric_id, True{}) == R.DirectId{} : R.InspectDispatch}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Inspect Target Dispatch"
law other_input_dispatches_to_search:
  {R.dispatch_inspect_target(False{}, False{}) == R.SearchFallback{} : R.InspectDispatch}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law page_take_respects_limit:
  for +fetched: Nat
  for +limit: Nat
  for page_len: Nat
  for e: {Nat.is_le(fetched, limit) == True{} : Bool}
  {Nat.is_le(Nat.add(fetched, R.page_take_count(fetched, limit, page_len)), limit) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Laws"
law some_page_take_within_limit:
  exs fetched: Nat
  exs limit: Nat
  {Nat.is_le(fetched, limit) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law page_take_respects_page_len:
  for fetched: Nat
  for limit: Nat
  for +page_len: Nat
  {Nat.is_le(R.page_take_count(fetched, limit, page_len), page_len) == True{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law page_take_exact_when_page_fits:
  for +fetched: Nat
  for +page_len: Nat
  for slack: Nat
  {R.page_take_count(fetched, Nat.add(fetched, Nat.add(page_len, slack)), page_len) == page_len : Nat}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law page_take_fills_remaining_when_page_exceeds:
  for +fetched: Nat
  for +remaining: Nat
  for extra: Nat
  {R.page_take_count(fetched, Nat.add(fetched, remaining), Nat.add(remaining, extra)) == remaining : Nat}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law stop_paging_at_or_past_limit:
  for +limit: Nat
  for extra: Nat
  for total: Nat
  for page_size: Nat
  for last_page_len: Nat
  {R.should_fetch_next_page(Nat.add(limit, extra), total, limit, page_size, last_page_len) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law stop_paging_at_or_past_total:
  for +total: Nat
  for extra: Nat
  for limit: Nat
  for page_size: Nat
  for last_page_len: Nat
  {R.should_fetch_next_page(Nat.add(total, extra), total, limit, page_size, last_page_len) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law stop_paging_on_empty_page:
  for fetched: Nat
  for total: Nat
  for limit: Nat
  for page_size: Nat
  {R.should_fetch_next_page(fetched, total, limit, page_size, 0n) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law stop_paging_on_zero_page_size:
  for fetched: Nat
  for total: Nat
  for limit: Nat
  for last_page_len: Nat
  {R.should_fetch_next_page(fetched, total, limit, 0n, last_page_len) == False{} : Bool}

# docs/superpowers/specs/2026-12-18-homeharvest-ts-port-design.md, "Pagination Capping and Continuation"
law continue_paging_when_more_needed:
  for +fetched: Nat
  for total_slack: Nat
  for limit_slack: Nat
  for ps: Nat
  for lpl: Nat
  {R.should_fetch_next_page(fetched, Nat.add(1n+fetched, total_slack), Nat.add(1n+fetched, limit_slack), 1n+ps, 1n+lpl) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Scout Argument Validation"
law scout_missing_location_and_work_rejected:
  for has_max_distance: Bool
  {M.validate_scout_args(False{}, False{}, has_max_distance) == M.InvalidArgs{} : M.ValidationResult}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Scout Argument Validation"
law scout_max_distance_without_work_rejected:
  for has_location: Bool
  {M.validate_scout_args(has_location, False{}, True{}) == M.InvalidArgs{} : M.ValidationResult}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Scout Argument Validation"
law scout_with_work_passes:
  for has_location: Bool
  for has_max_distance: Bool
  {M.validate_scout_args(has_location, True{}, has_max_distance) == M.Valid{} : M.ValidationResult}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Scout Argument Validation"
law scout_with_location_no_distance_passes:
  for has_work: Bool
  {M.validate_scout_args(True{}, has_work, False{}) == M.Valid{} : M.ValidationResult}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Inspect Argument Validation"
law inspect_missing_target_rejected:
  {M.validate_inspect_args(False{}) == M.InvalidArgs{} : M.ValidationResult}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Inspect Argument Validation"
law inspect_with_target_passes:
  {M.validate_inspect_args(True{}) == M.Valid{} : M.ValidationResult}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Fetch Limit Computation"
law fetch_limit_at_least_floor:
  for limit: Nat
  {Nat.is_le(100n, M.compute_fetch_limit(limit)) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Fetch Limit Computation"
law fetch_limit_at_least_scaled_limit:
  for limit: Nat
  {Nat.is_le(Nat.mul(limit, 5n), M.compute_fetch_limit(limit)) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Fetch Limit Computation"
law fetch_limit_is_floor_when_scaled_small:
  for +limit: Nat
  for e: {Nat.is_le(Nat.mul(limit, 5n), 100n) == True{} : Bool}
  {M.compute_fetch_limit(limit) == 100n : Nat}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Laws"
law some_limit_uses_floor:
  exs limit: Nat
  {Nat.is_le(Nat.mul(limit, 5n), 100n) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Fetch Limit Computation"
law fetch_limit_is_scaled_when_above_floor:
  for +limit: Nat
  for e: {Nat.is_le(100n, Nat.mul(limit, 5n)) == True{} : Bool}
  {M.compute_fetch_limit(limit) == Nat.mul(limit, 5n) : Nat}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Laws"
law some_limit_above_floor:
  exs limit: Nat
  {Nat.is_le(100n, Nat.mul(limit, 5n)) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Tool Error Mapping"
law tool_success_is_not_error:
  {M.map_tool_outcome(M.Ok{}) == M.Reply{False{}, M.NoError{}} : M.ToolReply}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Tool Error Mapping"
law tool_failure_sets_is_error:
  for +outcome: M.ToolOutcome
  for e: {M.outcome_is_failure(outcome) == True{} : Bool}
  {M.reply_is_error(M.map_tool_outcome(outcome)) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Laws"
law some_tool_failure:
  exs outcome: M.ToolOutcome
  {M.outcome_is_failure(outcome) == True{} : Bool}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Tool Error Mapping"
law tool_invalid_args_code_preserved:
  {M.reply_code(M.map_tool_outcome(M.ErrInvalidArgs{})) == M.CodeInvalidArgs{} : M.ErrorCode}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Tool Error Mapping"
law tool_not_found_code_preserved:
  {M.reply_code(M.map_tool_outcome(M.ErrNotFound{})) == M.CodeNotFound{} : M.ErrorCode}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Tool Error Mapping"
law tool_provider_error_code_preserved:
  {M.reply_code(M.map_tool_outcome(M.ErrProvider{})) == M.CodeProviderError{} : M.ErrorCode}

# docs/superpowers/specs/2026-12-19-home-scout-mcp-wrapper-design.md, "Tool Error Mapping"
law tool_unknown_error_code_preserved:
  {M.reply_code(M.map_tool_outcome(M.ErrUnknown{})) == M.CodeUnknownError{} : M.ErrorCode}
