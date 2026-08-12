/**
 * Pure display formatters shared by the workbench surfaces.
 *
 * No React, no IO — safe to import from anywhere.
 */

const MS_PER_SECOND = 1000
const MS_PER_MINUTE = 60_000

/**
 * Human-readable duration: milliseconds under a second, one decimal of
 * seconds under a minute, then `m s`. Non-finite and negative inputs clamp
 * to zero so a malformed trace can never render `NaN`.
 */
export function formatDurationMs(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0

  if (safe < MS_PER_SECOND) {
    return `${String(Math.round(safe))} ms`
  }

  if (safe < MS_PER_MINUTE) {
    return `${(safe / MS_PER_SECOND).toFixed(1)} s`
  }

  const minutes = Math.floor(safe / MS_PER_MINUTE)
  const seconds = Math.floor((safe % MS_PER_MINUTE) / MS_PER_SECOND)

  return `${String(minutes)}m ${String(seconds)}s`
}
