/**
 * Pure derivation of display-ready trace rows from `TraceEvent[]`.
 *
 * No React, no IO. `TraceEvent.data` is `unknown` by contract, so the two
 * view-level payload shapes the trace viewer understands are parsed here with
 * local, tolerant Zod schemas — a malformed payload degrades the row, it never
 * throws.
 */
import type { TraceEvent, TraceEventType } from "@repo/contracts";
import type { TraceRowTone } from "@repo/ai/components/trace-row";
import { formatDurationMs, formatEventTimestamp } from "@repo/ai/lib/format";
import { z } from "zod";

import { workbenchContent } from "@/lib/workbench-content";

const modelInfoSchema = z.object({ provider: z.string(), model: z.string() });

const fallbackDataSchema = z.object({
  from: modelInfoSchema,
  to: modelInfoSchema,
  reason: z.string().optional(),
  status: z.number().optional(),
});

export interface TraceRowView {
  readonly id: string;
  readonly dateTime: string;
  readonly timestamp: string;
  readonly tone: TraceRowTone;
  readonly label: string;
  readonly node?: string;
  readonly model?: string;
  readonly duration?: string;
  readonly badge?: string;
  readonly detail?: string;
}

/** Presentation tone for an event type. Exhaustive over `TraceEventType`. */
export function eventTone(type: TraceEventType): TraceRowTone {
  switch (type) {
    case "run.started":
    case "workflow.started":
    case "agent.started":
    case "tool.started":
    case "model.request":
      return "neutral";
    case "agent.completed":
    case "tool.completed":
    case "model.response":
    case "run.completed":
      return "success";
    case "model.fallback":
      return "fallback";
    case "approval.required":
      return "approval";
    case "run.failed":
      return "failure";
  }
}

const modelChip = (event: TraceEvent): string | undefined => {
  if (event.type !== "model.request" && event.type !== "model.response") {
    return undefined;
  }

  const parsed = modelInfoSchema.safeParse(event.data);

  return parsed.success
    ? `${parsed.data.provider} · ${parsed.data.model}`
    : undefined;
};

const fallbackDetail = (event: TraceEvent): string | undefined => {
  if (event.type !== "model.fallback") {
    return undefined;
  }

  const parsed = fallbackDataSchema.safeParse(event.data);

  if (!parsed.success) {
    return undefined;
  }

  const { from, to, reason, status } = parsed.data;
  const route = `${from.provider} ${from.model} → ${to.provider} ${to.model}`;

  if (reason === undefined) {
    return route;
  }

  const cause = status === undefined ? reason : `${String(status)} ${reason}`;

  return `${cause} · ${route}`;
};

/**
 * One row per event, input order preserved — the trace is already
 * chronological, so parallel starts stay interleaved.
 */
export function toTraceRows(
  trace: ReadonlyArray<TraceEvent>,
): ReadonlyArray<TraceRowView> {
  return trace.map((event) => {
    const model = modelChip(event);
    const detail = fallbackDetail(event);

    return {
      id: event.id,
      dateTime: event.timestamp,
      timestamp: formatEventTimestamp(event.timestamp),
      tone: eventTone(event.type),
      label: event.label,
      ...(event.node === undefined ? {} : { node: event.node }),
      ...(model === undefined ? {} : { model }),
      ...(event.durationMs === undefined
        ? {}
        : { duration: formatDurationMs(event.durationMs) }),
      ...(event.type === "model.fallback"
        ? { badge: workbenchContent.trace.fallbackBadge }
        : {}),
      ...(detail === undefined ? {} : { detail }),
    };
  });
}

const spanMs = (trace: ReadonlyArray<TraceEvent>): number => {
  const first = trace.at(0);
  const last = trace.at(-1);

  if (first === undefined || last === undefined || trace.length < 2) {
    return 0;
  }

  const span = Date.parse(last.timestamp) - Date.parse(first.timestamp);

  return Number.isFinite(span) && span > 0 ? span : 0;
};

/** Header line, e.g. "26 events · 17.1 s". */
export function traceSummary(trace: ReadonlyArray<TraceEvent>): string {
  const noun = trace.length === 1 ? "event" : "events";

  return `${String(trace.length)} ${noun} · ${formatDurationMs(spanMs(trace))}`;
}
