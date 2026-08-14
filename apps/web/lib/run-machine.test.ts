import type {
  ApprovalRequiredAgentRunResult,
  CompletedAgentRunResult,
  FailedAgentRunResult,
  ProposedAction,
} from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import {
  initialRunState,
  runReducer,
  selectLatestResult,
  type RunState,
} from "@/lib/run-machine";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone B — AC15: the pure client run state machine.
 *
 * Milestone J — AC4: the state union is narrowed to the contract's members, so
 * `approval` carries `proposedActions` and `failed` carries a required `error`
 * with no casts.
 */

const recorded = roofingDemoRun.result;
if (recorded.status !== "completed") {
  throw new Error("fixture: the recorded run must be completed");
}
const output = recorded.output;

const usage = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  durationMs: 0,
};

const proposedActions: ProposedAction[] = [
  {
    id: "act-1",
    type: "send_sms",
    description: "Send the customer a follow-up SMS with the estimate link.",
    integration: "Twilio",
  },
  {
    id: "act-2",
    type: "change_crm_opportunity",
    description: "Move the JobNimbus opportunity to Estimate Sent.",
  },
];

const completedResult: CompletedAgentRunResult = {
  id: "run_fixture_completed",
  status: "completed",
  output,
  usage,
  trace: [],
};

const approvalResult: ApprovalRequiredAgentRunResult = {
  id: "run_fixture_approval",
  status: "approval_required",
  output,
  usage,
  trace: [],
  proposedActions,
};

const failedResult: FailedAgentRunResult = {
  id: "run_fixture_failed",
  status: "failed",
  usage,
  trace: [],
  error: {
    code: "ALL_MODELS_FAILED",
    message: "No configured model completed the run.",
  },
};

for (const fixture of [completedResult, approvalResult, failedResult]) {
  if (!AgentRunResultSchema.safeParse(fixture).success) {
    throw new Error("fixture: every run fixture must satisfy the contract");
  }
}

const nonRunningStates: readonly RunState[] = [
  { phase: "idle" },
  { phase: "completed", result: completedResult },
  { phase: "approval", result: approvalResult },
  {
    phase: "failed",
    result: failedResult,
    error: failedResult.error,
  },
];

describe("AC15: initial state", () => {
  it("AC15: the initial state is idle", () => {
    expect(initialRunState).toEqual({ phase: "idle" });
  });
});

describe("AC15: RUN_STARTED", () => {
  it("AC15: moves idle/completed/failed/approval to running", () => {
    for (const state of nonRunningStates) {
      expect(runReducer(state, { type: "RUN_STARTED" })).toEqual({
        phase: "running",
      });
    }
  });

  it("AC15: leaves running unchanged", () => {
    const running: RunState = { phase: "running" };
    expect(runReducer(running, { type: "RUN_STARTED" })).toBe(running);
  });
});

describe("AC15: RUN_RESOLVED from running", () => {
  it("AC15: a completed result moves to the completed phase", () => {
    expect(
      runReducer(
        { phase: "running" },
        { type: "RUN_RESOLVED", result: completedResult },
      ),
    ).toEqual({ phase: "completed", result: completedResult });
  });

  it("AC15: an approval_required result moves to the approval phase", () => {
    expect(
      runReducer(
        { phase: "running" },
        { type: "RUN_RESOLVED", result: approvalResult },
      ),
    ).toEqual({ phase: "approval", result: approvalResult });
  });

  it("AC15: a failed result moves to the failed phase carrying the result error", () => {
    expect(
      runReducer(
        { phase: "running" },
        { type: "RUN_RESOLVED", result: failedResult },
      ),
    ).toEqual({
      phase: "failed",
      result: failedResult,
      error: failedResult.error,
    });
  });

});

describe("AC15: RUN_ERRORED from running", () => {
  it("AC15: moves to failed with the error and no result", () => {
    const error = workbenchContent.errors.network;

    const next = runReducer({ phase: "running" }, { type: "RUN_ERRORED", error });

    expect(next).toEqual({ phase: "failed", error });
    expect(next).not.toHaveProperty("result");
  });
});

describe("AC15: resolutions from non-running phases are ignored", () => {
  it("AC15: RUN_RESOLVED from a non-running phase returns the input state", () => {
    for (const state of nonRunningStates) {
      expect(
        runReducer(state, { type: "RUN_RESOLVED", result: completedResult }),
      ).toBe(state);
    }
  });

  it("AC15: RUN_ERRORED from a non-running phase returns the input state", () => {
    for (const state of nonRunningStates) {
      expect(
        runReducer(state, {
          type: "RUN_ERRORED",
          error: workbenchContent.errors.network,
        }),
      ).toBe(state);
    }
  });
});

describe("AC15: the reducer does not mutate its input", () => {
  it("AC15: the input state object is unchanged after every transition", () => {
    const state: RunState = { phase: "running" };
    const snapshot = structuredClone(state);

    runReducer(state, { type: "RUN_STARTED" });
    runReducer(state, { type: "RUN_RESOLVED", result: completedResult });
    runReducer(state, {
      type: "RUN_ERRORED",
      error: workbenchContent.errors.network,
    });

    expect(state).toEqual(snapshot);
  });

  it("AC15: a completed state passed in is not mutated by a RUN_STARTED transition", () => {
    const state: RunState = { phase: "completed", result: completedResult };
    const snapshot = structuredClone(state);

    runReducer(state, { type: "RUN_STARTED" });

    expect(state).toEqual(snapshot);
  });
});

describe("AC15: selectLatestResult", () => {
  it("AC15: returns the carried result for completed, approval, and failed-with-result", () => {
    expect(
      selectLatestResult({ phase: "completed", result: completedResult }),
    ).toBe(completedResult);
    expect(
      selectLatestResult({ phase: "approval", result: approvalResult }),
    ).toBe(approvalResult);
    expect(
      selectLatestResult({
        phase: "failed",
        result: failedResult,
        error: failedResult.error,
      }),
    ).toBe(failedResult);
  });

  it("AC15: returns undefined for idle, running, and failed without a result", () => {
    expect(selectLatestResult({ phase: "idle" })).toBeUndefined();
    expect(selectLatestResult({ phase: "running" })).toBeUndefined();
    expect(
      selectLatestResult({
        phase: "failed",
        error: workbenchContent.errors.network,
      }),
    ).toBeUndefined();
  });
});

describe("J-AC4: the narrowed run state union", () => {
  it("J-AC4(a): the approval phase exposes proposedActions without a cast", () => {
    const next = runReducer(
      { phase: "running" },
      { type: "RUN_RESOLVED", result: approvalResult },
    );

    expect(next.phase).toBe("approval");
    if (next.phase !== "approval") return;

    expect(next.result.proposedActions).toEqual(proposedActions);
  });

  it("J-AC4(b): a failed result carries its contract error and stays selectable", () => {
    const next = runReducer(
      { phase: "running" },
      { type: "RUN_RESOLVED", result: failedResult },
    );

    expect(next.phase).toBe("failed");
    if (next.phase !== "failed") return;

    expect(next.error).toEqual(failedResult.error);
    expect(selectLatestResult(next)?.id).toBe(failedResult.id);
  });
});
