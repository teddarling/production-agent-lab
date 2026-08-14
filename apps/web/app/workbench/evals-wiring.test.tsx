import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import WorkbenchPage from "@/app/workbench/page";
import {
  DEMO_COMPLETE_HOLD_MS,
  DEMO_PLAYBACK_WINDOW_MS,
} from "@/lib/demo-playback";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone H — AC16: the Evals tab is populated end-to-end once the recorded
 * demo resolves.
 *
 * The demo schedules real `setTimeout`s, so this suite drives fake timers and
 * never uses `findBy*`/`waitFor` (which would race the faked clock) — the same
 * arrangement as `demo-mode.test.tsx`. `fetch` is stubbed so nothing can reach
 * the network.
 */

const { demo: demoCopy, tabs } = workbenchContent;

const evalsTab = tabs.find((tab) => tab.id === "evals");

if (evalsTab === undefined) {
  throw new Error("The workbench content is missing the evals tab");
}

beforeEach(() => {
  vi.useFakeTimers();
  // Testing Library drains its microtask queue with a real `setTimeout(0)` and
  // only advances the clock when it detects *jest* fake timers (it has no
  // vitest branch). Without this shim every `userEvent` interaction would hang
  // on the faked clock.
  vi.stubGlobal("jest", {
    advanceTimersByTime: vi.advanceTimersByTime.bind(vi),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderWorkbench = () => {
  vi.stubGlobal("fetch", vi.fn());

  const user = userEvent.setup({
    advanceTimers: vi.advanceTimersByTime.bind(vi),
  });
  render(<WorkbenchPage />);

  return { user };
};

const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const queryEvalsRegion = () =>
  screen.queryByRole("region", { name: "Eval results" });

describe("H-AC16: the Evals tab is wired to the recorded demo run", () => {
  it("H-AC16: before any run the Evals tab shows its empty state", async () => {
    const { user } = renderWorkbench();

    await user.click(screen.getByRole("tab", { name: evalsTab.label }));

    expect(screen.getByText(evalsTab.emptyTitle)).toBeVisible();
    expect(queryEvalsRegion()).toBeNull();
  });

  it("H-AC16: after the recorded demo finishes the Evals tab shows the eval panel", async () => {
    const { user } = renderWorkbench();

    await user.click(
      screen.getByRole("button", { name: demoCopy.tryButton }),
    );
    advance(DEMO_PLAYBACK_WINDOW_MS);
    advance(DEMO_COMPLETE_HOLD_MS);

    await user.click(screen.getByRole("tab", { name: evalsTab.label }));

    const region = queryEvalsRegion();
    if (region === null) {
      throw new Error("Expected the eval results region to be rendered");
    }

    expect(
      within(region).getByRole("progressbar", { name: "Completeness" }),
    ).toHaveAttribute("aria-valuenow", "92");
  });
});
