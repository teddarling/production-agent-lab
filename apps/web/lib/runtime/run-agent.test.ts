import { Cause, Effect, Exit, Option } from "effect";
import { describe, expect, it } from "vitest";

import {
  INVALID_REQUEST_MESSAGE,
  decodeAgentRunRequest,
} from "@/lib/runtime/run-agent";

/**
 * Milestone J — AC2: request decoding uses `AgentRunRequestSchema` from
 * `@repo/contracts`, so the contract's stricter semantics (trimmed non-empty
 * brief, `.strict()` keys, override pairing) are enforced at the boundary.
 */

const VALID_BODY = {
  brief: "Peak Ridge Roofing needs an intake workflow.",
  strategy: "balanced",
};

const failureOf = (body: unknown) => {
  const exit = Effect.runSyncExit(decodeAgentRunRequest(body));

  if (!Exit.isFailure(exit)) {
    throw new Error("Expected decodeAgentRunRequest to fail");
  }

  const failure = Cause.failureOption(exit.cause);

  if (Option.isNone(failure)) {
    throw new Error("Expected a typed InvalidRequestError in the error channel");
  }

  return failure.value;
};

describe("J-AC2: decodeAgentRunRequest", () => {
  it("J-AC2(a): succeeds for a minimal valid AgentRunRequest", async () => {
    const request = await Effect.runPromise(decodeAgentRunRequest(VALID_BODY));

    expect(request).toEqual(VALID_BODY);
  });

  it("J-AC2: the invalid-request message is the pinned string", () => {
    expect(INVALID_REQUEST_MESSAGE).toBe(
      "Request body is not a valid AgentRunRequest.",
    );
  });

  it("J-AC2(b): rejects a whitespace-only brief", () => {
    const error = failureOf({ brief: "   ", strategy: "balanced" });

    expect(error._tag).toBe("InvalidRequestError");
    expect(error.message).toBe(INVALID_REQUEST_MESSAGE);
    expect(error.details ?? []).not.toHaveLength(0);
  });

  it("J-AC2(c): rejects a modelOverride without a providerOverride", () => {
    const error = failureOf({
      brief: "x",
      strategy: "balanced",
      modelOverride: "gpt-5.1",
    });

    expect(error._tag).toBe("InvalidRequestError");
    expect(error.message).toBe(INVALID_REQUEST_MESSAGE);
    expect(error.details ?? []).not.toHaveLength(0);
  });

  it("J-AC2(d): rejects an otherwise valid body carrying an unknown key", () => {
    const error = failureOf({ ...VALID_BODY, unexpected: "nope" });

    expect(error._tag).toBe("InvalidRequestError");
    expect(error.message).toBe(INVALID_REQUEST_MESSAGE);
    expect(error.details ?? []).not.toHaveLength(0);
  });
});
