import { roofingDemoRun } from "@repo/demo-data";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WorkflowGraph } from "@/components/workbench/workflow-graph";

/**
 * Milestone F — AC11–AC14: the graph composition over the recorded trace.
 *
 * Nodes are queried semantically by their `group` role and accessible name;
 * pill/duration text is always asserted inside a node so duplicates across the
 * graph cannot make an assertion pass by accident.
 */

const trace = roofingDemoRun.result.trace;

const NODE_NAMES = [
  "Intake",
  "AI Architect",
  "Automation Architect",
  "Integration Architect",
  "Synthesis",
  "Approval Gate",
] as const;

/** Matches any duration this graph can render ("412 ms", "2.7 s", "1m 17s"). */
const DURATION_TEXT = /^(\d+ ms|\d+\.\d+ s|\d+m \d+s)$/;

const graphRegion = () =>
  screen.getByRole("region", { name: "Workflow graph" });

const node = (name: string) =>
  within(graphRegion()).getByRole("group", { name });

describe("AC11: the graph of a fully completed run", () => {
  it("AC11: renders the region with exactly the six named nodes", () => {
    render(<WorkflowGraph trace={trace} />);

    const groups = within(graphRegion()).getAllByRole("group");

    expect(groups).toHaveLength(6);
    for (const name of NODE_NAMES) {
      expect(node(name)).toBeInTheDocument();
    }
  });

  it("AC11: every node reads Completed with the recorded durations", () => {
    render(<WorkflowGraph trace={trace} />);

    for (const name of NODE_NAMES) {
      expect(within(node(name)).getByText("Completed")).toBeVisible();
    }

    expect(within(node("Intake")).getByText("2.7 s")).toBeVisible();
    expect(
      within(node("Automation Architect")).getByText("8.9 s"),
    ).toBeVisible();
  });

  it("AC11: only the automation architect carries the fallback badge", () => {
    render(<WorkflowGraph trace={trace} />);

    expect(
      within(node("Automation Architect")).getByText("Fallback"),
    ).toBeVisible();

    for (const name of NODE_NAMES) {
      if (name !== "Automation Architect") {
        expect(within(node(name)).queryByText("Fallback")).toBeNull();
      }
    }
  });
});

describe("AC12: the graph mid-run, just after the fallback", () => {
  it("AC12: shows running/fallback, waiting, and completed nodes side by side", () => {
    render(<WorkflowGraph trace={trace.slice(0, 13)} />);

    const automation = node("Automation Architect");
    expect(within(automation).getByText("Running")).toBeVisible();
    expect(within(automation).getByText("Fallback")).toBeVisible();

    const synthesis = node("Synthesis");
    expect(within(synthesis).getByText("Waiting")).toBeVisible();
    expect(within(synthesis).queryByText(DURATION_TEXT)).toBeNull();

    const intake = node("Intake");
    expect(within(intake).getByText("Completed")).toBeVisible();
    expect(within(intake).getByText("2.7 s")).toBeVisible();
  });
});

describe("AC13: the pending approval gate", () => {
  it("AC13: the Approval Gate node reads Needs approval", () => {
    render(<WorkflowGraph trace={trace.slice(0, 25)} />);

    expect(
      within(node("Approval Gate")).getByText("Needs approval"),
    ).toBeVisible();
  });
});

describe("AC14: topology copy", () => {
  it("AC14: the parallel caption appears exactly once", () => {
    render(<WorkflowGraph trace={trace} />);

    expect(screen.getAllByText("Runs in parallel")).toHaveLength(1);
  });

  it("AC14: the topology summary is available to screen readers", () => {
    render(<WorkflowGraph trace={trace} />);

    expect(
      screen.getByText(
        "Intake fans out to three architects in parallel; Synthesis merges their plans and hands off to the Approval Gate.",
      ),
    ).toBeInTheDocument();
  });
});
