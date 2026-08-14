import * as React from "react"

import { cn } from "@repo/ui/lib/utils"

/** Quiet dashed placeholder panel for a surface with no data yet. */
function EmptyState({
  title,
  description,
  className,
  ...props
}: {
  title: string
  description: string
} & React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border p-10 text-center",
        className
      )}
      {...props}
    >
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

export { EmptyState }
