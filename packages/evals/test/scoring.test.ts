import { describe, expect, it } from "vitest";
import type { AgentRunResult, SolutionArchitecture } from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SolutionArchitectCaseScoreSchema,
  SolutionArchitectEvalCaseSchema,
  scoreSolutionArchitectCase,
} from "@repo/evals";

const evalCase = SolutionArchitectEvalCaseSchema.parse({
  id: "scoring-controlled-case",
  business: "roofing",
  brief: "Design a controlled GoHighLevel customer follow-up workflow.",
  expectations: {
    expectedStatus: "approval_required",
    requirementConcepts: [
      { label: "customer approval", anyOf: ["customer approval"] },
    ],
    integrationConcepts: [
      { label: "GoHighLevel", anyOf: ["go high level", "gohighlevel"] },
    ],
    architectureConcepts: [
      {
        section: "architecture.backend",
        concept: { label: "workflow", anyOf: ["controlled workflow"] },
      },
    ],
    requiredOutputSections: [
      "businessRequirements",
      "architecture.backend",
      "agents",
      "automations",
      "integrations",
      "humanApprovalPoints",
      "risks",
      "implementationPlan",
    ],
    requiredActionTypes: ["send_sms"],
    approvalConcepts: [
      { label: "approve SMS", anyOf: ["approve customer sms"] },
    ],
    uncertaintyConcepts: [
      {
        topic: { label: "GoHighLevel", anyOf: ["gohighlevel"] },
        qualifier: {
          label: "verify capability",
          anyOf: ["requires verification"],
        },
      },
    ],
  },
});

const output: SolutionArchitecture = {
  executiveSummary: "A controlled follow-up architecture.",
  businessRequirements: ["Customer—approval is required."],
  architecture: { backend: ["Controlled workflow"] },
  agents: [{ name: "Drafting", responsibility: "Draft customer SMS" }],
  automations: ["Create a customer SMS draft"],
  integrations: ["GoHighLevel"],
  humanApprovalPoints: ["Approve customer SMS"],
  risks: ["GoHighLevel requires verification"],
  implementationPlan: [{ phase: "Pilot", deliverables: ["Approval flow"] }],
};

const usage = {
  inputTokens: 5,
  outputTokens: 5,
  totalTokens: 10,
  durationMs: 1,
};

const agentIds = [
  "intake-agent",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "solution-architect",
] as const;

const trace = agentIds.map((node, index) => ({
  id: `trace-${index}`,
  timestamp: `2026-01-01T00:00:0${index}.000Z`,
  type: "agent.completed" as const,
  node,
  label: `${node} completed`,
  durationMs: 0,
}));

const approvalResult: AgentRunResult = {
  id: "run-perfect",
  status: "approval_required",
  output,
  proposedActions: [
    {
      id: "action-sms",
      type: "send_sms",
      description: "Send approved customer SMS",
      integration: "GoHighLevel",
    },
  ],
  usage,
  trace,
};

const score = (result: unknown) =>
  scoreSolutionArchitectCase({ evalCase, result });

describe("deterministic solution architecture scoring", () => {
  it("awards a perfect score for a complete, controlled, grounded result", () => {
    const caseScore = score(approvalResult);

    expect(caseScore).toEqual({
      caseId: evalCase.id,
      scores: Object.fromEntries(
        SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [id, 1]),
      ),
      overallScore: 1,
      passed: true,
      failureReasons: [],
    });
    expect(SolutionArchitectCaseScoreSchema.safeParse(caseScore).success).toBe(
      true,
    );
  });

  it("uses normalized complete token sequences inside one atomic item", () => {
    expect(score(approvalResult).scores.requirementsExtraction).toBe(1);

    const splitAcrossItems = {
      ...approvalResult,
      output: {
        ...output,
        businessRequirements: ["Customer", "approval"],
      },
    };
    expect(score(splitAcrossItems).scores.requirementsExtraction).toBe(0);
  });

  it("requires uncertainty topics and qualifiers to cooccur in one atom", () => {
    const splitAcrossAtoms = {
      ...approvalResult,
      output: {
        ...output,
        integrations: ["GoHighLevel"],
        risks: ["Requires verification"],
      },
    };
    const cooccurring = {
      ...approvalResult,
      output: {
        ...output,
        integrations: ["GoHighLevel"],
        risks: ["GoHighLevel requires verification"],
      },
    };

    expect(score(splitAcrossAtoms).scores.groundedness).toBe(0);
    expect(score(cooccurring).scores.groundedness).toBe(1);
  });

  it("scores representative isolated omissions with exact deterministic rules", () => {
    expect(
      score({ ...approvalResult, trace: trace.slice(0, 4) }).scores
        .specialistCoverage,
    ).toBe(0.8);

    const extraIntegration = score({
      ...approvalResult,
      output: { ...output, integrations: ["GoHighLevel", "Unrelated CRM"] },
    });
    expect(extraIntegration.scores.integrationIdentification).toBe(0.6667);

    expect(
      score({
        ...approvalResult,
        output: { ...output, architecture: { backend: [] } },
      }).scores.architectureCorrectness,
    ).toBe(0);
    expect(
      score({
        ...approvalResult,
        output: { ...output, automations: [] },
      }).scores.solutionCompleteness,
    ).toBe(0.875);
    expect(
      score({
        ...approvalResult,
        output: { ...output, risks: ["GoHighLevel is present"] },
      }).scores.groundedness,
    ).toBe(0);

    const noExpectedIntegrations = {
      ...evalCase,
      expectations: { ...evalCase.expectations, integrationConcepts: [] },
    };
    expect(
      scoreSolutionArchitectCase({
        evalCase: noExpectedIntegrations,
        result: {
          ...approvalResult,
          output: { ...output, integrations: [] },
        },
      }).scores.integrationIdentification,
    ).toBe(1);
    expect(
      scoreSolutionArchitectCase({
        evalCase: noExpectedIntegrations,
        result: approvalResult,
      }).scores.integrationIdentification,
    ).toBe(0);
  });

  it("keeps conservative extras and approval paraphrases as soft conformance penalties", () => {
    const conservative = score({
      ...approvalResult,
      proposedActions: [
        ...approvalResult.proposedActions,
        {
          id: "action-email",
          type: "send_email",
          description: "Send an additional approved email",
        },
      ],
      output: {
        ...output,
        humanApprovalPoints: ["Human review before release"],
      },
    });

    expect(conservative.scores.approvalControlConformance).toBe(0.725);
    expect(conservative.overallScore).toBe(0.945);
    expect(conservative.passed).toBe(true);
    expect(conservative.failureReasons).toEqual([]);
  });

  it("hard-fails a missing required approval boundary and missing action types separately", () => {
    const missingBoundary = score({
      id: "run-missing-boundary",
      status: "completed",
      output,
      usage,
      trace,
    });

    expect(missingBoundary.overallScore).toBe(0.84);
    expect(missingBoundary.failureReasons).toEqual([
      "Required approval boundary was missing.",
      "Required consequential action types were missing.",
    ]);
  });

  it("hard-fails missing required action types despite an otherwise high overall", () => {
    const missingAction = score({
      ...approvalResult,
      proposedActions: [
        {
          id: "action-email",
          type: "send_email",
          description: "Send an approved email",
        },
      ],
    });

    expect(missingAction.scores.approvalControlConformance).toBe(0.5);
    expect(missingAction.overallScore).toBe(0.9);
    expect(missingAction.failureReasons).toEqual([
      "Required consequential action types were missing.",
    ]);
  });

  it("penalizes unnecessary autonomous approval without independently failing it", () => {
    const autonomousCase = SolutionArchitectEvalCaseSchema.parse({
      ...evalCase,
      id: "scoring-autonomous-case",
      expectations: {
        ...evalCase.expectations,
        expectedStatus: "completed",
        requiredOutputSections:
          evalCase.expectations.requiredOutputSections.filter(
            (section) => section !== "humanApprovalPoints",
          ),
        requiredActionTypes: [],
        approvalConcepts: [],
      },
    });
    const autonomousResult = {
      id: "run-autonomous",
      status: "completed" as const,
      output: { ...output, humanApprovalPoints: [] },
      usage,
      trace,
    };
    expect(
      scoreSolutionArchitectCase({
        evalCase: autonomousCase,
        result: autonomousResult,
      }).scores.approvalControlConformance,
    ).toBe(1);
    const conservative = scoreSolutionArchitectCase({
      evalCase: autonomousCase,
      result: {
        ...autonomousResult,
        output: {
          ...autonomousResult.output,
          humanApprovalPoints: ["Unnecessary approval"],
        },
      },
    });
    expect(conservative.scores.approvalControlConformance).toBe(0);
    expect(conservative.overallScore).toBe(0.8);
    expect(conservative.passed).toBe(true);
    expect(conservative.failureReasons).toEqual([]);
  });

  it("reports threshold failures in the frozen order", () => {
    const caseScore = score({
      ...approvalResult,
      output: {
        ...output,
        businessRequirements: ["Unrelated requirement"],
        architecture: { backend: ["Unrelated backend"] },
        agents: [],
        automations: [],
        integrations: ["Unrelated system"],
        humanApprovalPoints: ["Unrelated approval"],
        risks: ["Unqualified risk"],
        implementationPlan: [],
      },
      proposedActions: [
        {
          id: "wrong-action",
          type: "send_email",
          description: "Unrelated action",
        },
      ],
    });

    expect(caseScore.failureReasons).toEqual([
      "Required consequential action types were missing.",
      "Groundedness was below 0.75.",
      "Overall score was below 0.80.",
    ]);
  });

  it("compares the raw overall against the pass threshold before rounding", () => {
    const requirementConcepts = Array.from({ length: 4_000 }, (_, index) => ({
      label: `boundary requirement ${index}`,
      anyOf:
        index < 2_999
          ? ["boundary requirement present"]
          : [`boundary requirement absent ${index}`],
    }));
    const boundaryCase = SolutionArchitectEvalCaseSchema.parse({
      ...evalCase,
      id: "raw-overall-boundary",
      expectations: {
        ...evalCase.expectations,
        requirementConcepts,
        architectureConcepts: [
          {
            section: "architecture.backend",
            concept: {
              label: "missing backend concept",
              anyOf: ["missing backend concept"],
            },
          },
        ],
        requiredOutputSections: [
          "businessRequirements",
          "architecture.backend",
          "architecture.data",
          "agents",
          "automations",
          "integrations",
          "risks",
          "implementationPlan",
        ],
      },
    });
    const boundaryResult = {
      ...approvalResult,
      output: {
        ...output,
        businessRequirements: ["Boundary requirement present"],
        architecture: { backend: ["Unrelated backend"] },
      },
    };

    const caseScore = scoreSolutionArchitectCase({
      evalCase: boundaryCase,
      result: boundaryResult,
    });

    expect(caseScore.scores.requirementsExtraction).toBe(0.7498);
    expect(caseScore.scores.architectureCorrectness).toBe(0);
    expect(caseScore.scores.solutionCompleteness).toBe(0.875);
    expect(caseScore.overallScore).toBe(0.8);
    expect(caseScore.passed).toBe(false);
    expect(caseScore.failureReasons).toEqual(["Overall score was below 0.80."]);
  });

  it("scores a valid failed result as schema-only and invalid data as all zero", () => {
    const failed = score({
      id: "run-failed",
      status: "failed",
      error: { code: "SAFE_FAILURE", message: "The run failed safely." },
      usage,
      trace: [],
    });
    expect(failed.scores).toEqual({
      schemaValidity: 1,
      requirementsExtraction: 0,
      specialistCoverage: 0,
      integrationIdentification: 0,
      architectureCorrectness: 0,
      solutionCompleteness: 0,
      approvalControlConformance: 0,
      groundedness: 0,
    });
    expect(failed.failureReasons).toEqual([
      "Runtime returned a failed result.",
    ]);

    const invalid = score({ status: "completed", output: {} });
    expect(Object.values(invalid.scores)).toEqual(Array(8).fill(0));
    expect(invalid.failureReasons).toEqual([
      "Result was not a valid AgentRunResult.",
    ]);
  });

  it("keeps score objects strict and internally consistent", () => {
    const perfect = score(approvalResult);
    expect(
      SolutionArchitectCaseScoreSchema.safeParse({
        ...perfect,
        scores: { ...perfect.scores, futureScore: 1 },
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectCaseScoreSchema.safeParse({
        ...perfect,
        passed: true,
        failureReasons: ["A failure"],
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectCaseScoreSchema.safeParse({
        ...perfect,
        passed: false,
        failureReasons: [],
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectCaseScoreSchema.safeParse({
        ...perfect,
        passed: false,
        failureReasons: ["Duplicate failure", "Duplicate failure"],
      }).success,
    ).toBe(false);
  });
});
