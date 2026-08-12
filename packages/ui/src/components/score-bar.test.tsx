import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScoreBar } from "./score-bar";

/**
 * Milestone H — AC3/AC4: the reusable metric score row.
 *
 * `ScoreBar` renders an `li`, so every case is mounted inside a `ul` to keep
 * the `listitem` role valid.
 */

const renderBar = (label: string, score: number) =>
  render(
    <ul>
      <ScoreBar label={label} score={score} />
    </ul>,
  );

describe("H-AC3: ScoreBar semantics", () => {
  it("H-AC3: exposes a listitem with the label, the percent, and progressbar semantics", () => {
    renderBar("Completeness", 0.92);

    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("Completeness");
    expect(row).toHaveTextContent("92%");

    const bar = screen.getByRole("progressbar", { name: "Completeness" });
    expect(bar).toHaveAttribute("aria-valuenow", "92");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
  });
});

describe("H-AC4: ScoreBar clamping", () => {
  const CASES: ReadonlyArray<readonly [number, string, string]> = [
    [1.4, "100%", "100"],
    [-0.3, "0%", "0"],
    [Number.NaN, "0%", "0"],
  ];

  it.each(CASES)(
    "H-AC4: a score of %p renders %p and aria-valuenow %p",
    (score, text, valueNow) => {
      renderBar("Groundedness", score);

      expect(screen.getByText(text)).toBeVisible();
      expect(
        screen.getByRole("progressbar", { name: "Groundedness" }),
      ).toHaveAttribute("aria-valuenow", valueNow);
    },
  );
});
