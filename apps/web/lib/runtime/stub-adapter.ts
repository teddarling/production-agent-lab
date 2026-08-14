/**
 * A `RuntimeAdapter` test double.
 *
 * The live adapter owns the route now; this one stays as the deterministic
 * stand-in for exercising the run pipeline without a runtime: the caller
 * receives a well-formed failed `AgentRunResult` rather than an ad-hoc error,
 * and it never reads, echoes, or records the brief or the request credentials.
 */
import { Effect } from "effect";

import type { AgentRunResult, TraceEvent } from "@repo/contracts";

import type { RuntimeAdapter } from "@/lib/runtime/adapter";

export const RUNTIME_NOT_INTEGRATED_CODE = "runtime_not_integrated";
export const RUNTIME_NOT_INTEGRATED_MESSAGE =
  "The agent runtime is not integrated yet. Requests are validated end to end, but this build ships a stub adapter that cannot execute live runs.";

const eventId = (): string => `evt_${crypto.randomUUID()}`;

export const stubRuntimeAdapter: RuntimeAdapter = {
  run: (request) =>
    Effect.sync((): AgentRunResult => {
      const timestamp = new Date().toISOString();

      const trace: TraceEvent[] = [
        {
          id: eventId(),
          timestamp,
          type: "run.started",
          label: "Run accepted",
          data: { strategy: request.strategy },
        },
        {
          id: eventId(),
          timestamp,
          type: "run.failed",
          label: "Run failed: agent runtime not integrated",
          durationMs: 0,
          data: { code: RUNTIME_NOT_INTEGRATED_CODE },
        },
      ];

      return {
        id: `run_${crypto.randomUUID()}`,
        status: "failed",
        usage: {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          durationMs: 0,
        },
        trace,
        error: {
          code: RUNTIME_NOT_INTEGRATED_CODE,
          message: RUNTIME_NOT_INTEGRATED_MESSAGE,
        },
      };
    }),
};
