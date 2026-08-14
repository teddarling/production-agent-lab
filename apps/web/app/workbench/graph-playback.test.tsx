import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Workbench } from "@/components/workbench/workbench";
import {
  DEMO_COMPLETE_HOLD_MS,
  DEMO_PLAYBACK_WINDOW_MS,
} from "@/lib/demo-playback";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone F — AC17: the Graph tab is live during and after demo playback.
 *
 * Playback schedules real `setTimeout`s, so this drives fake timers and never
 * uses `findBy*`/`waitFor` (which would race the faked clock).
 */

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const graphRegion = () =>
  screen.getByRole("region", { name: "Workflow graph" });

describe("AC17: the graph during recorded demo playback", () => {
  it("AC17: the graph appears on the first revealed event and completes with playback", () => {
    render(<Workbench />);

    fireEvent.click(
      screen.getByRole("button", { name: workbenchContent.demo.tryButton }),
    );

    expect(
      within(graphRegion()).getByRole("group", { name: "Intake" }),
    ).toBeInTheDocument();

    advance(DEMO_PLAYBACK_WINDOW_MS);
    advance(DEMO_COMPLETE_HOLD_MS);

    expect(
      within(
        within(graphRegion()).getByRole("group", { name: "Approval Gate" }),
      ).getByText("Completed"),
    ).toBeVisible();
  });
});
