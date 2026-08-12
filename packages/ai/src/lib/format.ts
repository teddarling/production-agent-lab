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

const pad = (value: number, length: number): string =>
  String(value).padStart(length, "0")

/**
 * UTC wall-clock time with millisecond precision (`HH:MM:SS.mmm`) for trace
 * rows. UTC getters keep the output deterministic regardless of the host
 * timezone. Unparseable input is returned unchanged — honest degradation on a
 * debugging surface.
 */
export function formatEventTimestamp(isoTimestamp: string): string {
  const parsed = Date.parse(isoTimestamp)

  if (Number.isNaN(parsed)) {
    return isoTimestamp
  }

  const date = new Date(parsed)

  return `${pad(date.getUTCHours(), 2)}:${pad(date.getUTCMinutes(), 2)}:${pad(
    date.getUTCSeconds(),
    2
  )}.${pad(date.getUTCMilliseconds(), 3)}`
}
