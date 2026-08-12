"use client"

import * as React from "react"

import { cn } from "@repo/ai/lib/utils"

export interface SegmentedControlOption<T extends string> {
  readonly value: T
  readonly label: string
}

export interface SegmentedControlProps<T extends string> {
  /** Accessible name for the radiogroup. */
  label: string
  /** Shared native radio `name` attribute. */
  name: string
  value: T
  onValueChange: (value: T) => void
  options: ReadonlyArray<SegmentedControlOption<T>>
  disabled?: boolean
  className?: string
}

/**
 * A single-select segmented control built on native radio inputs.
 *
 * Native radios (visually hidden inside their wrapping `<label>`) give correct
 * radiogroup semantics, keyboard behavior, and accessible names with no extra
 * JavaScript, and they are reliably testable in jsdom.
 */
function SegmentedControl<T extends string>({
  label,
  name,
  value,
  onValueChange,
  options,
  disabled = false,
  className,
}: SegmentedControlProps<T>): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-slot="segmented-control"
      className={cn(
        "grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/40 p-1",
        disabled && "opacity-50",
        className
      )}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            "cursor-pointer rounded-md px-1 py-1.5 text-center text-xs font-medium text-muted-foreground transition-colors select-none",
            "has-[:checked]:bg-background has-[:checked]:text-foreground has-[:checked]:shadow-xs",
            "has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
            disabled && "cursor-not-allowed"
          )}
        >
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={option.value}
            checked={value === option.value}
            disabled={disabled}
            onChange={() => onValueChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}

export { SegmentedControl }
