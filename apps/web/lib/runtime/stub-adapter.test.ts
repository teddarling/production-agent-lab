import type { AgentRunRequest } from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import {
  RUNTIME_NOT_INTEGRATED_CODE,
  RUNTIME_NOT_INTEGRATED_MESSAGE,
  stubRuntimeAdapter,
} from "@/lib/runtime/stub-adapter";

/**
 * Milestone B — AC16: the stub runtime adapter, kept as a test double now that
 * the live adapter owns the route. Its behavior is unchanged.
 */

const request: AgentRunRequest = {
  brief: "Peak Ridge Roofing needs an AI-assisted intake workflow.",
  strategy: "balanced",
};

describe("AC16: stubRuntimeAdapter", () => {
  it("AC16: the exported code constant is runtime_not_integrated", () => {
    expect(RUNTIME_NOT_INTEGRATED_CODE).toBe("runtime_not_integrated");
    expect(typeof RUNTIME_NOT_INTEGRATED_MESSAGE).toBe("string");
    expect(RUNTIME_NOT_INTEGRATED_MESSAGE.length).toBeGreaterThan(0);
  });

  it("AC16: resolves a contract-valid failed AgentRunResult", async () => {
    const result = await Effect.runPromise(stubRuntimeAdapter.run(request));

    expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
    expect(result.status).toBe("failed");
    expect(result.id.startsWith("run_")).toBe(true);
  });

  it("AC16: reports all-zero usage", async () => {
    const result = await Effect.runPromise(stubRuntimeAdapter.run(request));

    expect(result.usage).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: 0,
    });
  });

  it("AC16: emits exactly two trace events, run.started then run.failed", async () => {
    const result = await Effect.runPromise(stubRuntimeAdapter.run(request));

    expect(result.trace).toHaveLength(2);
    expect(result.trace[0]?.type).toBe("run.started");
    expect(result.trace[0]?.label).toBe("Run accepted");
    expect(result.trace[1]?.type).toBe("run.failed");
    expect(result.trace[1]?.label).toBe(
      "Run failed: agent runtime not integrated",
    );
  });

  it("AC16: carries the pinned runtime_not_integrated error", async () => {
    const result = await Effect.runPromise(stubRuntimeAdapter.run(request));

    if (result.status !== "failed") {
      throw new Error("the stub adapter must resolve a failed result");
    }

    expect(result.error).toEqual({
      code: RUNTIME_NOT_INTEGRATED_CODE,
      message: RUNTIME_NOT_INTEGRATED_MESSAGE,
    });
  });
});
