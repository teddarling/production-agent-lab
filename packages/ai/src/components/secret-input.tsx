"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"

import { Button } from "@repo/ai/components/button"
import { Input } from "@repo/ai/components/input"
import { cn } from "@repo/ai/lib/utils"

export interface SecretInputProps
  extends Omit<React.ComponentProps<"input">, "type"> {
  /** Accessible name of the toggle while the value is masked. */
  revealLabel: string
  /** Accessible name of the toggle while the value is visible. */
  concealLabel: string
}

/**
 * Masked text field with a trailing reveal/conceal toggle. Presentational and
 * uncontrolled beyond the toggle: the value flows through the native `value` /
 * `onChange` props, so the owner keeps full control of the secret.
 */
function SecretInput({
  className,
  revealLabel,
  concealLabel,
  ...props
}: SecretInputProps) {
  const [revealed, setRevealed] = React.useState(false)

  return (
    <div data-slot="secret-input" className="relative">
      <Input
        type={revealed ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        className={cn("pr-9 font-mono text-sm", className)}
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={revealed ? concealLabel : revealLabel}
        onClick={() => setRevealed((current) => !current)}
        className="absolute top-1/2 right-1 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
      >
        {revealed ? (
          <EyeOff aria-hidden="true" className="size-4" />
        ) : (
          <Eye aria-hidden="true" className="size-4" />
        )}
      </Button>
    </div>
  )
}

export { SecretInput }
