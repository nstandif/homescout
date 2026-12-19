import Base
import ./mcp.bend as M

def validate_scout_args(has_location: Bool, has_work: Bool, has_max_distance: Bool) -> M.ValidationResult:
  M.validate_scout_args(has_location, has_work, has_max_distance)

def validate_inspect_args(has_id_or_url: Bool) -> M.ValidationResult:
  M.validate_inspect_args(has_id_or_url)

def compute_fetch_limit(limit: Nat) -> Nat:
  M.compute_fetch_limit(limit)

def map_tool_outcome(outcome: M.ToolOutcome) -> M.ToolReply:
  M.map_tool_outcome(outcome)

def main() -> IO(Unit):
  do IO<Unit>:
    _ : List<&1, String> <- IO.args
    IO.print("mcp-model")
