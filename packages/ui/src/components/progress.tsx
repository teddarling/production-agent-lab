import * as React from "react"

import { cn } from "@repo/ui/lib/utils"

/** Determinate progress bar with explicit progressbar semantics. */
function Progress({
  value,
  max,
  label,
  className,
  ...props
}: {
  value: number
  max: number
  /** Accessible name of the progressbar. */
  label: string
} & React.ComponentProps<"div">) {
  const clamped = max > 0 ? Math.min(Math.max(value, 0), max) : 0
  const percent = max > 0 ? (clamped / max) * 100 : 0

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={clamped}
      data-slot="progress"
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-muted",
        className
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        data-slot="progress-indicator"
        className="h-full rounded-full bg-primary transition-[width] duration-300"
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  )
}

export { Progress }
