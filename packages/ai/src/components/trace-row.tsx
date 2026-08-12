import * as React from "react"

import { Badge } from "@repo/ai/components/badge"
import { cn } from "@repo/ai/lib/utils"

export type TraceRowTone =
  | "neutral"
  | "success"
  | "fallback"
  | "approval"
  | "failure"

const dotStyles: Record<TraceRowTone, string> = {
  neutral: "bg-muted-foreground",
  success: "bg-emerald-500",
  fallback: "bg-amber-500",
  approval: "bg-sky-500",
  failure: "bg-destructive",
}

/**
 * One chronological trace entry: mono timestamp gutter, tone dot, label, and
 * optional node / model / duration / badge / detail.
 *
 * Purely presentational — every prop is a preformatted display string, so this
 * component knows nothing about trace contracts.
 */
function TraceRow({
  timestamp,
  dateTime,
  label,
  tone,
  node,
  model,
  duration,
  badge,
  detail,
  className,
  ...props
}: {
  /** Preformatted, e.g. "14:03:12.000". */
  timestamp: string
  /** ISO timestamp; when present the timestamp renders in <time dateTime>. */
  dateTime?: string
  label: string
  tone: TraceRowTone
  /** Workflow node id chip, e.g. "automation-architect". */
  node?: string
  /** Preformatted model chip, e.g. "anthropic · claude-opus-4-5". */
  model?: string
  /** Preformatted duration, e.g. "2.7 s". */
  duration?: string
  /** Accent badge text, e.g. "Fallback". */
  badge?: string
  /** Second line, e.g. "429 rate_limit · anthropic … → openai gpt-5.1". */
  detail?: string
} & React.ComponentProps<"li">) {
  const timestampClassName =
    "w-[5.5rem] shrink-0 text-right font-mono text-xs tabular-nums leading-5 text-muted-foreground"

  return (
    <li
      data-slot="trace-row"
      data-tone={tone}
      className={cn(
        "flex items-start gap-3 rounded-md px-2 py-1.5 hover:bg-muted/40",
        className
      )}
      {...props}
    >
      {dateTime === undefined ? (
        <span className={timestampClassName}>{timestamp}</span>
      ) : (
        <time dateTime={dateTime} className={timestampClassName}>
          {timestamp}
        </time>
      )}

      <span
        aria-hidden="true"
        className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", dotStyles[tone])}
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm leading-5 text-foreground">{label}</span>

          {node === undefined ? null : (
            <span className="rounded-sm border border-border bg-muted px-1 font-mono text-[11px] leading-4 text-muted-foreground">
              {node}
            </span>
          )}

          {model === undefined ? null : (
            <span className="font-mono text-[11px] text-muted-foreground">
              {model}
            </span>
          )}

          {badge === undefined ? null : (
            <Badge
              variant="outline"
              className="border-amber-500/40 text-amber-600 dark:text-amber-400"
            >
              {badge}
            </Badge>
          )}
        </div>

        {detail === undefined ? null : (
          <p className="mt-0.5 font-mono text-xs text-amber-600 dark:text-amber-400">
            {detail}
          </p>
        )}
      </div>

      {duration === undefined ? null : (
        <span className="shrink-0 font-mono text-xs tabular-nums leading-5 text-muted-foreground">
          {duration}
        </span>
      )}
    </li>
  )
}

export { TraceRow }
