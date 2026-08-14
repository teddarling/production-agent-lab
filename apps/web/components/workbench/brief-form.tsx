"use client";

import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import {
  StatusPill,
  type StatusPillStatus,
} from "@repo/ui/components/status-pill";
import { Textarea } from "@repo/ui/components/textarea";

import { ProposedActionsPanel } from "@/components/workbench/proposed-actions";
import type { RunState } from "@/lib/run-machine";
import { workbenchContent } from "@/lib/workbench-content";

const {
  brief: briefCopy,
  demo: demoCopy,
  errors,
  status: statusCopy,
} = workbenchContent;

const statusView: Record<
  RunState["phase"],
  { pill: StatusPillStatus; label: string }
> = {
  idle: { pill: "idle", label: statusCopy.idle },
  running: { pill: "running", label: statusCopy.running },
  completed: { pill: "completed", label: statusCopy.completed },
  failed: { pill: "failed", label: statusCopy.failed },
  approval: { pill: "approval", label: statusCopy.approval },
};

export interface BriefFormProps {
  brief: string;
  onBriefChange: (brief: string) => void;
  onUseExample: () => void;
  onTryDemo: () => void;
  onRun: () => void;
  state: RunState;
}

export function BriefForm({
  brief,
  onBriefChange,
  onUseExample,
  onTryDemo,
  onRun,
  state,
}: BriefFormProps) {
  const isRunning = state.phase === "running";
  const view = statusView[state.phase];

  return (
    <section className="border-b border-border p-4 lg:p-6">
      <div className="space-y-1.5">
        <Label htmlFor="workbench-brief" className="text-xs font-medium">
          {briefCopy.label}
        </Label>
        <Textarea
          id="workbench-brief"
          value={brief}
          placeholder={briefCopy.placeholder}
          onChange={(event) => onBriefChange(event.target.value)}
          className="min-h-36 resize-y text-sm leading-relaxed"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={onRun}
          disabled={brief.trim() === "" || isRunning}
        >
          {briefCopy.runButton}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onUseExample}
        >
          {briefCopy.exampleButton}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onTryDemo}
          disabled={isRunning}
        >
          {demoCopy.tryButton}
        </Button>
        <div role="status" className="ml-auto">
          <StatusPill status={view.pill} label={view.label} />
        </div>
      </div>

      {state.phase === "failed" ? (
        <div
          role="alert"
          className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3"
        >
          <p className="text-sm font-medium text-destructive">
            {errors.alertTitle}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            <span className="font-mono text-xs text-foreground">
              {state.error.code}
            </span>{" "}
            {state.error.message}
          </p>
        </div>
      ) : null}

      {state.phase === "approval" ? (
        <ProposedActionsPanel actions={state.result.proposedActions} />
      ) : null}
    </section>
  );
}
