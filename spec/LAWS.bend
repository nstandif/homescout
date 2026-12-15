import Base
import ./laws/scouting.bend as S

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
