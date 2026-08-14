import { handleRunRequest } from "@/lib/runtime/handle-run";
import { liveRuntimeAdapter } from "@/lib/runtime/live-adapter";

/**
 * POST /api/agent/run
 *
 * A thin binding: the live runtime adapter plus the shared route body. Route
 * modules only export names Next recognizes, so the pipeline and its tests
 * live in `lib/runtime/handle-run.ts`.
 */
export const POST = (request: Request): Promise<Response> =>
  handleRunRequest(liveRuntimeAdapter, request);
