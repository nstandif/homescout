import Base

def resolve_price(for_sale: Bool, list_price: Nat, avm: Nat) -> Maybe<&2, Nat>:
  match for_sale:
    case True{}:
      match list_price:
        case 0n:
          match avm:
            case 0n:
              None{}
            case 1n+a:
              Some{1n+a}
        case 1n+p:
          Some{1n+p}
    case False{}:
      match avm:
        case 0n:
          None{}
        case 1n+a:
          Some{1n+a}

def check_min(val: Nat, has_min: Bool, min_v: Nat) -> Bool:
  match has_min:
    case False{}:
      True{}
    case True{}:
      Nat.is_le(min_v, val)

def check_max(val: Nat, has_max: Bool, max_v: Nat) -> Bool:
  match has_max:
    case False{}:
      True{}
    case True{}:
      Nat.is_le(val, max_v)

def in_range(+val: Nat, has_min: Bool, min_v: Nat, has_max: Bool, max_v: Nat) -> Bool:
  check_min(val, has_min, min_v) && check_max(val, has_max, max_v)

def passes_price_opt(price_opt: Maybe<&2, Nat>, has_min: Bool, min_p: Nat, has_max: Bool, max_p: Nat) -> Bool:
  match price_opt:
    case None{}:
      False{}
    case Some{p}:
      in_range(p, has_min, min_p, has_max, max_p)

def passes_price(for_sale: Bool, list_price: Nat, avm: Nat, has_min: Bool, min_p: Nat, has_max: Bool, max_p: Nat) -> Bool:
  match has_min has_max:
    case False{} False{}:
      True{}
    case False{} True{}:
      passes_price_opt(resolve_price(for_sale, list_price, avm), False{}, min_p, True{}, max_p)
    case True{} False{}:
      passes_price_opt(resolve_price(for_sale, list_price, avm), True{}, min_p, False{}, max_p)
    case True{} True{}:
      passes_price_opt(resolve_price(for_sale, list_price, avm), True{}, min_p, True{}, max_p)

def passes_sqft(sqft: Nat, has_min: Bool, min_s: Nat, has_max: Bool, max_s: Nat) -> Bool:
  match sqft has_min has_max:
    case _ False{} False{}:
      True{}
    case 0n False{} True{}:
      False{}
    case 0n True{} False{}:
      False{}
    case 0n True{} True{}:
      False{}
    case 1n+s False{} True{}:
      in_range(1n+s, False{}, min_s, True{}, max_s)
    case 1n+s True{} False{}:
      in_range(1n+s, True{}, min_s, False{}, max_s)
    case 1n+s True{} True{}:
      in_range(1n+s, True{}, min_s, True{}, max_s)

def passes_distance(dist: Nat, has_max: Bool, max_dist: Nat) -> Bool:
  match has_max:
    case False{}:
      True{}
    case True{}:
      Nat.is_le(dist, max_dist)

def matches_criteria(
  for_sale: Bool,
  list_price: Nat,
  avm: Nat,
  has_min_p: Bool,
  min_p: Nat,
  has_max_p: Bool,
  max_p: Nat,
  sqft: Nat,
  has_min_s: Bool,
  min_s: Nat,
  has_max_s: Bool,
  max_s: Nat,
  dist: Nat,
  has_max_d: Bool,
  max_d: Nat
) -> Bool:
  ok_p = passes_price(for_sale, list_price, avm, has_min_p, min_p, has_max_p, max_p)
  ok_s = passes_sqft(sqft, has_min_s, min_s, has_max_s, max_s)
  ok_d = passes_distance(dist, has_max_d, max_d)
  ok_p && ok_s && ok_d

def take_n(xs: List<&2, Nat>, limit: Nat) -> List<&2, Nat>:
  match xs limit:
    case _ 0n:
      []
    case Nil{} 1n+k:
      []
    case Con{h, t} 1n+k:
      h <> take_n(t, k)
