"use client";

import type { TraceEvent } from "@repo/contracts";
import { GraphNode } from "@repo/ui/components/graph-node";
import { formatDurationMs } from "@repo/ui/lib/format";

import { deriveNodeStates, workflowStages } from "@/lib/workflow-graph";
import { workbenchContent } from "@/lib/workbench-content";

const { graph: graphCopy } = workbenchContent;

/** Decorative stage connector: a rule with a rotated-square arrowhead. */
function Connector() {
  return (
    <div
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center lg:flex-1 lg:min-w-6"
    >
      <div className="mx-auto h-6 w-px bg-border lg:h-px lg:w-8 lg:flex-1" />
      <div className="size-1.5 rotate-45 border-t border-r border-border" />
    </div>
  );
}

export interface WorkflowGraphProps {
  trace: ReadonlyArray<TraceEvent>;
}

export function WorkflowGraph({ trace }: WorkflowGraphProps) {
  const states = deriveNodeStates(trace);

  return (
    <section
      aria-label={graphCopy.regionLabel}
      className="flex flex-col gap-4 rounded-lg border border-border bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] p-4 [background-size:16px_16px] lg:flex-row lg:items-center lg:gap-0"
    >
      <p className="sr-only">{graphCopy.topologySummary}</p>

      {workflowStages.map((stage, index) => (
        <div key={stage.id} className="contents">
          {index === 0 ? null : <Connector />}

          <div className="flex flex-col gap-3 lg:flex-1 lg:max-w-60">
            {stage.parallel ? (
              <p className="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                {graphCopy.parallelCaption}
              </p>
            ) : null}

            {stage.nodes.map((node) => {
              const state = states[node.id];

              return (
                <GraphNode
                  key={node.id}
                  name={node.name}
                  description={node.description}
                  status={state.status}
                  {...(state.status === "approval"
                    ? { statusLabel: graphCopy.approvalStatusLabel }
                    : {})}
                  {...(state.durationMs === undefined
                    ? {}
                    : { duration: formatDurationMs(state.durationMs) })}
                  {...(state.fallbackCount > 0
                    ? { badge: graphCopy.fallbackBadge }
                    : {})}
                />
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
