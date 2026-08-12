/**
 * Pure client-side run state machine.
 *
 * No React, no IO: a total reducer over a discriminated union, so the run
 * lifecycle is testable in isolation and cannot reach an undefined state.
 */
import type { AgentRunResult } from "@repo/contracts";

import { workbenchContent } from "@/lib/workbench-content";

export interface RunFailure {
  code: string;
  message: string;
}

export type RunState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "completed"; result: AgentRunResult }
  | { phase: "approval"; result: AgentRunResult }
  | { phase: "failed"; result?: AgentRunResult; error: RunFailure };

export type RunAction =
  | { type: "RUN_STARTED" }
  | { type: "RUN_RESOLVED"; result: AgentRunResult }
  | { type: "RUN_ERRORED"; error: RunFailure };

export const initialRunState: RunState = { phase: "idle" };

const resolveRun = (result: AgentRunResult): RunState => {
  switch (result.status) {
    case "completed":
      return { phase: "completed", result };
    case "approval_required":
      return { phase: "approval", result };
    case "failed":
      return {
        phase: "failed",
        result,
        error: result.error ?? workbenchContent.errors.unknown,
      };
  }
};

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case "RUN_STARTED":
      return state.phase === "running" ? state : { phase: "running" };
    case "RUN_RESOLVED":
      return state.phase === "running" ? resolveRun(action.result) : state;
    case "RUN_ERRORED":
      return state.phase === "running"
        ? { phase: "failed", error: action.error }
        : state;
  }
}

/** The most recent AgentRunResult carried by the state, if any. */
export function selectLatestResult(
  state: RunState,
): AgentRunResult | undefined {
  switch (state.phase) {
    case "completed":
    case "approval":
      return state.result;
    case "failed":
      return state.result;
    case "idle":
    case "running":
      return undefined;
  }
}
