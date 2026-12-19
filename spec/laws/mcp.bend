import Base

type ValidationResult is Data:
  Valid{}
  InvalidArgs{}

type ToolOutcome is Data:
  Ok{}
  ErrInvalidArgs{}
  ErrNotFound{}
  ErrProvider{}
  ErrUnknown{}

type ErrorCode is Data:
  NoError{}
  CodeInvalidArgs{}
  CodeNotFound{}
  CodeProviderError{}
  CodeUnknownError{}

type ToolReply is Data:
  Reply{is_error: Bool, code: ErrorCode}

def validate_scout_args(has_location: Bool, has_work: Bool, has_max_distance: Bool) -> ValidationResult:
  match has_location has_work has_max_distance:
    case False{} False{} _:
      InvalidArgs{}
    case _ False{} True{}:
      InvalidArgs{}
    case True{} False{} False{}:
      Valid{}
    case _ True{} _:
      Valid{}

def validate_inspect_args(has_id_or_url: Bool) -> ValidationResult:
  match has_id_or_url:
    case False{}:
      InvalidArgs{}
    case True{}:
      Valid{}

def compute_fetch_limit(limit: Nat) -> Nat:
  Nat.max(Nat.mul(limit, 5n), 100n)

def map_tool_outcome(outcome: ToolOutcome) -> ToolReply:
  match outcome:
    case Ok{}:
      Reply{False{}, NoError{}}
    case ErrInvalidArgs{}:
      Reply{True{}, CodeInvalidArgs{}}
    case ErrNotFound{}:
      Reply{True{}, CodeNotFound{}}
    case ErrProvider{}:
      Reply{True{}, CodeProviderError{}}
    case ErrUnknown{}:
      Reply{True{}, CodeUnknownError{}}

def reply_is_error(r: ToolReply) -> Bool:
  match r:
    case Reply{is_error, _}:
      is_error

def reply_code(r: ToolReply) -> ErrorCode:
  match r:
    case Reply{_, code}:
      code

def outcome_is_failure(outcome: ToolOutcome) -> Bool:
  match outcome:
    case Ok{}:
      False{}
    case _:
      True{}
