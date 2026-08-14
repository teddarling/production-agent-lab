import type {
  AgentRunRequest,
  AgentRunResult,
  CompletedAgentRunResult,
} from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import type { RunSolutionArchitect } from "@repo/mastra-runtime";
import { Cause, Effect, Exit, Option } from "effect";
import { describe, expect, it } from "vitest";

import { RuntimeError } from "@/lib/runtime/adapter";
import {
  LIVE_RUNTIME_FAILURE_MESSAGE,
  createLiveRuntimeAdapter,
} from "@/lib/runtime/live-adapter";

/**
 * Milestone J — AC10, AC11: the live runtime adapter.
 *
 * The real Mastra runner is never invoked here: every case injects a plain
 * async fake satisfying `RunSolutionArchitect`.
 */

const recorded = roofingDemoRun.result;
if (recorded.status !== "completed") {
  throw new Error("fixture: the recorded run must be completed");
}
const output = recorded.output;

const BRIEF = "Peak Ridge Roofing needs an AI-assisted intake workflow.";
const OPENAI_KEY = "sk-live-openai-secret-123";
const ANTHROPIC_KEY = "sk-live-anthropic-secret-456";

const request: AgentRunRequest = {
  brief: BRIEF,
  strategy: "balanced",
  credentials: {
    openai: OPENAI_KEY,
    anthropic: ANTHROPIC_KEY,
  },
};

const runnerResult: CompletedAgentRunResult = {
  id: "run-live-fake-1",
  status: "completed",
  output,
  usage: {
    inputTokens: 10,
    outputTokens: 5,
    totalTokens: 15,
    durationMs: 100,
  },
  trace: [],
};

describe("J-AC10: createLiveRuntimeAdapter delegates to the runner", () => {
  it("J-AC10: resolves the runner's AgentRunResult and calls it once with the untouched request", async () => {
    const calls: AgentRunRequest[] = [];
    const fake: RunSolutionArchitect = async (received) => {
      calls.push(received);
      return runnerResult;
    };

    const adapter = createLiveRuntimeAdapter(fake);
    const result: AgentRunResult = await Effect.runPromise(
      adapter.run(request),
    );

    expect(result).toBe(runnerResult);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBe(request);
    expect(calls[0]).toEqual({
      brief: BRIEF,
      strategy: "balanced",
      credentials: {
        openai: OPENAI_KEY,
        anthropic: ANTHROPIC_KEY,
      },
    });
  });
});

describe("J-AC11: the adapter failure channel is safe", () => {
  it("J-AC11: a rejecting runner fails with a RuntimeError carrying the fixed message", async () => {
    const fake: RunSolutionArchitect = async (received) => {
      throw new Error(`boom ${received.brief}`);
    };

    const adapter = createLiveRuntimeAdapter(fake);
    const exit = await Effect.runPromiseExit(adapter.run(request));

    expect(Exit.isFailure(exit)).toBe(true);
    if (!Exit.isFailure(exit)) return;

    const failure = Cause.failureOption(exit.cause);
    expect(Option.isSome(failure)).toBe(true);
    if (Option.isNone(failure)) return;

    const error = failure.value;
    expect(error).toBeInstanceOf(RuntimeError);
    expect(error._tag).toBe("RuntimeError");
    expect(error.message).toBe(LIVE_RUNTIME_FAILURE_MESSAGE);
    expect(LIVE_RUNTIME_FAILURE_MESSAGE).toBe(
      "The agent runtime failed unexpectedly.",
    );

    expect(error.message).not.toContain(BRIEF);
    expect(error.message).not.toContain(OPENAI_KEY);
    expect(error.message).not.toContain(ANTHROPIC_KEY);
  });
});
