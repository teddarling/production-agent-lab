/**
 * The seam between the web app and the agent runtime.
 *
 * The real Mastra runtime implements this interface later; v0.1 ships a stub.
 * A run that executes and fails is NOT an error-channel value — it is an
 * `AgentRunResult` with `status: "failed"`, exactly as the frozen contract
 * models it. The error channel is reserved for adapter malfunctions.
 */
import { Data, type Effect } from "effect";

import type { AgentRunRequest, AgentRunResult } from "@repo/contracts";

/** Unexpected adapter failure (maps to HTTP 500). */
export class RuntimeError extends Data.TaggedError("RuntimeError")<{
  message: string;
}> {}

export interface RuntimeAdapter {
  readonly run: (
    request: AgentRunRequest,
  ) => Effect.Effect<AgentRunResult, RuntimeError>;
}
