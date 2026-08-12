import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "@repo/ai/components/segmented-control";
import type { SegmentedControlOption } from "@repo/ai/components/segmented-control";

/**
 * Milestone C — AC6: the SegmentedControl presentational primitive.
 *
 * The fixture options are deliberately app-agnostic: this package must not
 * know about the workbench's strategy catalog.
 */

type Fixture = "one" | "two" | "three" | "four";

const OPTIONS: ReadonlyArray<SegmentedControlOption<Fixture>> = [
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
  { value: "three", label: "Three" },
  { value: "four", label: "Four" },
];

const renderControl = (
  overrides: {
    value?: Fixture;
    disabled?: boolean;
    onValueChange?: (value: Fixture) => void;
  } = {},
) => {
  const onValueChange = overrides.onValueChange ?? vi.fn();

  render(
    <SegmentedControl
      label="Fixture"
      name="fixture"
      value={overrides.value ?? "two"}
      onValueChange={onValueChange}
      options={OPTIONS}
      disabled={overrides.disabled}
    />,
  );

  return { onValueChange };
};

describe("AC6: SegmentedControl", () => {
  it("AC6: renders one radiogroup with the given accessible name", () => {
    renderControl();

    expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
    expect(screen.getByRole("radiogroup", { name: "Fixture" })).toBeVisible();
  });

  it("AC6: renders exactly one radio per option, in order, named by its label", () => {
    renderControl();

    const group = screen.getByRole("radiogroup", { name: "Fixture" });
    const radios = within(group).getAllByRole("radio");

    expect(radios).toHaveLength(OPTIONS.length);
    radios.forEach((radio, index) => {
      expect(radio).toHaveAccessibleName(OPTIONS[index]?.label ?? "");
    });
  });

  it("AC6: checks only the radio matching the current value", () => {
    renderControl({ value: "three" });

    expect(screen.getByRole("radio", { name: "Three" })).toBeChecked();
    for (const label of ["One", "Two", "Four"]) {
      expect(screen.getByRole("radio", { name: label })).not.toBeChecked();
    }
  });

  it("AC6: clicking an unchecked radio calls onValueChange once with its value", async () => {
    const user = userEvent.setup();
    const { onValueChange } = renderControl({ value: "two" });

    await user.click(screen.getByRole("radio", { name: "Four" }));

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("four");
  });

  it("AC6: when disabled, every radio is disabled and clicking changes nothing", async () => {
    const user = userEvent.setup();
    const { onValueChange } = renderControl({ value: "two", disabled: true });

    const group = screen.getByRole("radiogroup", { name: "Fixture" });
    for (const radio of within(group).getAllByRole("radio")) {
      expect(radio).toBeDisabled();
    }

    await user.click(screen.getByRole("radio", { name: "One" }));

    expect(onValueChange).not.toHaveBeenCalled();
  });
});
