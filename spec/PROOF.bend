import Base
import ./laws/scouting.bend as S
import ./laws/bundler.bend as B
import ./laws/realtor.bend as R
import ./laws/mcp.bend as M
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

def Laws.required_assets_iff_cli_present(has_cli):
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
  has_cli
):
  {==}

def bool_and_false_right(a: Bool) -> {a && False{} == False{} : Bool}:
  match a:
    case False{}:
      {==}
    case True{}:
      {==}

def min_le_left(+a: Nat, b: Nat) -> {Nat.is_le(Nat.min(a, b), a) == True{} : Bool}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      min_le_left(ap, bp)

def add_min_le_right(fetched: Nat, limit: Nat, page_len: Nat, e: {Nat.is_le(fetched, limit) == True{} : Bool}) -> {Nat.is_le(Nat.add(fetched, Nat.min(Nat.sub(limit, fetched), page_len)), limit) == True{} : Bool}:
  match fetched limit:
    case 0n 0n:
      {==}
    case 0n 1n+lp:
      min_le_left(1n+lp, page_len)
    case 1n+fp 0n:
      refute_empty({Nat.is_le(Nat.add(1n+fp, Nat.min(0n, page_len)), 0n) == True{} : Bool}, absurd_false_eq_true(e))
    case 1n+fp 1n+lp:
      add_min_le_right(fp, lp, page_len, e)

def min_le_right(a: Nat, +b: Nat) -> {Nat.is_le(Nat.min(a, b), b) == True{} : Bool}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      min_le_right(ap, bp)

def sub_add_left(+a: Nat, b: Nat) -> {Nat.sub(Nat.add(a, b), a) == b : Nat}:
  match a:
    case 0n:
      match b:
        case 0n:
          {==}
        case 1n+bp:
          {==}
    case 1n+ap:
      sub_add_left(ap, b)

def congr_succ(-x: Nat, -y: Nat, e: {x == y : Nat}) -> {1n+x == 1n+y : Nat}:
  %e : {1n+x == 1n+_ : Nat}
  {==}

def min_add_self_right(+a: Nat, b: Nat) -> {Nat.min(Nat.add(a, b), a) == a : Nat}:
  match a:
    case 0n:
      match b:
        case 0n:
          {==}
        case 1n+bp:
          {==}
    case 1n+ap:
      congr_succ(Nat.min(Nat.add(ap, b), ap), ap, min_add_self_right(ap, b))

def min_self_add_right(+a: Nat, b: Nat) -> {Nat.min(a, Nat.add(a, b)) == a : Nat}:
  match a:
    case 0n:
      match b:
        case 0n:
          {==}
        case 1n+bp:
          {==}
    case 1n+ap:
      congr_succ(Nat.min(ap, Nat.add(ap, b)), ap, min_self_add_right(ap, b))

def lt_add_self_false(a: Nat, extra: Nat) -> {Nat.is_lt(Nat.add(a, extra), a) == False{} : Bool}:
  match a:
    case 0n:
      match extra:
        case 0n:
          {==}
        case 1n+e:
          {==}
    case 1n+ap:
      lt_add_self_false(ap, extra)

def lt_self_add_succ_true(a: Nat, slack: Nat) -> {Nat.is_lt(a, Nat.add(1n+a, slack)) == True{} : Bool}:
  match a:
    case 0n:
      {==}
    case 1n+ap:
      lt_self_add_succ_true(ap, slack)

def sym_nat(x: Nat, y: Nat, eq: {x == y : Nat}) -> {y == x : Nat}:
  %eq : {_ == x : Nat}
  {==}

def sym_bool(-x: Bool, -y: Bool, eq: {x == y : Bool}) -> {y == x : Bool}:
  %eq : {_ == x : Bool}
  {==}

def subst_min_left(
  x: Nat,
  y: Nat,
  eq: {x == y : Nat},
  +b: Nat,
  h: {Nat.min(y, b) == b : Nat}
) -> {Nat.min(x, b) == b : Nat}:
  %sym_nat(x, y, eq) : {Nat.min(_, b) == b : Nat}
  h

def subst_min_left_eq(
  x: Nat,
  y: Nat,
  eq: {x == y : Nat},
  b: Nat,
  h: {Nat.min(y, b) == y : Nat}
) -> {Nat.min(x, b) == y : Nat}:
  %sym_nat(x, y, eq) : {Nat.min(_, b) == y : Nat}
  h

def subst_bool_eq_false(
  x: Bool,
  y: Bool,
  eq: {x == y : Bool},
  h: {y == False{} : Bool}
) -> {x == False{} : Bool}:
  %sym_bool(x, y, eq) : {_ == False{} : Bool}
  h

def Laws.pending_flag_overrides_status(raw, is_contingent):
  {==}

def Laws.contingent_flag_overrides_status(raw, is_pending):
  match is_pending:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.unflagged_preserves_status(raw):
  {==}

def Laws.direct_id_dispatches_to_home_details(is_realtor_m_url):
  {==}

def Laws.realtor_url_dispatches_to_home_details(is_numeric_id):
  match is_numeric_id:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.other_input_dispatches_to_search():
  {==}

def Laws.page_take_respects_limit(fetched, limit, page_len, e):
  add_min_le_right(fetched, limit, page_len, e)

def Laws.some_page_take_within_limit():
  (20n, (100n, {==}))

def Laws.page_take_respects_page_len(fetched, limit, page_len):
  min_le_right(Nat.sub(limit, fetched), page_len)

def min_sub_zero_add_self_right(+a: Nat, b: Nat) -> {Nat.min(Nat.sub(Nat.add(a, b), 0n), a) == a : Nat}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      min_add_self_right(1n+ap, 0n)
    case 1n+ap 1n+bp:
      min_add_self_right(1n+ap, 1n+bp)

def min_sub_zero_self_add_right(+a: Nat, b: Nat) -> {Nat.min(Nat.sub(a, 0n), Nat.add(a, b)) == a : Nat}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      min_self_add_right(1n+ap, 0n)
    case 1n+ap 1n+bp:
      min_self_add_right(1n+ap, 1n+bp)

def Laws.page_take_exact_when_page_fits(fetched, page_len, slack):
  match fetched:
    case 0n:
      min_sub_zero_add_self_right(page_len, slack)
    case 1n+fp:
      Laws.page_take_exact_when_page_fits(fp, page_len, slack)

def Laws.page_take_fills_remaining_when_page_exceeds(fetched, remaining, extra):
  match fetched:
    case 0n:
      min_sub_zero_self_add_right(remaining, extra)
    case 1n+fp:
      Laws.page_take_fills_remaining_when_page_exceeds(fp, remaining, extra)

def Laws.stop_paging_at_or_past_limit(limit, extra, total, page_size, last_page_len):
  eq_lt = lt_add_self_false(limit, extra)
  %sym_bool(Nat.is_lt(Nat.add(limit, extra), limit), False{}, eq_lt) : {(_ && Nat.is_lt(Nat.add(limit, extra), total) && R.nat_is_pos(page_size) && R.nat_is_pos(last_page_len)) == False{} : Bool}
  {==}

def and_false_2(a: Bool, c: Bool, d: Bool) -> {(a && False{} && c && d) == False{} : Bool}:
  match a:
    case False{}:
      {==}
    case True{}:
      {==}

def and_false_3(a: Bool, b: Bool, d: Bool) -> {(a && b && False{} && d) == False{} : Bool}:
  match a b:
    case False{} _:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      {==}

def Laws.stop_paging_at_or_past_total(total, extra, limit, page_size, last_page_len):
  match total:
    case 0n:
      match extra:
        case 0n:
          and_false_2(Nat.is_lt(0n, limit), R.nat_is_pos(page_size), R.nat_is_pos(last_page_len))
        case 1n+ep:
          and_false_2(Nat.is_lt(1n+ep, limit), R.nat_is_pos(page_size), R.nat_is_pos(last_page_len))
    case 1n+tp:
      match limit:
        case 0n:
          {==}
        case 1n+lp:
          Laws.stop_paging_at_or_past_total(tp, extra, lp, page_size, last_page_len)

def Laws.stop_paging_on_empty_page(fetched, total, limit, page_size):
  match fetched total limit:
    case 0n 0n 0n:
      {==}
    case 0n 0n 1n+lp:
      {==}
    case 0n 1n+tp 0n:
      {==}
    case 0n 1n+tp 1n+lp:
      bool_and_false_right(R.nat_is_pos(page_size))
    case 1n+fp 0n 0n:
      {==}
    case 1n+fp 0n 1n+lp:
      and_false_2(Nat.is_lt(fp, lp), R.nat_is_pos(page_size), False{})
    case 1n+fp 1n+tp 0n:
      {==}
    case 1n+fp 1n+tp 1n+lp:
      Laws.stop_paging_on_empty_page(fp, tp, lp, page_size)

def Laws.stop_paging_on_zero_page_size(fetched, total, limit, last_page_len):
  match fetched total limit:
    case 0n 0n 0n:
      {==}
    case 0n 0n 1n+lp:
      {==}
    case 0n 1n+tp 0n:
      {==}
    case 0n 1n+tp 1n+lp:
      {==}
    case 1n+fp 0n 0n:
      {==}
    case 1n+fp 0n 1n+lp:
      and_false_2(Nat.is_lt(fp, lp), False{}, R.nat_is_pos(last_page_len))
    case 1n+fp 1n+tp 0n:
      {==}
    case 1n+fp 1n+tp 1n+lp:
      Laws.stop_paging_on_zero_page_size(fp, tp, lp, last_page_len)

def Laws.continue_paging_when_more_needed(fetched, total_slack, limit_slack, ps, lpl):
  eq_limit = lt_self_add_succ_true(fetched, limit_slack)
  eq_total = lt_self_add_succ_true(fetched, total_slack)
  %sym_bool(Nat.is_lt(fetched, Nat.add(1n+fetched, limit_slack)), True{}, eq_limit) : {(_ && Nat.is_lt(fetched, Nat.add(1n+fetched, total_slack)) && True{} && True{}) == True{} : Bool}
  %sym_bool(Nat.is_lt(fetched, Nat.add(1n+fetched, total_slack)), True{}, eq_total) : {(True{} && _ && True{} && True{}) == True{} : Bool}
  {==}

def Laws.scout_missing_location_and_work_rejected(has_max_distance):
  match has_max_distance:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.scout_max_distance_without_work_rejected(has_location):
  match has_location:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.scout_with_work_passes(has_location, has_max_distance):
  match has_location has_max_distance:
    case False{} False{}:
      {==}
    case False{} True{}:
      {==}
    case True{} False{}:
      {==}
    case True{} True{}:
      {==}

def Laws.scout_with_location_no_distance_passes(has_work):
  match has_work:
    case False{}:
      {==}
    case True{}:
      {==}

def Laws.inspect_missing_target_rejected():
  {==}

def Laws.inspect_with_target_passes():
  {==}

def is_le_refl(+n: Nat) -> {Nat.is_le(n, n) == True{} : Bool}:
  match n:
    case 0n:
      {==}
    case 1n+p:
      is_le_refl(p)

def is_le_max_right(+a: Nat, +b: Nat) -> {Nat.is_le(b, Nat.max(a, b)) == True{} : Bool}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      is_le_refl(bp)
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      is_le_max_right(ap, bp)

def is_le_max_left(+a: Nat, +b: Nat) -> {Nat.is_le(a, Nat.max(a, b)) == True{} : Bool}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      is_le_refl(ap)
    case 1n+ap 1n+bp:
      is_le_max_left(ap, bp)

def max_eq_right(+a: Nat, +b: Nat, e: {Nat.is_le(a, b) == True{} : Bool}) -> {Nat.max(a, b) == b : Nat}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      {==}
    case 1n+ap 0n:
      refute_empty({1n+ap == 0n : Nat}, absurd_false_eq_true(e))
    case 1n+ap 1n+bp:
      congr_succ(Nat.max(ap, bp), bp, max_eq_right(ap, bp, e))

def max_eq_left(+a: Nat, +b: Nat, e: {Nat.is_le(b, a) == True{} : Bool}) -> {Nat.max(a, b) == a : Nat}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+bp:
      refute_empty({1n+bp == 0n : Nat}, absurd_false_eq_true(e))
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      congr_succ(Nat.max(ap, bp), ap, max_eq_left(ap, bp, e))

def Laws.fetch_limit_at_least_floor(limit):
  is_le_max_right(Nat.mul(limit, 5n), 100n)

def Laws.fetch_limit_at_least_scaled_limit(limit):
  is_le_max_left(Nat.mul(limit, 5n), 100n)

def Laws.fetch_limit_is_floor_when_scaled_small(limit, e):
  max_eq_right(Nat.mul(limit, 5n), 100n, e)

def Laws.some_limit_uses_floor():
  (10n, {==})

def Laws.fetch_limit_is_scaled_when_above_floor(limit, e):
  max_eq_left(Nat.mul(limit, 5n), 100n, e)

def Laws.some_limit_above_floor():
  (30n, {==})

def Laws.tool_success_is_not_error():
  {==}

def Laws.tool_failure_sets_is_error(outcome, e):
  match outcome:
    case M.Ok{}:
      refute_empty({False{} == True{} : Bool}, absurd_false_eq_true(e))
    case M.ErrInvalidArgs{}:
      {==}
    case M.ErrNotFound{}:
      {==}
    case M.ErrProvider{}:
      {==}
    case M.ErrUnknown{}:
      {==}

def Laws.some_tool_failure():
  (M.ErrNotFound{}, {==})

def Laws.tool_invalid_args_code_preserved():
  {==}

def Laws.tool_not_found_code_preserved():
  {==}

def Laws.tool_provider_error_code_preserved():
  {==}

def Laws.tool_unknown_error_code_preserved():
  {==}
