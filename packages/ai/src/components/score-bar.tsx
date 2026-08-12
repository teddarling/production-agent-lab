import * as React from "react"

import { Progress } from "@repo/ai/components/progress"
import { formatPercent } from "@repo/ai/lib/format"
import { cn } from "@repo/ai/lib/utils"

/**
 * One metric row: label and percent over a thin progress track.
 *
 * Purely presentational — the score is a plain `0–1` fraction, so this
 * component knows nothing about eval contracts. Renders an `li` because it
 * lives inside a metrics list.
 */
function ScoreBar({
  label,
  score,
  className,
  ...props
}: {
  /** Metric display name, e.g. "Completeness". */
  label: string
  /** Fraction in `0–1`; non-finite and out-of-range values clamp. */
  score: number
} & React.ComponentProps<"li">) {
  const safe = Number.isFinite(score) ? score : 0
  const clamped = Math.min(Math.max(safe, 0), 1)

  return (
    <li
      data-slot="score-bar"
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-foreground">{label}</span>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {formatPercent(clamped)}
        </span>
      </div>

      <Progress value={Math.round(clamped * 100)} max={100} label={label} />
    </li>
  )
}

export { ScoreBar }
