import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Progress } from "./progress";

/**
 * Milestone E — AC14: the reusable determinate progress bar.
 */

describe("AC14: Progress", () => {
  it("AC14: exposes progressbar semantics named by the label prop", () => {
    render(<Progress value={6} max={26} label="Demo playback progress" />);

    const bar = screen.getByRole("progressbar", {
      name: "Demo playback progress",
    });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "26");
    expect(bar).toHaveAttribute("aria-valuenow", "6");
  });

  it("AC14: clamps a value above max down to max", () => {
    render(<Progress value={40} max={26} label="Overshooting" />);

    expect(screen.getByRole("progressbar", { name: "Overshooting" })).toHaveAttribute(
      "aria-valuenow",
      "26",
    );
  });

  it("AC14: clamps a negative value up to zero", () => {
    render(<Progress value={-5} max={26} label="Undershooting" />);

    expect(
      screen.getByRole("progressbar", { name: "Undershooting" }),
    ).toHaveAttribute("aria-valuenow", "0");
  });

  it("AC14: reports zero progress when max is zero", () => {
    render(<Progress value={3} max={0} label="Empty scale" />);

    const bar = screen.getByRole("progressbar", { name: "Empty scale" });
    expect(bar).toHaveAttribute("aria-valuemax", "0");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
  });
});
