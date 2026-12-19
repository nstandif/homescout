import Base
import ./realtor.bend as R

def resolve_listing_status(raw: R.ListingStatus, is_pending: Bool, is_contingent: Bool) -> R.ListingStatus:
  R.resolve_listing_status(raw, is_pending, is_contingent)

def dispatch_inspect_target(is_numeric_id: Bool, is_realtor_m_url: Bool) -> R.InspectDispatch:
  R.dispatch_inspect_target(is_numeric_id, is_realtor_m_url)

def page_take_count(fetched: Nat, limit: Nat, page_len: Nat) -> Nat:
  R.page_take_count(fetched, limit, page_len)

def should_fetch_next_page(+fetched: Nat, total: Nat, limit: Nat, page_size: Nat, last_page_len: Nat) -> Bool:
  R.should_fetch_next_page(fetched, total, limit, page_size, last_page_len)

def main() -> IO(Unit):
  do IO<Unit>:
    _ : List<&1, String> <- IO.args
    IO.print("realtor-model")
