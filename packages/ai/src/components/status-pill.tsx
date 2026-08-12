import * as React from "react"

import { cn } from "@repo/ai/lib/utils"

export type StatusPillStatus =
  | "idle"
  | "waiting"
  | "running"
  | "completed"
  | "failed"
  | "approval"

const defaultLabels: Record<StatusPillStatus, string> = {
  idle: "Idle",
  waiting: "Waiting",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  approval: "Approval",
}

const pillStyles: Record<StatusPillStatus, string> = {
  idle: "border-border text-muted-foreground",
  waiting: "border-border text-muted-foreground",
  running: "border-amber-500/30 text-amber-600 dark:text-amber-400",
  completed: "border-emerald-500/30 text-emerald-600 dark:text-emerald-400",
  failed: "border-destructive/30 text-destructive",
  approval: "border-sky-500/30 text-sky-600 dark:text-sky-400",
}

const dotStyles: Record<StatusPillStatus, string> = {
  idle: "bg-muted-foreground",
  waiting: "bg-muted-foreground",
  running: "bg-amber-500 animate-pulse",
  completed: "bg-emerald-500",
  failed: "bg-destructive",
  approval: "bg-sky-500",
}

/** Small semantic chip communicating run or node status. */
function StatusPill({
  status,
  label,
  className,
  ...props
}: {
  status: StatusPillStatus
  /** Overrides the default label for the status. */
  label?: string
} & React.ComponentProps<"span">) {
  return (
    <span
      data-slot="status-pill"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        pillStyles[status],
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", dotStyles[status])}
      />
      {label ?? defaultLabels[status]}
    </span>
  )
}

export { StatusPill }
