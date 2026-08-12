"use client"

import * as React from "react"
import { X } from "lucide-react"

import { Button } from "@repo/ai/components/button"
import { cn } from "@repo/ai/lib/utils"

export interface DrawerProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  /** Accessible name of the X close button. Default: "Close". */
  closeLabel?: string
  footer?: React.ReactNode
  children: React.ReactNode
  /** Extends the panel element's classes. */
  className?: string
}

/**
 * Controlled right-side sheet. Deliberately minimal for v0.1: no portal, no
 * focus trap, no body scroll lock. Escape, the close button, the overlay
 * click, and any footer action are the close paths.
 */
function Drawer({ open, ...props }: DrawerProps) {
  // The panel mounts only while open, so its focus effect re-runs on reopen
  // and closed content is absent from the DOM rather than merely hidden.
  return open ? <DrawerPanel {...props} /> : null
}

function DrawerPanel({
  onClose,
  title,
  description,
  closeLabel = "Close",
  footer,
  children,
  className,
}: Omit<DrawerProps, "open">) {
  const panelRef = React.useRef<HTMLDivElement>(null)
  const titleId = React.useId()
  const descriptionId = React.useId()

  React.useEffect(() => {
    panelRef.current?.focus()
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        data-slot="drawer-overlay"
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description === undefined ? undefined : descriptionId}
        tabIndex={-1}
        data-slot="drawer"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onClose()
          }
        }}
        className={cn(
          "relative flex h-full w-full max-w-md flex-col border-l border-border bg-background shadow-lg outline-none",
          className
        )}
      >
        <div className="relative border-b border-border px-5 py-4 pr-14">
          <h2 id={titleId} className="text-sm font-semibold">
            {title}
          </h2>
          {description === undefined ? null : (
            <p
              id={descriptionId}
              className="mt-1 text-sm text-muted-foreground"
            >
              {description}
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={closeLabel}
            onClick={onClose}
            className="absolute top-3 right-4 text-muted-foreground hover:text-foreground"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

        {footer === undefined ? null : (
          <div className="border-t border-border px-5 py-4">{footer}</div>
        )}
      </div>
    </div>
  )
}

export { Drawer }
