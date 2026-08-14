/**
 * The live runtime adapter: the Mastra solution-architect runner behind the
 * `RuntimeAdapter` seam.
 *
 * A run that executes and fails comes back as an `AgentRunResult` with
 * `status: "failed"` — the error channel is reserved for a runner malfunction,
 * and it carries a fixed message so no brief or credential can reach a 500
 * envelope. BYOK credentials ride inside the validated request; when a
 * provider has no request credential, the runner resolves the server
 * environment instead.
 */
import {
  runSolutionArchitect,
  type RunSolutionArchitect,
} from "@repo/mastra-runtime";
import { Effect } from "effect";

import { RuntimeError, type RuntimeAdapter } from "@/lib/runtime/adapter";

export const LIVE_RUNTIME_FAILURE_MESSAGE =
  "The agent runtime failed unexpectedly.";

export const createLiveRuntimeAdapter = (
  run: RunSolutionArchitect = runSolutionArchitect,
): RuntimeAdapter => ({
  run: (request) =>
    Effect.tryPromise({
      try: () => run(request),
      catch: () => new RuntimeError({ message: LIVE_RUNTIME_FAILURE_MESSAGE }),
    }),
});

export const liveRuntimeAdapter: RuntimeAdapter = createLiveRuntimeAdapter();
