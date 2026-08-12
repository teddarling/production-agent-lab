import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AgentRunResultSchema,
  ApprovalRequiredAgentRunResultSchema,
  CompletedAgentRunResultSchema,
  FailedAgentRunResultSchema,
  PROPOSED_ACTION_TYPES,
  ProposedActionTypeSchema,
  ProposedActionSchema,
  type AgentRunResult,
  type ApprovalRequiredAgentRunResult,
  type CompletedAgentRunResult,
  type FailedAgentRunResult,
  type ProposedAction,
} from "../src/index.js";

const completeArchitecture = {
  executiveSummary: "Coordinate lead follow-up while preserving human control.",
  businessRequirements: [
    "Respond promptly to new leads",
    "Require approval before customer contact",
  ],
  architecture: {
    frontend: ["Next.js workbench"],
    backend: ["Deterministic agent workflow"],
    data: ["GoHighLevel CRM"],
    infrastructure: ["Cloud-hosted TypeScript services"],
  },
  agents: [
    {
      name: "Intake Analyzer",
      responsibility: "Extract structured business requirements",
    },
  ],
  automations: ["Draft a follow-up message after a lead arrives"],
  integrations: ["GoHighLevel"],
  humanApprovalPoints: ["Approve an outbound customer message"],
  risks: ["A stale lead status could cause inappropriate outreach"],
  implementationPlan: [
    {
      phase: "Pilot",
      deliverables: ["Typed integration boundary", "Approval policy"],
    },
  ],
};

const usage = {
  inputTokens: 100,
  outputTokens: 200,
  totalTokens: 300,
  durationMs: 850,
  estimatedCost: 0.012,
};

const trace = [
  {
    id: "trace-complete",
    timestamp: "2026-08-12T15:30:00.000Z",
    type: "run.completed" as const,
    label: "Run completed",
    data: { specialists: 3 },
  },
];

describe("ProposedActionSchema", () => {
  it("exposes every consequential action type", () => {
    expect(PROPOSED_ACTION_TYPES).toEqual([
      "send_sms",
      "send_email",
      "change_crm_opportunity",
      "modify_customer_record",
      "trigger_paid_workflow",
      "other_external_side_effect",
    ]);

    for (const actionType of PROPOSED_ACTION_TYPES) {
      expect(ProposedActionTypeSchema.safeParse(actionType).success).toBe(true);
    }

    expect(ProposedActionTypeSchema.safeParse("delete_database").success).toBe(
      false,
    );
  });

  it("accepts descriptive action metadata without an executable payload", () => {
    const action = ProposedActionSchema.parse({
      id: " action-1 ",
      type: "send_sms",
      description: " Send the approved estimate reminder ",
      integration: " GoHighLevel ",
    });

    expect(action).toEqual({
      id: "action-1",
      type: "send_sms",
      description: "Send the approved estimate reminder",
      integration: "GoHighLevel",
    });
    expectTypeOf(action).toEqualTypeOf<ProposedAction>();
  });

  it.each([
    { id: "", type: "send_sms", description: "Contact the lead" },
    { id: "action-1", type: "delete_database", description: "Delete data" },
    { id: "action-1", type: "send_sms", description: "   " },
    {
      id: "action-1",
      type: "send_sms",
      description: "Contact the lead",
      integration: "",
    },
    {
      id: "action-1",
      type: "send_sms",
      description: "Contact the lead",
      payload: { phone: "555-0100" },
    },
  ])("rejects an invalid proposed action: %#", (action) => {
    expect(ProposedActionSchema.safeParse(action).success).toBe(false);
  });
});

describe("AgentRunResultSchema", () => {
  it("parses and JSON-round-trips a completed result", () => {
    const result = CompletedAgentRunResultSchema.parse({
      id: "run-completed",
      status: "completed",
      output: completeArchitecture,
      usage,
      trace,
    });
    const roundTripped = AgentRunResultSchema.parse(
      JSON.parse(JSON.stringify(result)),
    );

    expect(roundTripped).toEqual(result);
    expectTypeOf(result).toEqualTypeOf<CompletedAgentRunResult>();
    expectTypeOf(roundTripped).toEqualTypeOf<AgentRunResult>();
  });

  it("parses and JSON-round-trips an approval-required result", () => {
    const result = ApprovalRequiredAgentRunResultSchema.parse({
      id: "run-approval",
      status: "approval_required",
      output: completeArchitecture,
      proposedActions: [
        {
          id: "action-1",
          type: "send_email",
          description: "Send the approved follow-up draft",
          integration: "GoHighLevel",
        },
      ],
      usage,
      trace: [
        {
          id: "trace-approval",
          timestamp: "2026-08-12T15:30:00.000Z",
          type: "approval.required",
          label: "Approval required",
        },
      ],
    });
    const roundTripped = AgentRunResultSchema.parse(
      JSON.parse(JSON.stringify(result)),
    );

    expect(roundTripped).toEqual(result);
    expectTypeOf(result).toEqualTypeOf<ApprovalRequiredAgentRunResult>();
  });

  it("parses and JSON-round-trips a failed result", () => {
    const result = FailedAgentRunResultSchema.parse({
      id: "run-failed",
      status: "failed",
      error: {
        code: "all_models_failed",
        message: "No configured provider completed the request.",
      },
      usage,
      trace: [
        {
          id: "trace-failed",
          timestamp: "2026-08-12T15:30:00.000Z",
          type: "run.failed",
          label: "Run failed",
        },
      ],
    });
    const roundTripped = AgentRunResultSchema.parse(
      JSON.parse(JSON.stringify(result)),
    );

    expect(roundTripped).toEqual(result);
    expectTypeOf(result).toEqualTypeOf<FailedAgentRunResult>();
  });

  it("requires at least one proposed action for approval", () => {
    expect(
      ApprovalRequiredAgentRunResultSchema.safeParse({
        id: "run-approval",
        status: "approval_required",
        output: completeArchitecture,
        proposedActions: [],
        usage,
        trace,
      }).success,
    ).toBe(false);
  });

  it.each([
    {
      id: "run-completed",
      status: "completed",
      output: completeArchitecture,
      proposedActions: [
        {
          id: "action-1",
          type: "send_sms",
          description: "Contact lead",
        },
      ],
      usage,
      trace,
    },
    {
      id: "run-completed",
      status: "completed",
      output: completeArchitecture,
      error: { code: "unexpected", message: "Unexpected error" },
      usage,
      trace,
    },
    {
      id: "run-failed",
      status: "failed",
      error: { code: "failed", message: "Run failed" },
      output: completeArchitecture,
      usage,
      trace,
    },
    {
      id: "run-failed",
      status: "failed",
      error: { code: "failed", message: "Run failed" },
      proposedActions: [
        {
          id: "action-1",
          type: "send_sms",
          description: "Contact lead",
        },
      ],
      usage,
      trace,
    },
  ])("rejects fields from a different result variant: %#", (result) => {
    expect(AgentRunResultSchema.safeParse(result).success).toBe(false);
  });

  it.each([
    {
      id: "run-completed",
      status: "completed",
      output: completeArchitecture,
      trace,
    },
    {
      id: "run-failed",
      status: "failed",
      error: { code: "failed", message: "Run failed" },
      usage,
    },
  ])("requires usage and trace on every variant: %#", (result) => {
    expect(AgentRunResultSchema.safeParse(result).success).toBe(false);
  });

  it.each([
    {
      id: "   ",
      status: "failed",
      error: { code: "failed", message: "Run failed" },
      usage,
      trace,
    },
    {
      id: "run-failed",
      status: "failed",
      error: { code: "", message: "Run failed" },
      usage,
      trace,
    },
    {
      id: "run-failed",
      status: "failed",
      error: { code: "failed", message: "   " },
      usage,
      trace,
    },
    {
      id: "run-failed",
      status: "failed",
      error: {
        code: "failed",
        message: "Run failed",
        retryable: false,
      },
      usage,
      trace,
    },
  ])("rejects invalid result and error text boundaries: %#", (result) => {
    expect(AgentRunResultSchema.safeParse(result).success).toBe(false);
  });

  it("rejects unknown result fields", () => {
    expect(
      AgentRunResultSchema.safeParse({
        id: "run-completed",
        status: "completed",
        output: completeArchitecture,
        usage,
        trace,
        internalState: "not public",
      }).success,
    ).toBe(false);
  });
});
