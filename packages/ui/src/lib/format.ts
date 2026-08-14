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

/**
 * A score fraction (0–1) as a whole-percent string, e.g. `0.92` → `"92%"`.
 * Non-finite input and out-of-range values clamp into `0–1`, so a malformed
 * score can never render `NaN%`.
 */
export function formatPercent(score: number): string {
  const safe = Number.isFinite(score) ? score : 0
  const clamped = Math.min(Math.max(safe, 0), 1)

  return `${String(Math.round(clamped * 100))}%`
}

/**
 * A score-fraction delta as signed percentage points with one decimal, e.g.
 * `0.04` → `"+4.0 pts"`. Non-finite input is treated as zero, and a delta that
 * rounds to nothing reads `"+0.0 pts"` rather than `"-0.0 pts"`.
 */
export function formatScoreDelta(delta: number): string {
  const safe = Number.isFinite(delta) ? delta : 0
  const fixed = (safe * 100).toFixed(1)
  const text = fixed === "-0.0" ? "0.0" : fixed

  return `${text.startsWith("-") ? "" : "+"}${text} pts`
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
