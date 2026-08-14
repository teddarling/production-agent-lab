/**
 * Client boundary for executing a run.
 *
 * A plain async function by design: the React tree stays idiomatic React and
 * Effect is reserved for the server-side boundary. `executeRun` never throws —
 * every outcome is a `RunCompletion` action for the run state machine.
 */
import type { AgentRunRequest, AgentRunResult } from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";

import { apiErrorEnvelopeSchema } from "@/lib/api-error";
import type { RunFailure } from "@/lib/run-machine";
import { workbenchContent } from "@/lib/workbench-content";

export type RunCompletion =
  | { type: "RUN_RESOLVED"; result: AgentRunResult }
  | { type: "RUN_ERRORED"; error: RunFailure };

const RUN_ENDPOINT = "/api/agent/run";

const errored = (error: RunFailure): RunCompletion => ({
  type: "RUN_ERRORED",
  error,
});

export async function executeRun(
  request: AgentRunRequest,
): Promise<RunCompletion> {
  try {
    const response = await globalThis.fetch(RUN_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });

    const body: unknown = await response.json();

    if (response.ok) {
      const parsed = AgentRunResultSchema.safeParse(body);
      return parsed.success
        ? { type: "RUN_RESOLVED", result: parsed.data }
        : errored(workbenchContent.errors.invalidResponse);
    }

    const envelope = apiErrorEnvelopeSchema.safeParse(body);
    return envelope.success
      ? errored({
          code: envelope.data.error.code,
          message: envelope.data.error.message,
        })
      : errored(workbenchContent.errors.invalidResponse);
  } catch {
    return errored(workbenchContent.errors.network);
  }
}
