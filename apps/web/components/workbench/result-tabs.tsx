"use client";

import type { AgentRunResult, EvalSummary, TraceEvent } from "@repo/contracts";
import { EmptyState } from "@repo/ai/components/empty-state";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ai/components/tabs";

import { EvalPanel } from "@/components/workbench/eval-panel";
import { TraceViewer } from "@/components/workbench/trace-viewer";
import { WorkflowGraph } from "@/components/workbench/workflow-graph";
import { workbenchContent } from "@/lib/workbench-content";

export interface ResultTabsProps {
  result?: AgentRunResult;
  /** Trace currently visible: revealed demo prefix, or the resolved run's. */
  trace: ReadonlyArray<TraceEvent>;
  /** Eval summary for the visible run, when one is available. */
  evalSummary?: EvalSummary;
}

export function ResultTabs({ result, trace, evalSummary }: ResultTabsProps) {
  return (
    <Tabs
      defaultValue="graph"
      className="flex flex-1 flex-col gap-4 p-4 lg:p-6"
    >
      <TabsList className="self-start">
        {workbenchContent.tabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {workbenchContent.tabs.map((tab) => (
        <TabsContent key={tab.id} value={tab.id}>
          {tab.id === "json" && result !== undefined ? (
            <pre className="max-h-[480px] overflow-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs leading-relaxed">
              <code>{JSON.stringify(result, null, 2)}</code>
            </pre>
          ) : tab.id === "graph" && trace.length > 0 ? (
            <WorkflowGraph trace={trace} />
          ) : tab.id === "trace" && trace.length > 0 ? (
            <TraceViewer trace={trace} />
          ) : tab.id === "evals" && evalSummary !== undefined ? (
            <EvalPanel summary={evalSummary} />
          ) : (
            <EmptyState
              title={tab.emptyTitle}
              description={tab.emptyDescription}
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
