import Base
import ./scouting.bend as S

def resolve_price(for_sale: Bool, list_price: Nat, avm: Nat) -> Maybe<&2, Nat>:
  S.resolve_price(for_sale, list_price, avm)

def passes_price(for_sale: Bool, list_price: Nat, avm: Nat, has_min: Bool, min_p: Nat, has_max: Bool, max_p: Nat) -> Bool:
  S.passes_price(for_sale, list_price, avm, has_min, min_p, has_max, max_p)

def passes_sqft(sqft: Nat, has_min: Bool, min_s: Nat, has_max: Bool, max_s: Nat) -> Bool:
  S.passes_sqft(sqft, has_min, min_s, has_max, max_s)

def passes_distance(dist: Nat, has_max: Bool, max_dist: Nat) -> Bool:
  S.passes_distance(dist, has_max, max_dist)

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
  S.matches_criteria(for_sale, list_price, avm, has_min_p, min_p, has_max_p, max_p, sqft, has_min_s, min_s, has_max_s, max_s, dist, has_max_d, max_d)

def take_n(xs: List<&2, Nat>, limit: Nat) -> List<&2, Nat>:
  S.take_n(xs, limit)

def main() -> IO(Unit):
  do IO<Unit>:
    _ : List<&1, String> <- IO.args
    IO.print("scouting-model")
