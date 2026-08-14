import type {
  ApprovalRequiredAgentRunResult,
  CompletedAgentRunResult,
  FailedAgentRunResult,
  ProposedAction,
} from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BriefForm } from "@/components/workbench/brief-form";
import { Workbench } from "@/components/workbench/workbench";
import type { RunState } from "@/lib/run-machine";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone J — AC15, AC16: the approval phase renders the proposed actions,
 * and the full client flow reaches it from a stubbed 200 response.
 */

const { approval: approvalCopy } = workbenchContent;

const recorded = roofingDemoRun.result;
if (recorded.status !== "completed") {
  throw new Error("fixture: the recorded run must be completed");
}
const output = recorded.output;

const usage = {
  inputTokens: 10,
  outputTokens: 5,
  totalTokens: 15,
  durationMs: 100,
};

const proposedActions: ProposedAction[] = [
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

const approvalResult: ApprovalRequiredAgentRunResult = {
  id: "run-appr-1",
  status: "approval_required",
  output,
  usage,
  trace: [],
  proposedActions,
};

const completedResult: CompletedAgentRunResult = {
  id: "run-completed-1",
  status: "completed",
  output,
  usage,
  trace: [],
};

const failedResult: FailedAgentRunResult = {
  id: "run-failed-1",
  status: "failed",
  usage,
  trace: [],
  error: { code: "ALL_MODELS_FAILED", message: "Every configured model failed." },
};

const renderBriefForm = (state: RunState) =>
  render(
    <BriefForm
      brief="A brief."
      onBriefChange={() => undefined}
      onUseExample={() => undefined}
      onTryDemo={() => undefined}
      onRun={() => undefined}
      state={state}
    />,
  );

const approvalRegion = () =>
  screen.queryByRole("region", { name: approvalCopy.regionLabel });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("J-AC15: the approval phase shows the panel", () => {
  it("J-AC15: the approval fixture is strict-contract valid", () => {
    expect(AgentRunResultSchema.safeParse(approvalResult).success).toBe(true);
  });

  it("J-AC15: BriefForm in the approval phase lists both actions and shows the approval status", () => {
    renderBriefForm({ phase: "approval", result: approvalResult });

    const region = approvalRegion();
    expect(region).not.toBeNull();
    if (region === null) return;

    for (const action of proposedActions) {
      expect(within(region).getByText(action.description)).toBeVisible();
    }

    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.approval,
    );
  });

  it.each<[string, RunState]>([
    ["idle", { phase: "idle" }],
    ["running", { phase: "running" }],
    ["completed", { phase: "completed", result: completedResult }],
    [
      "failed",
      {
        phase: "failed",
        result: failedResult,
        error: failedResult.error,
      },
    ],
  ])("J-AC15: the %s phase renders no Approval gate region", (_name, state) => {
    renderBriefForm(state);

    expect(approvalRegion()).toBeNull();
  });
});

describe("J-AC16: the client flow reaches the approval surface", () => {
  it("J-AC16: a stubbed approval_required response shows the status and every action", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(approvalResult), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    render(<Workbench />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "Peak Ridge Roofing needs an intake workflow.",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );

    await screen.findByRole("region", { name: approvalCopy.regionLabel });

    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.approval,
    );

    const region = approvalRegion();
    expect(region).not.toBeNull();
    if (region === null) return;

    for (const action of proposedActions) {
      expect(within(region).getByText(action.description)).toBeVisible();
    }
  });
});
