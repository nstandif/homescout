import Base
import ./laws/scouting.bend as S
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
