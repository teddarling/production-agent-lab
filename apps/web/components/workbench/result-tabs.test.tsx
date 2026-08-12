import { roofingDemoRun } from "@repo/demo-data";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ResultTabs } from "@/components/workbench/result-tabs";

/**
 * Milestone F — AC15: the Graph tab swaps its empty state for the graph as
 * soon as a trace is visible. Graph is the default active tab, so no tab
 * interaction is needed.
 */

const EMPTY_TITLE = "No workflow graph yet";

const queryGraphRegion = () =>
  screen.queryByRole("region", { name: "Workflow graph" });

describe("AC15: ResultTabs graph tab wiring", () => {
  it("AC15: an empty trace keeps the graph empty state", () => {
    render(<ResultTabs trace={[]} />);

    expect(screen.getByText(EMPTY_TITLE)).toBeVisible();
    expect(queryGraphRegion()).toBeNull();
  });

  it("AC15: a non-empty trace renders the workflow graph instead", () => {
    render(<ResultTabs trace={roofingDemoRun.result.trace} />);

    expect(queryGraphRegion()).not.toBeNull();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Milestone G — AC14: the Trace tab swaps its empty state for the trace viewer
// as soon as a trace is visible. Radix unmounts inactive tab content, so every
// assertion happens after the tab is activated.
// ---------------------------------------------------------------------------

const TRACE_EMPTY_TITLE = "No trace events yet";

const activateTraceTab = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: "Trace" }));
};

const queryTraceRegion = () =>
  screen.queryByRole("region", { name: "Run trace" });

describe("G-AC14: ResultTabs trace tab wiring", () => {
  it("G-AC14: an empty trace keeps the trace empty state", async () => {
    render(<ResultTabs trace={[]} />);
    await activateTraceTab();

    expect(screen.getByText(TRACE_EMPTY_TITLE)).toBeVisible();
    expect(queryTraceRegion()).toBeNull();
  });

  it("G-AC14: a non-empty trace renders the trace viewer instead", async () => {
    render(<ResultTabs trace={roofingDemoRun.result.trace} />);
    await activateTraceTab();

    expect(queryTraceRegion()).not.toBeNull();
    expect(screen.queryByText(TRACE_EMPTY_TITLE)).toBeNull();
  });
});
