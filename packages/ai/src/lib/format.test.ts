import { describe, expect, it } from "vitest";

import { formatDurationMs, formatEventTimestamp } from "@repo/ai/lib/format";

/**
 * Milestone F — AC9: the shared duration formatter.
 *
 * Inputs are pinned to values that are unambiguous under float rounding (no
 * `.x5` second boundaries).
 */

const CASES: ReadonlyArray<readonly [number, string]> = [
  [0, "0 ms"],
  [-5, "0 ms"],
  [Number.NaN, "0 ms"],
  [412, "412 ms"],
  [999, "999 ms"],
  [1000, "1.0 s"],
  [2668, "2.7 s"],
  [8884, "8.9 s"],
  [59900, "59.9 s"],
  [60000, "1m 0s"],
  [77052, "1m 17s"],
];

describe("AC9: formatDurationMs", () => {
  it.each(CASES)("AC9: formats %p as %p", (input, expected) => {
    expect(formatDurationMs(input)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// Milestone G — AC1: the shared trace timestamp formatter. Numbering restarts
// per milestone, so these cases are labelled `G-AC1`.
//
// Output is UTC wall-clock time with millisecond precision, so the expectations
// hold regardless of the test machine's timezone.
// ---------------------------------------------------------------------------

const TIMESTAMP_CASES: ReadonlyArray<readonly [string, string]> = [
  ["2026-08-05T14:03:12.000Z", "14:03:12.000"],
  ["2026-08-05T14:03:16.104Z", "14:03:16.104"],
  ["2026-08-05T23:59:59.999Z", "23:59:59.999"],
  ["2026-08-05T04:05:06.007Z", "04:05:06.007"],
  ["not-a-timestamp", "not-a-timestamp"],
];

describe("G-AC1: formatEventTimestamp", () => {
  it.each(TIMESTAMP_CASES)(
    "G-AC1: formats %p as %p",
    (input, expected) => {
      expect(formatEventTimestamp(input)).toBe(expected);
    },
  );
});
