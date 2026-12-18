import Base
import ./laws/scouting.bend as S
import ./laws/bundler.bend as B
import ./LAWS.bend as Laws

def refute_empty(A: Type, x: Empty) -> A:
  match x:

def bool_disc(b: Bool) -> Type:
  match b:
    case False{}:
      Unit
    case True{}:
      Empty

def absurd_false_eq_true(e: {False{} == True{} : Bool}) -> Empty:
  %e : bool_disc(_)
  Unit{}

def bool_and_left_true(a: Bool, b: Bool, e: {a && b == True{} : Bool}) -> {a == True{} : Bool}:
  match a:
    case False{}:
      refute_empty({False{} == True{} : Bool}, absurd_false_eq_true(e))
    case True{}:
      {==}

def bool_and_right_true(a: Bool, b: Bool, e: {a && b == True{} : Bool}) -> {b == True{} : Bool}:
  match a:
    case False{}:
      refute_empty({b == True{} : Bool}, absurd_false_eq_true(e))
    case True{}:
      e

def Laws.for_sale_uses_list_price(p, avm):
  {==}

def Laws.off_market_uses_avm(lp, a):
  {==}

def Laws.missing_price_returns_none(for_sale):
  match for_sale:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.no_price_filter_passes_all(for_sale, lp, avm, min_p, max_p):
  {==}

def Laws.missing_price_excluded_when_filtered(for_sale, min_p, max_p, has_min):
  match for_sale has_min:
    case False{} False{}:
      {==}
    case False{} True{}:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      {==}

def subst_passes_price(
  x: Maybe<&2, Nat>,
  y: Maybe<&2, Nat>,
  eq: {x == y : Maybe<&2, Nat>},
  has_min: Bool,
  min_p: Nat,
  has_max: Bool,
  max_p: Nat,
  h: {S.passes_price_opt(x, has_min, min_p, has_max, max_p) == True{} : Bool}
) -> {S.passes_price_opt(y, has_min, min_p, has_max, max_p) == True{} : Bool}:
  %eq : {S.passes_price_opt(_, has_min, min_p, has_max, max_p) == True{} : Bool}
  h

def Laws.price_max_enforced(for_sale, lp, avm, has_min, min_p, max_p, p, e1, e2):
  match has_min:
    case False{}:
      e2b = subst_passes_price(S.resolve_price(for_sale, lp, avm), Some{p}, e1, False{}, min_p, True{}, max_p, e2)
      e2b
    case True{}:
      e2b = subst_passes_price(S.resolve_price(for_sale, lp, avm), Some{p}, e1, True{}, min_p, True{}, max_p, e2)
      bool_and_right_true(Nat.is_le(min_p, p), Nat.is_le(p, max_p), e2b)

def Laws.some_home_passes_price_max():
  (100n, {==})

def Laws.price_min_enforced(for_sale, lp, avm, min_p, has_max, max_p, p, e1, e2):
  match has_max:
    case False{}:
      e2b = subst_passes_price(S.resolve_price(for_sale, lp, avm), Some{p}, e1, True{}, min_p, False{}, max_p, e2)
      bool_and_left_true(Nat.is_le(min_p, p), True{}, e2b)
    case True{}:
      e2b = subst_passes_price(S.resolve_price(for_sale, lp, avm), Some{p}, e1, True{}, min_p, True{}, max_p, e2)
      bool_and_left_true(Nat.is_le(min_p, p), Nat.is_le(p, max_p), e2b)

def Laws.missing_sqft_excluded_when_filtered(has_min, min_s, max_s):
  match has_min:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.sqft_max_enforced(sqft, has_min, min_s, max_s, e):
  match sqft has_min:
    case 0n False{}:
      refute_empty({Nat.is_le(0n, max_s) == True{} : Bool}, absurd_false_eq_true(e))
    case 0n True{}:
      refute_empty({Nat.is_le(0n, max_s) == True{} : Bool}, absurd_false_eq_true(e))
    case 1n+s False{}:
      e
    case 1n+s True{}:
      bool_and_right_true(Nat.is_le(min_s, 1n+s), Nat.is_le(1n+s, max_s), e)

def Laws.some_home_passes_sqft_max():
  (1500n, {==})

def Laws.distance_bound_enforced(d, max_d, e):
  e

def Laws.some_distance_passes():
  (5n, {==})

def Laws.matches_iff_all_pass(for_sale, lp, avm, has_min_p, min_p, has_max_p, max_p, sqft, has_min_s, min_s, has_max_s, max_s, dist, has_max_d, max_d):
  {==}

def Laws.take_n_le_limit(xs, limit):
  match xs limit:
    case _ 0n:
      {==}
    case Nil{} 1n+k:
      {==}
    case Con{h, t} 1n+k:
      Laws.take_n_le_limit(t, k)

def Laws.take_n_le_input(xs, limit):
  match xs limit:
    case _ 0n:
      {==}
    case Nil{} 1n+k:
      {==}
    case Con{h, t} 1n+k:
      Laws.take_n_le_input(t, k)

def le_add_right(n: Nat, slack: Nat) -> {Nat.is_le(n, Nat.add(n, slack)) == True{} : Bool}:
  match n:
    case 0n:
      match slack:
        case 0n:
          {==}
        case 1n+s:
          {==}
    case 1n+p:
      le_add_right(p, slack)

def succ_add_not_le(max_v: Nat, extra: Nat) -> {Nat.is_le(Nat.add(1n+max_v, extra), max_v) == False{} : Bool}:
  match max_v:
    case 0n:
      match extra:
        case 0n:
          {==}
        case 1n+e:
          {==}
    case 1n+p:
      succ_add_not_le(p, extra)

def Laws.empty_bundle_rejected(max_files):
  {==}

def Laws.file_count_limit_enforced(count, max_files, e):
  match count:
    case 0n:
      refute_empty({Nat.is_le(0n, max_files) == True{} : Bool}, absurd_false_eq_true(e))
    case 1n+k:
      e

def Laws.file_count_within_limit_passes(k, slack):
  le_add_right(k, slack)

def Laws.oversized_file_rejected(max_bytes, extra):
  succ_add_not_le(max_bytes, extra)

def Laws.file_size_within_limit_passes(size, slack):
  le_add_right(size, slack)

def Laws.all_file_sizes_empty_passes(max_bytes):
  {==}

def Laws.all_file_sizes_enforces_head(h, t, max_bytes, e):
  bool_and_left_true(B.file_size_within(h, max_bytes), B.all_file_sizes_within(t, max_bytes), e)

def Laws.all_file_sizes_enforces_tail(h, t, max_bytes, e):
  bool_and_right_true(B.file_size_within(h, max_bytes), B.all_file_sizes_within(t, max_bytes), e)

def Laws.empty_zip_rejected(max_zip):
  {==}

def Laws.zip_size_limit_enforced(z, max_zip, e):
  match z:
    case 0n:
      refute_empty({Nat.is_le(0n, max_zip) == True{} : Bool}, absurd_false_eq_true(e))
    case 1n+k:
      e

def Laws.zip_size_within_limit_passes(k, slack):
  le_add_right(k, slack)

def Laws.some_file_count_passes():
  (5n, {==})

def Laws.some_nonempty_file_sizes_pass():
  (12n, ([34n, 56n], {==}))

def Laws.some_zip_size_passes():
  (42n, {==})

def Laws.missing_manifest_rejected(has_name, has_description):
  {==}

def Laws.duplicate_manifest_rejected(k, has_name, has_description):
  {==}

def Laws.missing_manifest_name_rejected(count, has_description):
  match count:
    case 0n:
      {==}
    case 1n+p:
      match p:
        case 0n:
          {==}
        case 1n+k:
          {==}

def Laws.missing_manifest_description_rejected(count, has_name):
  match count:
    case 0n:
      {==}
    case 1n+p:
      match p:
        case 0n:
          match has_name:
            case False{}:
              {==}
            case True{}:
              {==}
        case 1n+k:
          {==}

def Laws.valid_manifest_passes():
  {==}

def Laws.absolute_path_rejected(has_traversal, has_hidden, has_duplicate):
  {==}

def Laws.traversal_path_rejected(has_abs, has_hidden, has_duplicate):
  match has_abs:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.hidden_path_rejected(has_abs, has_traversal, has_duplicate):
  match has_abs has_traversal:
    case False{} False{}:
      {==}
    case False{} True{}:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      {==}

def Laws.duplicate_path_rejected(has_abs, has_traversal, has_hidden):
  match has_abs has_traversal has_hidden:
    case False{} False{} False{}:
      {==}
    case False{} False{} True{}:
      {==}
    case False{} True{} False{}:
      {==}
    case False{} True{} True{}:
      {==}
    case True{} False{} False{}:
      {==}
    case True{} False{} True{}:
      {==}
    case True{} True{} False{}:
      {==}
    case True{} True{} True{}:
      {==}

def Laws.clean_paths_pass():
  {==}

def Laws.required_assets_iff_all_present(has_cli, has_helper, has_requirements):
  {==}

def Laws.valid_bundle_iff_all_pass(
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
):
  {==}
