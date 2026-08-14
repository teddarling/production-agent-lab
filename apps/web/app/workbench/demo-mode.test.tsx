import type { AgentRunResult } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import WorkbenchPage from "@/app/workbench/page";
import {
  DEMO_COMPLETE_HOLD_MS,
  DEMO_PLAYBACK_WINDOW_MS,
  playbackDelaysMs,
} from "@/lib/demo-playback";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone E — AC15–AC22: the "Try Recorded Demo" flow on /workbench.
 *
 * The demo schedules real `setTimeout`s, so these tests drive fake timers and
 * never use `findBy*`/`waitFor` (which would race the faked clock). `fetch` is
 * stubbed before every render so AC19 can assert it is never called.
 */

const { demo: demoCopy, brief: briefCopy, status: statusCopy } =
  workbenchContent;

const trace = roofingDemoRun.result.trace;

const at = <T,>(items: ReadonlyArray<T>, index: number): T => {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Expected an element at index ${index}`);
  }
  return item;
};

const liveFailure: AgentRunResult = {
  id: "run_live_fixture",
  status: "failed",
  usage: {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    durationMs: 0,
  },
  trace: [],
  error: {
    code: "runtime_not_integrated",
    message: "The agent runtime is not integrated yet.",
  },
};

const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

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

const renderWorkbench = (impl?: () => Promise<Response>) => {
  const fetchMock = impl === undefined ? vi.fn() : vi.fn(impl);
  vi.stubGlobal("fetch", fetchMock);

  const user = userEvent.setup({
    advanceTimers: vi.advanceTimersByTime.bind(vi),
  });
  render(<WorkbenchPage />);

  return { fetchMock, user };
};

const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const tryDemoButton = () =>
  screen.getByRole("button", { name: demoCopy.tryButton });

const runButton = () =>
  screen.getByRole("button", { name: briefCopy.runButton });

const briefTextbox = () =>
  screen.getByRole("textbox", { name: briefCopy.label });

const demoPanel = () =>
  screen.getByRole("region", { name: demoCopy.panelHeading });

const queryDemoPanel = () =>
  screen.queryByRole("region", { name: demoCopy.panelHeading });

const progressBar = () =>
  within(demoPanel()).getByRole("progressbar", {
    name: demoCopy.progressLabel,
  });

const feedItems = () =>
  within(
    within(demoPanel()).getByRole("list", { name: demoCopy.feedLabel }),
  ).getAllByRole("listitem");

describe("AC15: the demo entry point", () => {
  it("AC15: renders an enabled Try Recorded Demo button with an empty brief", () => {
    renderWorkbench();

    expect(briefTextbox()).toHaveValue("");
    expect(tryDemoButton()).toBeEnabled();
  });

  it("AC15: shows no demo panel before the demo is started", () => {
    renderWorkbench();

    expect(queryDemoPanel()).toBeNull();
  });
});

describe("AC16: starting the recorded demo", () => {
  it("AC16: fills the brief, marks the run running, and locks the controls", async () => {
    const { user } = renderWorkbench();

    await user.click(tryDemoButton());

    expect(briefTextbox()).toHaveValue(roofingDemoRun.brief);
    expect(screen.getByRole("status")).toHaveTextContent(statusCopy.running);
    expect(runButton()).toBeDisabled();
    expect(tryDemoButton()).toBeDisabled();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(4);
    for (const radio of radios) {
      expect(radio).toBeDisabled();
    }
  });

  it("AC16: reveals the panel with the notice, progress at 1 of 26, and one feed row", async () => {
    const { user } = renderWorkbench();

    await user.click(tryDemoButton());

    const panel = demoPanel();
    expect(within(panel).getByText(demoCopy.playingNotice)).toBeVisible();

    const bar = progressBar();
    expect(bar).toHaveAttribute("aria-valuemax", "26");
    expect(bar).toHaveAttribute("aria-valuenow", "1");

    expect(within(panel).getByText("Event 1 of 26")).toBeVisible();

    const items = feedItems();
    expect(items).toHaveLength(1);
    expect(at(items, 0)).toHaveTextContent(at(trace, 0).label);
  });
});

describe("AC17: timed reveal of the recorded trace", () => {
  it("AC17: reveals exactly the scheduled prefix, then the full trace", async () => {
    const { user } = renderWorkbench();
    const delays = playbackDelaysMs(trace);

    await user.click(tryDemoButton());

    advance(at(delays, 5));

    expect(feedItems()).toHaveLength(6);
    expect(progressBar()).toHaveAttribute("aria-valuenow", "6");
    expect(at(feedItems(), 5)).toHaveTextContent(at(trace, 5).label);

    advance(DEMO_PLAYBACK_WINDOW_MS - at(delays, 5));

    expect(feedItems()).toHaveLength(26);
    expect(progressBar()).toHaveAttribute("aria-valuenow", "26");
    expect(
      within(demoPanel()).getByText(demoCopy.playingNotice),
    ).toBeVisible();
    expect(within(demoPanel()).getByText("Event 26 of 26")).toBeVisible();
  });
});

describe("AC18: the finished demo hands the recorded result to the tabs", () => {
  it("AC18: swaps the panel to the done state, completes the run, and fills the JSON tab", async () => {
    const { user } = renderWorkbench();

    await user.click(tryDemoButton());
    advance(DEMO_PLAYBACK_WINDOW_MS);
    advance(DEMO_COMPLETE_HOLD_MS);

    const panel = demoPanel();
    expect(within(panel).getByText(demoCopy.finishedNotice)).toBeVisible();
    expect(
      within(panel).getByRole("button", { name: demoCopy.runLiveButton }),
    ).toBeVisible();
    expect(
      within(panel).queryByRole("list", { name: demoCopy.feedLabel }),
    ).toBeNull();
    expect(within(panel).queryByRole("progressbar")).toBeNull();

    expect(screen.getByRole("status")).toHaveTextContent(
      statusCopy.completed,
    );

    await user.click(screen.getByRole("tab", { name: "JSON" }));

    expect(screen.getByText(/run-demo-roofing-001/)).toBeVisible();
  });
});

describe("AC19: the demo never touches the network", () => {
  it("AC19: fetch is not called at any point from click through completion", async () => {
    const { fetchMock, user } = renderWorkbench();

    await user.click(tryDemoButton());
    expect(fetchMock).not.toHaveBeenCalled();

    advance(DEMO_PLAYBACK_WINDOW_MS);
    expect(fetchMock).not.toHaveBeenCalled();

    advance(DEMO_COMPLETE_HOLD_MS);
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("tab", { name: "JSON" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("AC20: the post-demo BYOK affordance", () => {
  it("AC20: Run Live With Your API Key opens the API keys drawer", async () => {
    const { user } = renderWorkbench();

    await user.click(tryDemoButton());
    advance(DEMO_PLAYBACK_WINDOW_MS);
    advance(DEMO_COMPLETE_HOLD_MS);

    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(
      within(demoPanel()).getByRole("button", {
        name: demoCopy.runLiveButton,
      }),
    );

    expect(screen.getByRole("dialog", { name: "API keys" })).toBeVisible();
  });
});

describe("AC21: replaying the demo", () => {
  it("AC21: a second Try Recorded Demo click restarts playback at event 1", async () => {
    const { user } = renderWorkbench();

    await user.click(tryDemoButton());
    advance(DEMO_PLAYBACK_WINDOW_MS);
    advance(DEMO_COMPLETE_HOLD_MS);

    await user.click(tryDemoButton());

    expect(within(demoPanel()).getByText("Event 1 of 26")).toBeVisible();
    expect(feedItems()).toHaveLength(1);
    expect(progressBar()).toHaveAttribute("aria-valuenow", "1");
  });
});

describe("AC22: a live run clears the demo panel", () => {
  it("AC22: starting a live run after a demo removes the Recorded demo region", async () => {
    const { user } = renderWorkbench(async () => jsonResponse(liveFailure));

    await user.click(tryDemoButton());
    advance(DEMO_PLAYBACK_WINDOW_MS);
    advance(DEMO_COMPLETE_HOLD_MS);

    expect(demoPanel()).toBeVisible();

    await user.click(runButton());

    expect(queryDemoPanel()).toBeNull();

    // Let the stubbed run settle so no state update escapes the test.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  });
});
