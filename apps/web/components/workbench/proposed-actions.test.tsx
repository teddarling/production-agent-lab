import type { ProposedAction } from "@repo/contracts";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProposedActionsPanel } from "@/components/workbench/proposed-actions";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone J — AC14: the read-only approval surface.
 */

const { approval } = workbenchContent;

const ACTIONS: ReadonlyArray<ProposedAction> = [
  {
    id: "act-1",
    type: "send_sms",
    description: "Send the customer a follow-up SMS with the estimate link.",
    integration: "Twilio",
  },
  {
    id: "act-2",
    type: "change_crm_opportunity",
    description: "Move the JobNimbus opportunity to Estimate Sent.",
  },
];

const region = () => screen.getByRole("region", { name: approval.regionLabel });

describe("J-AC14: ProposedActionsPanel", () => {
  it("J-AC14: the approval copy block holds the pinned strings", () => {
    expect(approval.regionLabel).toBe("Approval gate");
    expect(approval.heading).toBe("Awaiting approval");
    expect(approval.description).toBe(
      "This run paused at the approval gate. Nothing reaches an external system until these actions are approved.",
    );
    expect(approval.listLabel).toBe("Proposed actions");
    expect(approval.integrationPrefix).toBe("via");
  });

  it("J-AC14: renders a named region with the heading, count, and description", () => {
    render(<ProposedActionsPanel actions={ACTIONS} />);

    const panel = region();

    expect(
      within(panel).getByRole("heading", { name: approval.heading }),
    ).toBeVisible();
    expect(within(panel).getByText("2 proposed actions")).toBeVisible();
    expect(within(panel).getByText(approval.description)).toBeVisible();
  });

  it("J-AC14: lists one item per action with its type id and description", () => {
    render(<ProposedActionsPanel actions={ACTIONS} />);

    const list = screen.getByRole("list", { name: approval.listLabel });
    const items = within(list).getAllByRole("listitem");

    expect(items).toHaveLength(2);

    for (const action of ACTIONS) {
      expect(within(list).getByText(action.type)).toBeVisible();
      expect(within(list).getByText(action.description)).toBeVisible();
    }
  });

  it("J-AC14: shows the integration line only for the action that has one", () => {
    render(<ProposedActionsPanel actions={ACTIONS} />);

    expect(screen.getAllByText("via Twilio")).toHaveLength(1);
  });

  it("J-AC14: uses the singular count for a single action", () => {
    const [first] = ACTIONS;
    if (first === undefined) throw new Error("fixture");

    render(<ProposedActionsPanel actions={[first]} />);

    expect(within(region()).getByText("1 proposed action")).toBeVisible();
  });
});
