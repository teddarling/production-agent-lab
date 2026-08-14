import { createHash } from "node:crypto";

import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ProposedActionSchema,
  SolutionArchitectureSchema,
  type ProposedAction,
  type SolutionArchitecture,
} from "@repo/contracts";

import {
  ArchitectureDecisionSchema,
  ProposedActionDraftSchema,
  normalizeArchitectureDecision,
} from "../src/approval.js";

const output: SolutionArchitecture = {
  executiveSummary: "A controlled customer follow-up architecture.",
  businessRequirements: ["Require approval for consequential actions"],
  architecture: { backend: ["Deterministic workflow"] },
  agents: [],
  automations: [],
  integrations: ["CRM"],
  humanApprovalPoints: [
    "  SEND\u00a0CUSTOMER   SMS  ",
    "Escalate\u2003to vendor",
    "send customer sms",
  ],
  risks: [],
  implementationPlan: [],
};

const drafts = [
  {
    type: "send_sms" as const,
    description: "send customer sms",
    integration: "gohighlevel",
  },
  {
    type: "send_email" as const,
    description: "Send customer email",
  },
  {
    type: "change_crm_opportunity" as const,
    description: "Change opportunity stage",
    integration: "CRM",
  },
  {
    type: "modify_customer_record" as const,
    description: "Update customer preferences",
    integration: "CRM",
  },
  {
    type: "trigger_paid_workflow" as const,
    description: "Start paid enrichment",
    integration: "Enrichment service",
  },
  {
    type: "other_external_side_effect" as const,
    description: "Notify external partner",
  },
  {
    type: "send_sms" as const,
    description: "Ｓｅｎｄ   Customer\u2009SMS",
    integration: "GoHighLevel",
  },
];

const canonicalKey = (draft: Omit<ProposedAction, "id">) =>
  JSON.stringify({
    type: draft.type,
    description: draft.description.toLowerCase(),
    ...(draft.integration === undefined
      ? {}
      : { integration: draft.integration.toLowerCase() }),
  });

const expectedId = (draft: Omit<ProposedAction, "id">) =>
  `action_${createHash("sha256").update(canonicalKey(draft), "utf8").digest("hex")}`;

describe("architecture decision schemas", () => {
  it("defines a strict ID-free action draft from every frozen action type", () => {
    const parsed = [
      "send_sms",
      "send_email",
      "change_crm_opportunity",
      "modify_customer_record",
      "trigger_paid_workflow",
      "other_external_side_effect",
    ].map((type) =>
      ProposedActionDraftSchema.parse({
        type,
        description: "  Describe the consequential action.  ",
        integration: "  Fake CRM  ",
      }),
    );

    expect(parsed.map(({ type }) => type)).toEqual([
      "send_sms",
      "send_email",
      "change_crm_opportunity",
      "modify_customer_record",
      "trigger_paid_workflow",
      "other_external_side_effect",
    ]);
    expect(parsed[0]).toEqual({
      type: "send_sms",
      description: "Describe the consequential action.",
      integration: "Fake CRM",
    });
    expectTypeOf(parsed[0]!).toEqualTypeOf<Omit<ProposedAction, "id">>();
    expect(
      ProposedActionDraftSchema.safeParse({
        id: "model-supplied-id-is-forbidden",
        type: "send_sms",
        description: "Send a message",
      }).success,
    ).toBe(false);
    expect(
      ProposedActionDraftSchema.safeParse({
        type: "research",
        description: "Autonomous research is not consequential",
      }).success,
    ).toBe(false);
  });

  it("validates an exact strict private architecture decision", () => {
    expect(ArchitectureDecisionSchema.shape.output).toBe(
      SolutionArchitectureSchema,
    );
    expect(ArchitectureDecisionSchema.shape.proposedActions.element).toBe(
      ProposedActionDraftSchema,
    );
    const decision = ArchitectureDecisionSchema.parse({
      output,
      proposedActions: drafts,
    });

    expect(SolutionArchitectureSchema.safeParse(decision.output).success).toBe(
      true,
    );
    expect(decision.proposedActions).toHaveLength(drafts.length);
    expect(
      ArchitectureDecisionSchema.safeParse({
        output,
        proposedActions: [],
        modelId: "fake-model-id",
      }).success,
    ).toBe(false);
  });
});

describe("architecture approval normalization", () => {
  it("normalizes Unicode whitespace, deduplicates canonically, and covers all consequential effects", () => {
    const normalized = normalizeArchitectureDecision({
      output,
      proposedActions: drafts,
    });

    expect(normalized.output.humanApprovalPoints).toEqual(
      expect.arrayContaining([
        "SEND CUSTOMER SMS",
        "Escalate to vendor",
        "Send customer email",
        "Change opportunity stage",
        "Update customer preferences",
        "Start paid enrichment",
        "Notify external partner",
      ]),
    );
    expect(
      normalized.output.humanApprovalPoints.filter(
        (point: string) => point.toLowerCase() === "send customer sms",
      ),
    ).toHaveLength(1);
    expect(
      new Set(
        normalized.proposedActions.map((action: ProposedAction) => action.type),
      ),
    ).toEqual(
      new Set([
        "send_sms",
        "send_email",
        "change_crm_opportunity",
        "modify_customer_record",
        "trigger_paid_workflow",
        "other_external_side_effect",
      ]),
    );
    expect(
      normalized.proposedActions.filter(
        (action: ProposedAction) => action.type === "send_sms",
      ),
    ).toHaveLength(1);
    expect(
      normalized.proposedActions.find(
        (action: ProposedAction) => action.type === "send_sms",
      ),
    ).toMatchObject({
      description: "Send Customer SMS",
      integration: "GoHighLevel",
    });
    expect(
      normalized.proposedActions.find(
        (action: ProposedAction) => action.description === "Escalate to vendor",
      ),
    ).toMatchObject({ type: "other_external_side_effect" });
    for (const action of normalized.proposedActions) {
      expect(ProposedActionSchema.safeParse(action).success).toBe(true);
      expect(action.id).toBe(expectedId(action));
      expect(action.id).toMatch(/^action_[0-9a-f]{64}$/u);
    }
    expect(normalized.proposedActions.map(canonicalKey)).toEqual(
      [...normalized.proposedActions.map(canonicalKey)].sort(),
    );
  });

  it("is stable across model ordering and selects deterministic display text", () => {
    const forward = normalizeArchitectureDecision({
      output,
      proposedActions: drafts,
    });
    const reversed = normalizeArchitectureDecision({
      output,
      proposedActions: [...drafts].reverse(),
    });

    expect(reversed).toEqual(forward);
  });

  it("selects stable display text for unmatched duplicate human approval points", () => {
    const upperDisplay = "  Notify\u00a0External  Partner  ";
    const lowerDisplay = "notify\u2003external partner";
    const normalize = (humanApprovalPoints: string[]) =>
      normalizeArchitectureDecision({
        output: { ...output, humanApprovalPoints },
        proposedActions: [],
      }).proposedActions;

    const forward = normalize([upperDisplay, lowerDisplay]);
    const reversed = normalize([lowerDisplay, upperDisplay]);
    const expectedDraft = {
      type: "other_external_side_effect" as const,
      description: "Notify External Partner",
    };

    expect(forward).toEqual(reversed);
    expect(forward).toEqual([
      {
        id: expectedId(expectedDraft),
        ...expectedDraft,
      },
    ]);
    expect(forward[0]?.id).toBe(reversed[0]?.id);
  });

  it("keeps a decision with no consequential effects action-free", () => {
    const normalized = normalizeArchitectureDecision({
      output: { ...output, humanApprovalPoints: [] },
      proposedActions: [],
    });

    expect(normalized).toEqual({
      output: { ...output, humanApprovalPoints: [] },
      proposedActions: [],
    });
  });
});
