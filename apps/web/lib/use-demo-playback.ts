"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";

import type { AgentRunResult } from "@repo/contracts";
import type { RecordedRun } from "@repo/demo-data";

import {
  DEMO_COMPLETE_HOLD_MS,
  demoReducer,
  initialDemoState,
  playbackDelaysMs,
} from "@/lib/demo-playback";
import type { DemoState } from "@/lib/demo-playback";

export interface DemoPlayback {
  state: DemoState;
  start: () => void;
  reset: () => void;
}

/**
 * Owns the demo playback timers. Timers are scheduled inside `start()` — an
 * event handler, never an effect — so React StrictMode cannot double-schedule
 * a replay. The effects below only mirror the latest callback and clear
 * pending timers on unmount.
 */
export function useDemoPlayback(
  run: RecordedRun,
  handlers: { onFinished: (result: AgentRunResult) => void },
): DemoPlayback {
  const [state, dispatch] = useReducer(demoReducer, initialDemoState);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onFinished = useRef(handlers.onFinished);

  useEffect(() => {
    onFinished.current = handlers.onFinished;
  }, [handlers.onFinished]);

  const clearTimers = useCallback(() => {
    for (const timer of timers.current) {
      clearTimeout(timer);
    }
    timers.current = [];
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    dispatch({ type: "DEMO_RESET" });
  }, [clearTimers]);

  const phase = state.phase;
  const start = useCallback(() => {
    if (phase === "playing") {
      return;
    }

    const trace = run.result.trace;
    const total = trace.length;
    if (total < 1) {
      return;
    }

    clearTimers();
    // The first event is revealed synchronously by DEMO_STARTED, so only
    // events 2..total need a timer.
    dispatch({ type: "DEMO_STARTED", total });

    const delays = playbackDelaysMs(trace);
    for (let index = 1; index < total; index += 1) {
      timers.current.push(
        setTimeout(() => {
          dispatch({ type: "DEMO_ADVANCED" });
        }, delays[index] ?? 0),
      );
    }

    const finishAt = (delays[total - 1] ?? 0) + DEMO_COMPLETE_HOLD_MS;
    timers.current.push(
      setTimeout(() => {
        dispatch({ type: "DEMO_FINISHED" });
        onFinished.current(run.result);
      }, finishAt),
    );
  }, [clearTimers, phase, run]);

  useEffect(() => clearTimers, [clearTimers]);

  return { state, start, reset };
}
