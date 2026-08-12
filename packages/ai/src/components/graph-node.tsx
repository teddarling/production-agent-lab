import * as React from "react"

import { Badge } from "@repo/ai/components/badge"
import { StatusPill } from "@repo/ai/components/status-pill"
import type { StatusPillStatus } from "@repo/ai/components/status-pill"
import { cn } from "@repo/ai/lib/utils"

/** Workflow node card: name, status, and optional description/duration/badge. */
function GraphNode({
  name,
  description,
  status,
  statusLabel,
  duration,
  badge,
  className,
  ...props
}: {
  name: string
  description?: string
  status: StatusPillStatus
  /** Overrides the pill's default label for the status. */
  statusLabel?: string
  /** Preformatted duration, e.g. "2.7 s". */
  duration?: string
  /** Small accent badge, e.g. "Fallback". */
  badge?: string
} & React.ComponentProps<"div">) {
  const hasFooter = duration !== undefined || badge !== undefined

  return (
    <div
      role="group"
      aria-label={name}
      data-slot="graph-node"
      data-status={status}
      className={cn(
        "rounded-lg border bg-card p-3 shadow-xs transition-colors duration-300",
        "data-[status=waiting]:opacity-60",
        "data-[status=running]:border-amber-500/40",
        "data-[status=completed]:border-emerald-500/30",
        "data-[status=failed]:border-destructive/40",
        "data-[status=approval]:border-sky-500/40",
        className
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-card-foreground">{name}</span>
        <StatusPill status={status} label={statusLabel} />
      </div>

      {description === undefined ? null : (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}

      {hasFooter ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          {duration === undefined ? (
            <span />
          ) : (
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {duration}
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
      ) : null}
    </div>
  )
}

export { GraphNode }
