/**
 * Pure demo-playback module: the reveal schedule, the demo state machine, and
 * the feed selector.
 *
 * No React, no IO, no timers — the hook in `use-demo-playback.ts` is the only
 * place that schedules anything.
 */
import type { TraceEvent } from "@repo/contracts";

/** Wall-clock length of a demo replay, regardless of the recording's span. */
export const DEMO_PLAYBACK_WINDOW_MS = 6000;

/** Pause between the final revealed event and handing over the result. */
export const DEMO_COMPLETE_HOLD_MS = 400;

/**
 * Reveal offsets (ms after playback start) for each trace event, scaling the
 * recording's real timeline into DEMO_PLAYBACK_WINDOW_MS while preserving
 * relative pacing (parallel events stay clustered).
 *
 * Input is assumed sorted ascending, as the recorded trace is.
 */
export function playbackDelaysMs(trace: ReadonlyArray<TraceEvent>): number[] {
  const first = trace[0];
  if (first === undefined) {
    return [];
  }

  const start = Date.parse(first.timestamp);
  const offsets = trace.map((event) => Date.parse(event.timestamp) - start);
  const span = offsets[offsets.length - 1] ?? 0;

  if (span <= 0) {
    return offsets.map(() => 0);
  }

  return offsets.map((offset) =>
    Math.round((offset / span) * DEMO_PLAYBACK_WINDOW_MS),
  );
}

export type DemoState =
  | { phase: "idle" }
  | { phase: "playing"; revealed: number; total: number }
  | { phase: "done" };

export type DemoAction =
  | { type: "DEMO_STARTED"; total: number }
  | { type: "DEMO_ADVANCED" }
  | { type: "DEMO_FINISHED" }
  | { type: "DEMO_RESET" };

export const initialDemoState: DemoState = { phase: "idle" };

/** Total reducer: any transition not listed leaves the state unchanged. */
export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "DEMO_STARTED":
      if (state.phase === "playing" || action.total < 1) {
        return state;
      }
      return { phase: "playing", revealed: 1, total: action.total };
    case "DEMO_ADVANCED":
      return state.phase === "playing"
        ? {
            phase: "playing",
            revealed: Math.min(state.revealed + 1, state.total),
            total: state.total,
          }
        : state;
    case "DEMO_FINISHED":
      return state.phase === "playing" ? { phase: "done" } : state;
    case "DEMO_RESET":
      return { phase: "idle" };
  }
}

/** Events visible in the feed: first `revealed` while playing, else none. */
export function revealedEvents(
  trace: ReadonlyArray<TraceEvent>,
  state: DemoState,
): ReadonlyArray<TraceEvent> {
  return state.phase === "playing" ? trace.slice(0, state.revealed) : [];
}
