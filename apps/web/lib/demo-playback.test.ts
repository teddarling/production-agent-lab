import type { TraceEvent } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import {
  DEMO_PLAYBACK_WINDOW_MS,
  demoReducer,
  initialDemoState,
  playbackDelaysMs,
  revealedEvents,
} from "@/lib/demo-playback";
import type { DemoState } from "@/lib/demo-playback";

/**
 * Milestone E — AC11–AC13: the pure playback module (schedule + demo state
 * machine + feed selector). No React, no timers, no DOM.
 */

const BASE_MS = Date.parse("2026-08-05T14:03:12.000Z");

const at = <T,>(items: ReadonlyArray<T>, index: number): T => {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Expected an element at index ${index}`);
  }
  return item;
};

const traceAt = (offsetsMs: ReadonlyArray<number>): TraceEvent[] =>
  offsetsMs.map((offset, index) => ({
    id: `evt-${String(index + 1).padStart(3, "0")}`,
    timestamp: new Date(BASE_MS + offset).toISOString(),
    type: "agent.started",
    label: `Synthetic event ${String(index + 1)}`,
  }));

const playing = (revealed: number, total: number): DemoState => ({
  phase: "playing",
  revealed,
  total,
});

describe("AC11: playbackDelaysMs", () => {
  it("AC11: scales the recorded trace into the playback window", () => {
    const delays = playbackDelaysMs(roofingDemoRun.result.trace);

    expect(delays).toHaveLength(26);
    expect(at(delays, 0)).toBe(0);
    expect(at(delays, delays.length - 1)).toBe(DEMO_PLAYBACK_WINDOW_MS);
    expect(DEMO_PLAYBACK_WINDOW_MS).toBe(6000);
  });

  it("AC11: the recorded schedule is non-decreasing", () => {
    const delays = playbackDelaysMs(roofingDemoRun.result.trace);

    for (let index = 1; index < delays.length; index += 1) {
      expect(at(delays, index)).toBeGreaterThanOrEqual(
        at(delays, index - 1),
      );
    }
  });

  it("AC11: maps an evenly spaced three-event trace to [0, 3000, 6000]", () => {
    expect(playbackDelaysMs(traceAt([0, 500, 1000]))).toEqual([0, 3000, 6000]);
  });

  it("AC11: returns [0] for a single-event trace", () => {
    expect(playbackDelaysMs(traceAt([0]))).toEqual([0]);
  });

  it("AC11: returns all zeros when every timestamp is identical", () => {
    expect(playbackDelaysMs(traceAt([0, 0, 0, 0]))).toEqual([0, 0, 0, 0]);
  });

  it("AC11: returns [] for an empty trace", () => {
    expect(playbackDelaysMs([])).toEqual([]);
  });
});

describe("AC12: demoReducer", () => {
  it("AC12: the initial state is idle", () => {
    expect(initialDemoState).toEqual({ phase: "idle" });
  });

  it("AC12: DEMO_STARTED from idle begins playback with the first event revealed", () => {
    expect(
      demoReducer(initialDemoState, { type: "DEMO_STARTED", total: 26 }),
    ).toEqual({ phase: "playing", revealed: 1, total: 26 });
  });

  it("AC12: DEMO_STARTED from done restarts playback", () => {
    expect(
      demoReducer({ phase: "done" }, { type: "DEMO_STARTED", total: 26 }),
    ).toEqual({ phase: "playing", revealed: 1, total: 26 });
  });

  it("AC12: DEMO_STARTED with total < 1 leaves the state unchanged", () => {
    const idle: DemoState = { phase: "idle" };
    expect(demoReducer(idle, { type: "DEMO_STARTED", total: 0 })).toEqual(idle);

    const done: DemoState = { phase: "done" };
    expect(demoReducer(done, { type: "DEMO_STARTED", total: -1 })).toEqual(
      done,
    );
  });

  it("AC12: DEMO_STARTED while playing does not restart playback", () => {
    const state = playing(4, 26);

    expect(demoReducer(state, { type: "DEMO_STARTED", total: 26 })).toEqual(
      state,
    );
  });

  it("AC12: DEMO_ADVANCED increments revealed while playing", () => {
    expect(demoReducer(playing(1, 26), { type: "DEMO_ADVANCED" })).toEqual(
      playing(2, 26),
    );
  });

  it("AC12: DEMO_ADVANCED never reveals more than total", () => {
    expect(demoReducer(playing(26, 26), { type: "DEMO_ADVANCED" })).toEqual(
      playing(26, 26),
    );
  });

  it("AC12: DEMO_FINISHED moves playing to done", () => {
    expect(demoReducer(playing(26, 26), { type: "DEMO_FINISHED" })).toEqual({
      phase: "done",
    });
  });

  it("AC12: DEMO_FINISHED is a no-op outside playing", () => {
    const idle: DemoState = { phase: "idle" };
    expect(demoReducer(idle, { type: "DEMO_FINISHED" })).toEqual(idle);

    const done: DemoState = { phase: "done" };
    expect(demoReducer(done, { type: "DEMO_FINISHED" })).toEqual(done);
  });

  it("AC12: DEMO_RESET returns to idle from every phase", () => {
    for (const state of [
      { phase: "idle" } as const,
      playing(7, 26),
      { phase: "done" } as const,
    ]) {
      expect(demoReducer(state, { type: "DEMO_RESET" })).toEqual({
        phase: "idle",
      });
    }
  });
});

describe("AC13: revealedEvents", () => {
  const trace = traceAt([0, 100, 200, 300]);

  it("AC13: returns the first `revealed` events, in order, while playing", () => {
    expect(revealedEvents(trace, playing(2, trace.length))).toEqual(
      trace.slice(0, 2),
    );
    expect(revealedEvents(trace, playing(trace.length, trace.length))).toEqual(
      trace,
    );
  });

  it("AC13: returns an empty array when idle or done", () => {
    expect(revealedEvents(trace, { phase: "idle" })).toEqual([]);
    expect(revealedEvents(trace, { phase: "done" })).toEqual([]);
  });
});
