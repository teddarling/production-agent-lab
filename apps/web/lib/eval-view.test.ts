import type { EvalSummary } from "@repo/contracts";
import type { RecordedRun } from "@repo/demo-data";
import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import { selectVisibleEvalSummary, toEvalView } from "@/lib/eval-view";
import type { RunState } from "@/lib/run-machine";

/**
 * Milestone H — AC5–AC9: the pure eval view model and the selector deciding
 * which summary (if any) the Evals tab shows.
 */

const demoSummary = roofingDemoRun.evalSummary;

if (demoSummary === undefined) {
  throw new Error("The roofing recorded run is missing its eval summary");
}

const summary = (overrides: Partial<EvalSummary> = {}): EvalSummary => ({
  dataset: "fixture-dataset-v1",
  cases: 4,
  scores: { completeness: 0.5 },
  overallScore: 0.5,
  failures: [],
  ...overrides,
});

describe("H-AC5: toEvalView over the recorded demo summary", () => {
  it("H-AC5: derives the dataset meta, percents, delta, metrics, and failures", () => {
    const view = toEvalView(demoSummary);

    expect(view.dataset).toBe("solution-architect-briefs-v1");
    expect(view.casesLabel).toBe("12 cases");
    expect(view.overallPercent).toBe("90%");
    expect(view.baselinePercent).toBe("86%");
    expect(view.delta).toEqual({ text: "+4.0 pts", tone: "positive" });
    expect(view.metrics).toEqual([
      { id: "completeness", label: "Completeness", score: 0.92 },
      { id: "groundedness", label: "Groundedness", score: 0.88 },
      { id: "structure", label: "Structure", score: 0.96 },
      { id: "actionability", label: "Actionability", score: 0.85 },
    ]);
    expect(view.failures).toEqual(demoSummary.failures);
    expect(view.failuresToggleLabel).toBe("2 failing cases");
  });
});

describe("H-AC6: toEvalView without a baseline", () => {
  it("H-AC6: omits both the baseline percent and the delta", () => {
    const view = toEvalView(summary());

    expect(view.baselinePercent).toBeUndefined();
    expect(view.delta).toBeUndefined();
  });
});

describe("H-AC7: toEvalView delta tones", () => {
  it("H-AC7: a regression against the baseline is negative", () => {
    const view = toEvalView(
      summary({ overallScore: 0.8, baselineScore: 0.83 }),
    );

    expect(view.delta?.text).toBe("-3.0 pts");
    expect(view.delta?.tone).toBe("negative");
  });

  it("H-AC7: matching overall and baseline scores are neutral", () => {
    const view = toEvalView(
      summary({ overallScore: 0.83, baselineScore: 0.83 }),
    );

    expect(view.delta?.text).toBe("+0.0 pts");
    expect(view.delta?.tone).toBe("neutral");
  });
});

describe("H-AC8: toEvalView pluralization, empty failures, and metric labels", () => {
  it("H-AC8: a single case is labelled in the singular", () => {
    expect(toEvalView(summary({ cases: 1 })).casesLabel).toBe("1 case");
  });

  it("H-AC8: a single failure is labelled in the singular", () => {
    const view = toEvalView(
      summary({
        failures: [{ caseId: "brief-001", reason: "Missing rollout phase." }],
      }),
    );

    expect(view.failuresToggleLabel).toBe("1 failing case");
  });

  it("H-AC8: no failures means no toggle label", () => {
    const view = toEvalView(summary({ failures: [] }));

    expect(view.failures).toEqual([]);
    expect(view.failuresToggleLabel).toBeUndefined();
  });

  it("H-AC8: metric keys normalize their separators into a display label", () => {
    const view = toEvalView(summary({ scores: { tool_use: 0.7 } }));

    expect(view.metrics).toEqual([
      { id: "tool_use", label: "Tool use", score: 0.7 },
    ]);
  });
});

describe("H-AC9: selectVisibleEvalSummary", () => {
  const idle: RunState = { phase: "idle" };
  const running: RunState = { phase: "running" };
  const completedDemo: RunState = {
    phase: "completed",
    result: roofingDemoRun.result,
  };
  const completedOther: RunState = {
    phase: "completed",
    result: { ...roofingDemoRun.result, id: "run-live-001" },
  };

  const withoutSummary: RecordedRun = {
    id: roofingDemoRun.id,
    title: roofingDemoRun.title,
    brief: roofingDemoRun.brief,
    result: roofingDemoRun.result,
  };

  it("H-AC9: idle and running runs show no summary", () => {
    expect(selectVisibleEvalSummary(idle, roofingDemoRun)).toBeUndefined();
    expect(selectVisibleEvalSummary(running, roofingDemoRun)).toBeUndefined();
  });

  it("H-AC9: a resolved recorded run shows the recorded summary", () => {
    expect(selectVisibleEvalSummary(completedDemo, roofingDemoRun)).toBe(
      roofingDemoRun.evalSummary,
    );
  });

  it("H-AC9: a resolved run with a different result id shows no summary", () => {
    expect(
      selectVisibleEvalSummary(completedOther, roofingDemoRun),
    ).toBeUndefined();
  });

  it("H-AC9: a recorded run carrying no summary shows none even on an id match", () => {
    expect(
      selectVisibleEvalSummary(completedDemo, withoutSummary),
    ).toBeUndefined();
  });
});
