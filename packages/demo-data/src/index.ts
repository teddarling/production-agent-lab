import type { AgentRunResult, EvalSummary } from "@repo/contracts";

import { roofingDemoRun } from "./roofing-run";

/**
 * A recorded workbench run, replayable without any provider API key.
 * Populated in Milestone E (demo mode).
 */
export interface RecordedRun {
  id: string;
  title: string;
  brief: string;
  result: AgentRunResult;
  evalSummary?: EvalSummary;
}

export { roofingDemoRun };

export const recordedRuns: ReadonlyArray<RecordedRun> = [roofingDemoRun];
