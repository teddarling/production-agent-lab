"use client";

import type { TraceEvent } from "@repo/contracts";
import { TraceRow } from "@repo/ai/components/trace-row";

import { toTraceRows, traceSummary } from "@/lib/trace-view";
import { workbenchContent } from "@/lib/workbench-content";

const { trace: traceCopy } = workbenchContent;

export interface TraceViewerProps {
  trace: ReadonlyArray<TraceEvent>;
}

/** Chronological trace list: summary header plus one row per event. */
export function TraceViewer({ trace }: TraceViewerProps) {
  const rows = toTraceRows(trace);

  return (
    <section
      aria-label={traceCopy.regionLabel}
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          {traceSummary(trace)}
        </p>
      </div>

      <ol
        aria-label={traceCopy.listLabel}
        className="max-h-[480px] overflow-y-auto"
      >
        {rows.map((row) => (
          <TraceRow
            key={row.id}
            timestamp={row.timestamp}
            dateTime={row.dateTime}
            label={row.label}
            tone={row.tone}
            {...(row.node === undefined ? {} : { node: row.node })}
            {...(row.model === undefined ? {} : { model: row.model })}
            {...(row.duration === undefined ? {} : { duration: row.duration })}
            {...(row.badge === undefined ? {} : { badge: row.badge })}
            {...(row.detail === undefined ? {} : { detail: row.detail })}
          />
        ))}
      </ol>
    </section>
  );
}
