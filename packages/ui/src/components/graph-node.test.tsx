import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GraphNode } from "@repo/ui/components/graph-node";

/**
 * Milestone F — AC10: the GraphNode presentational card.
 */

describe("AC10: GraphNode", () => {
  it("AC10: renders name, description, duration, badge, and the default pill label", () => {
    render(
      <GraphNode
        name="Intake"
        description="Reads the brief."
        status="completed"
        duration="2.7 s"
        badge="Fallback"
      />,
    );

    const node = screen.getByRole("group", { name: "Intake" });

    expect(node).toHaveAttribute("data-status", "completed");
    expect(within(node).getByText("Intake")).toBeVisible();
    expect(within(node).getByText("Completed")).toBeVisible();
    expect(within(node).getByText("Reads the brief.")).toBeVisible();
    expect(within(node).getByText("2.7 s")).toBeVisible();
    expect(within(node).getByText("Fallback")).toBeVisible();
  });

  it("AC10: a statusLabel override replaces the default label and omits optional text", () => {
    render(
      <GraphNode
        name="Synthesis"
        status="approval"
        statusLabel="Needs approval"
      />,
    );

    const node = screen.getByRole("group", { name: "Synthesis" });

    expect(node).toHaveAttribute("data-status", "approval");
    expect(within(node).getByText("Needs approval")).toBeVisible();
    expect(within(node).queryByText("Approval")).toBeNull();
    expect(within(node).queryByText("Fallback")).toBeNull();
    expect(within(node).queryByText("2.7 s")).toBeNull();
  });
});
