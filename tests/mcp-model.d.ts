declare module "*/dist/mcp-model.mjs" {
  type BendValidationResult = {
    $: "Valid" | "InvalidArgs";
  };

  type BendToolOutcome = {
    $: "Ok" | "ErrInvalidArgs" | "ErrNotFound" | "ErrProvider" | "ErrUnknown";
  };

  type BendErrorCode = {
    $:
      | "NoError"
      | "CodeInvalidArgs"
      | "CodeNotFound"
      | "CodeProviderError"
      | "CodeUnknownError";
  };

  type BendToolReply = {
    $: "Reply";
    is_error: boolean;
    code: BendErrorCode;
  };

  const model: {
    validate_scout_args(
      hasLocation: boolean,
      hasWork: boolean,
      hasMaxDistance: boolean
    ): BendValidationResult;
    validate_inspect_args(hasIdOrUrl: boolean): BendValidationResult;
    compute_fetch_limit(limit: number): number;
    map_tool_outcome(outcome: BendToolOutcome): BendToolReply;
  };
  export default model;
}
