import Base

type ListingStatus is Data:
  ForSale{}
  Pending{}
  Sold{}
  OffMarket{}

type InspectDispatch is Data:
  DirectId{}
  SearchFallback{}

def resolve_listing_status(raw: ListingStatus, is_pending: Bool, is_contingent: Bool) -> ListingStatus:
  match is_pending is_contingent:
    case True{} _:
      Pending{}
    case False{} True{}:
      Pending{}
    case False{} False{}:
      raw

def dispatch_inspect_target(is_numeric_id: Bool, is_realtor_m_url: Bool) -> InspectDispatch:
  match is_numeric_id is_realtor_m_url:
    case True{} _:
      DirectId{}
    case False{} True{}:
      DirectId{}
    case False{} False{}:
      SearchFallback{}

def page_take_count(fetched: Nat, limit: Nat, page_len: Nat) -> Nat:
  Nat.min(Nat.sub(limit, fetched), page_len)

def nat_is_pos(n: Nat) -> Bool:
  match n:
    case 0n:
      False{}
    case 1n+p:
      True{}

def should_fetch_next_page(+fetched: Nat, total: Nat, limit: Nat, page_size: Nat, last_page_len: Nat) -> Bool:
  a b = Nat.is_lt(fetched, limit) Nat.is_lt(fetched, total)
  c d = nat_is_pos(page_size) nat_is_pos(last_page_len)
  a && b && c && d
