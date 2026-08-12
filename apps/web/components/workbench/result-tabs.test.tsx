import { roofingDemoRun } from "@repo/demo-data";
import { render, screen } from "@testing-library/react";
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
