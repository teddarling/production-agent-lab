import { describe, expect, it } from "vitest";

import { formatDurationMs } from "@repo/ai/lib/format";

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
