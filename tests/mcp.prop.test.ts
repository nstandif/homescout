/// <reference path="./mcp-model.d.ts" />
import { describe, expect, it } from "bun:test";
import fc from "fast-check";
import {
  checkInspectArgs,
  checkScoutArgs,
  computeFetchLimit,
  mapToolOutcome,
  type ToolErrorCode,
  type ToolOutcome,
} from "../src/core/scout";
import model from "../dist/mcp-model.mjs";

const TS_TO_BEND_OUTCOME: Record<
  ToolOutcome,
  "Ok" | "ErrInvalidArgs" | "ErrNotFound" | "ErrProvider" | "ErrUnknown"
> = {
  ok: "Ok",
  invalid_args: "ErrInvalidArgs",
  not_found: "ErrNotFound",
  provider_error: "ErrProvider",
  unknown_error: "ErrUnknown",
};

const BEND_CODE_TO_TS: Record<string, ToolErrorCode | null> = {
  NoError: null,
  CodeInvalidArgs: "INVALID_ARGS",
  CodeNotFound: "NOT_FOUND",
  CodeProviderError: "PROVIDER_ERROR",
  CodeUnknownError: "UNKNOWN_ERROR",
};

describe("differential property tests vs compiled MCP Bend model", () => {
  it("checkScoutArgs matches Bend validate_scout_args", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), fc.boolean(), (hasLoc, hasWork, hasDist) => {
        const tsRes = checkScoutArgs(hasLoc, hasWork, hasDist);
        const bendRes = model.validate_scout_args(hasLoc, hasWork, hasDist);
        expect(tsRes === "valid").toBe(bendRes.$ === "Valid");
        expect(tsRes === "invalid_args").toBe(bendRes.$ === "InvalidArgs");
      })
    );
  });

  it("checkInspectArgs matches Bend validate_inspect_args", () => {
    fc.assert(
      fc.property(fc.boolean(), (hasIdOrUrl) => {
        const tsRes = checkInspectArgs(hasIdOrUrl);
        const bendRes = model.validate_inspect_args(hasIdOrUrl);
        expect(tsRes === "valid").toBe(bendRes.$ === "Valid");
        expect(tsRes === "invalid_args").toBe(bendRes.$ === "InvalidArgs");
      })
    );
  });

  it("computeFetchLimit matches Bend compute_fetch_limit", () => {
    fc.assert(
      fc.property(fc.nat({ max: 200 }), (limit) => {
        const tsVal = computeFetchLimit(limit);
        const bendVal = Number(model.compute_fetch_limit(limit));
        expect(tsVal).toBe(bendVal);
      })
    );
  });

  it("mapToolOutcome matches Bend map_tool_outcome", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<ToolOutcome>(
          "ok",
          "invalid_args",
          "not_found",
          "provider_error",
          "unknown_error"
        ),
        (outcome) => {
          const tsReply = mapToolOutcome(outcome);
          const bendReply = model.map_tool_outcome({ $: TS_TO_BEND_OUTCOME[outcome] });
          expect(tsReply.isError).toBe(Boolean(bendReply.is_error));
          expect(tsReply.code).toBe(BEND_CODE_TO_TS[bendReply.code.$]);
        }
      )
    );
  });
});
