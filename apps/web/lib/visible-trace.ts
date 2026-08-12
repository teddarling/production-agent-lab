/**
 * The single answer to "which trace feeds the result tabs right now".
 *
 * Pure selector over the two client state machines: demo playback wins while
 * it is playing, otherwise the latest resolved run's trace.
 */
import type { TraceEvent } from "@repo/contracts";

import { revealedEvents } from "@/lib/demo-playback";
import type { DemoState } from "@/lib/demo-playback";
import { selectLatestResult } from "@/lib/run-machine";
import type { RunState } from "@/lib/run-machine";

export function selectVisibleTrace(
  run: RunState,
  demo: DemoState,
  recorded: ReadonlyArray<TraceEvent>,
): ReadonlyArray<TraceEvent> {
  if (demo.phase === "playing") {
    return revealedEvents(recorded, demo);
  }

  return selectLatestResult(run)?.trace ?? [];
}
