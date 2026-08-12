"use client";

import { useId, useState } from "react";

import type { EvalSummary } from "@repo/contracts";
import { Badge } from "@repo/ai/components/badge";
import { Button } from "@repo/ai/components/button";
import { ScoreBar } from "@repo/ai/components/score-bar";

import { toEvalView } from "@/lib/eval-view";
import type { EvalDeltaView } from "@/lib/eval-view";
import { workbenchContent } from "@/lib/workbench-content";

const { evals: evalsCopy } = workbenchContent;

const deltaToneClass: Record<EvalDeltaView["tone"], string> = {
  positive: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
  negative: "border-destructive/40 text-destructive",
  neutral: "border-border text-muted-foreground",
};

export interface EvalPanelProps {
  summary: EvalSummary;
}

/** Eval results surface: header stats, metric bars, and disclosed failures. */
export function EvalPanel({ summary }: EvalPanelProps) {
  const view = toEvalView(summary);
  const [failuresOpen, setFailuresOpen] = useState(false);
  const failuresListId = useId();

  return (
    <section
      aria-label={evalsCopy.regionLabel}
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <p className="text-3xl font-semibold tabular-nums text-foreground">
              {view.overallPercent}
            </p>
            <p className="text-xs text-muted-foreground">
              {evalsCopy.overallLabel}
            </p>
          </div>

          {view.baselinePercent === undefined ? null : (
            <div>
              <p className="text-lg font-medium tabular-nums text-muted-foreground">
                {view.baselinePercent}
              </p>
              <p className="text-xs text-muted-foreground">
                {evalsCopy.baselineLabel}
              </p>
            </div>
          )}

          {view.delta === undefined ? null : (
            <Badge
              variant="outline"
              className={deltaToneClass[view.delta.tone]}
            >
              {view.delta.text} {evalsCopy.deltaSuffix}
            </Badge>
          )}
        </div>

        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          {view.dataset} · {view.casesLabel}
        </p>
      </div>

      <ul aria-label={evalsCopy.metricsLabel} className="flex flex-col gap-3">
        {view.metrics.map((metric) => (
          <ScoreBar
            key={metric.id}
            label={metric.label}
            score={metric.score}
          />
        ))}
      </ul>

      {view.failuresToggleLabel === undefined ? (
        <p className="text-sm text-muted-foreground">{evalsCopy.noFailures}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            aria-expanded={failuresOpen}
            aria-controls={failuresListId}
            onClick={() => setFailuresOpen((open) => !open)}
          >
            {view.failuresToggleLabel}
          </Button>

          {failuresOpen ? (
            <ul
              id={failuresListId}
              aria-label={evalsCopy.failuresListLabel}
              className="divide-y divide-border"
            >
              {view.failures.map((failure) => (
                <li
                  key={failure.caseId}
                  className="flex items-baseline gap-2 py-1.5"
                >
                  <span className="rounded-sm border border-border bg-muted px-1 font-mono text-[11px] text-muted-foreground">
                    {failure.caseId}
                  </span>
                  <span className="text-sm text-foreground">
                    {failure.reason}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}
