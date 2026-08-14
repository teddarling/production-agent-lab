/**
 * Pure derivation of the Evals tab view model from an `EvalSummary`, plus the
 * selector deciding which summary (if any) is currently visible.
 *
 * No React, no IO.
 */
import type { EvalSummary } from "@repo/contracts";
import type { RecordedRun } from "@repo/demo-data";
import { formatPercent, formatScoreDelta } from "@repo/ui/lib/format";

import { selectLatestResult } from "@/lib/run-machine";
import type { RunState } from "@/lib/run-machine";

export interface EvalMetricView {
  readonly id: string;
  readonly label: string;
  readonly score: number;
}

export interface EvalDeltaView {
  readonly text: string;
  readonly tone: "positive" | "negative" | "neutral";
}

export interface EvalView {
  readonly dataset: string;
  readonly casesLabel: string;
  readonly overallPercent: string;
  readonly baselinePercent?: string;
  readonly delta?: EvalDeltaView;
  readonly metrics: ReadonlyArray<EvalMetricView>;
  readonly failures: ReadonlyArray<{ caseId: string; reason: string }>;
  readonly failuresToggleLabel?: string;
}

/** `"tool_use"` → `"Tool use"`: separators become spaces, first letter caps. */
const metricLabel = (key: string): string => {
  const spaced = key.replace(/[_-]+/g, " ");

  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

const deltaTone = (text: string): EvalDeltaView["tone"] => {
  if (text === "+0.0 pts") {
    return "neutral";
  }

  return text.startsWith("-") ? "negative" : "positive";
};

const deltaView = (
  overallScore: number,
  baselineScore: number,
): EvalDeltaView => {
  const text = formatScoreDelta(overallScore - baselineScore);

  return { text, tone: deltaTone(text) };
};

const countLabel = (count: number, noun: string): string =>
  `${String(count)} ${noun}${count === 1 ? "" : "s"}`;

/** Display-ready projection of an eval summary. Metric order is preserved. */
export function toEvalView(summary: EvalSummary): EvalView {
  const { baselineScore } = summary;

  return {
    dataset: summary.dataset,
    casesLabel: countLabel(summary.cases, "case"),
    overallPercent: formatPercent(summary.overallScore),
    ...(baselineScore === undefined
      ? {}
      : {
          baselinePercent: formatPercent(baselineScore),
          delta: deltaView(summary.overallScore, baselineScore),
        }),
    metrics: Object.entries(summary.scores).map(([id, score]) => ({
      id,
      label: metricLabel(id),
      score,
    })),
    failures: summary.failures,
    ...(summary.failures.length === 0
      ? {}
      : {
          failuresToggleLabel: countLabel(
            summary.failures.length,
            "failing case",
          ),
        }),
  };
}

/**
 * The recorded eval summary is visible exactly while the recorded run is the
 * latest resolved result — live runs carry no summary in v0.1.
 */
export function selectVisibleEvalSummary(
  run: RunState,
  recorded: RecordedRun,
): EvalSummary | undefined {
  return selectLatestResult(run)?.id === recorded.result.id
    ? recorded.evalSummary
    : undefined;
}
