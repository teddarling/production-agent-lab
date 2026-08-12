"use client";

import type { TraceEvent, TraceEventType } from "@repo/contracts";
import { Button } from "@repo/ai/components/button";
import { Progress } from "@repo/ai/components/progress";
import { StatusPill } from "@repo/ai/components/status-pill";
import { cn } from "@repo/ai/lib/utils";

import { revealedEvents } from "@/lib/demo-playback";
import type { DemoState } from "@/lib/demo-playback";
import { workbenchContent } from "@/lib/workbench-content";

const { demo: demoCopy } = workbenchContent;

/** Feed dot palette, matching the StatusPill accents. */
const dotStyles: Partial<Record<TraceEventType, string>> = {
  "model.fallback": "bg-amber-500",
  "run.failed": "bg-destructive",
  "agent.completed": "bg-emerald-500",
  "run.completed": "bg-emerald-500",
  "approval.required": "bg-sky-500",
};

const headingClass =
  "text-xs font-semibold tracking-wider uppercase text-muted-foreground";

export interface DemoPanelProps {
  demo: DemoState;
  /** The full recorded trace; the panel slices it via revealedEvents. */
  trace: ReadonlyArray<TraceEvent>;
  /** "Run Live With Your API Key" click — opens the settings drawer. */
  onRunLive: () => void;
}

export function DemoPanel({ demo, trace, onRunLive }: DemoPanelProps) {
  if (demo.phase === "idle") {
    return null;
  }

  const visible = revealedEvents(trace, demo);

  return (
    <section
      aria-label={demoCopy.panelHeading}
      className="mx-4 mt-4 space-y-3 rounded-lg border border-border bg-muted/30 p-4 lg:mx-6 lg:mt-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className={headingClass}>{demoCopy.panelHeading}</h2>
        {demo.phase === "playing" ? (
          <StatusPill status="running" label={demoCopy.playingPill} />
        ) : (
          <StatusPill status="completed" label={demoCopy.finishedPill} />
        )}
      </div>

      {demo.phase === "playing" ? (
        <>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {demoCopy.playingNotice}
          </p>

          <div className="space-y-1.5">
            <Progress
              value={demo.revealed}
              max={demo.total}
              label={demoCopy.progressLabel}
            />
            <p className="font-mono text-xs tabular-nums text-muted-foreground">
              {`Event ${String(demo.revealed)} of ${String(demo.total)}`}
            </p>
          </div>

          <ol
            aria-label={demoCopy.feedLabel}
            className="max-h-40 overflow-y-auto font-mono text-xs"
          >
            {visible.map((event, index) => (
              <li key={event.id} className="flex items-center gap-2 py-1">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    dotStyles[event.type] ?? "bg-muted-foreground",
                  )}
                />
                <span
                  className={
                    index === visible.length - 1
                      ? "text-foreground"
                      : "text-muted-foreground"
                  }
                >
                  {event.label}
                </span>
                {event.node === undefined ? null : (
                  <span className="text-muted-foreground/70">{event.node}</span>
                )}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {demoCopy.finishedNotice}
          </p>
          <div className="mt-1">
            <Button type="button" onClick={onRunLive}>
              {demoCopy.runLiveButton}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
