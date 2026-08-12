import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import type { DemoState } from "@/lib/demo-playback";
import type { RunState } from "@/lib/run-machine";
import { selectVisibleTrace } from "@/lib/visible-trace";

/**
 * Milestone F — AC16: the single selector answering "which trace feeds the
 * result tabs right now".
 */

const recorded = roofingDemoRun.result.trace;

describe("AC16: selectVisibleTrace", () => {
  it("AC16: while playing it returns the revealed prefix regardless of run state", () => {
    const demo: DemoState = { phase: "playing", revealed: 5, total: 26 };

    expect(selectVisibleTrace({ phase: "idle" }, demo, recorded)).toEqual(
      recorded.slice(0, 5),
    );
    expect(selectVisibleTrace({ phase: "running" }, demo, recorded)).toEqual(
      recorded.slice(0, 5),
    );
    expect(
      selectVisibleTrace(
        { phase: "completed", result: roofingDemoRun.result },
        demo,
        recorded,
      ),
    ).toEqual(recorded.slice(0, 5));
  });

  it("AC16: after playback it returns the resolved result's full trace", () => {
    const run: RunState = {
      phase: "completed",
      result: roofingDemoRun.result,
    };

    expect(selectVisibleTrace(run, { phase: "done" }, recorded)).toEqual(
      recorded,
    );
  });

  it("AC16: with no run and no demo it returns an empty array", () => {
    expect(
      selectVisibleTrace({ phase: "idle" }, { phase: "idle" }, recorded),
    ).toEqual([]);
  });
});
