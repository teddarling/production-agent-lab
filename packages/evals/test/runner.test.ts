import { afterEach, describe, expect, it, vi } from "vitest";
import { EvalSummarySchema } from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_EVAL_DATASET,
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SolutionArchitectEvalDatasetSchema,
  runSolutionArchitectEval,
} from "@repo/evals";

const usage = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  durationMs: 0,
};

const failedResult = {
  id: "failed-run",
  status: "failed" as const,
  error: { code: "SAFE_FAILURE", message: "The run failed safely." },
  usage,
  trace: [],
};

const agentTrace = [
  "intake-agent",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "solution-architect",
].map((node, index) => ({
  id: `fractional-trace-${index}`,
  timestamp: `2026-01-01T00:00:0${index}.000Z`,
  type: "agent.completed" as const,
  node,
  label: `${node} completed`,
  durationMs: 0,
}));

const architectureConcepts = Array.from({ length: 21 }, (_, index) => ({
  section: "architecture.backend" as const,
  concept: {
    label: `architecture concept ${index}`,
    anyOf: [`architecture concept ${index}`],
  },
}));

const fractionalOutput = {
  executiveSummary: "A controlled architecture.",
  businessRequirements: ["Approval requirement"],
  architecture: {
    backend: architectureConcepts
      .slice(0, 8)
      .map(({ concept }) => concept.anyOf[0]!),
  },
  agents: [{ name: "Drafting agent", responsibility: "Draft messages" }],
  automations: ["Prepare a message draft"],
  integrations: ["Test CRM"],
  humanApprovalPoints: ["Approve message"],
  risks: ["Test CRM requires verification"],
  implementationPlan: [{ phase: "Pilot", deliverables: ["Approval flow"] }],
};

const fractionalResult = {
  id: "fractional-run",
  status: "approval_required" as const,
  output: fractionalOutput,
  proposedActions: [
    {
      id: "fractional-action",
      type: "send_sms" as const,
      description: "Send approved message",
    },
  ],
  usage,
  trace: agentTrace,
};

const makeDataset = () => {
  const source = SOLUTION_ARCHITECT_EVAL_DATASET.cases[0]!;
  return SolutionArchitectEvalDatasetSchema.parse({
    id: "runner-fixture-v1",
    cases: [
      { ...source, id: "runner-rejected", brief: "First runner case." },
      { ...source, id: "runner-invalid", brief: "Second runner case." },
      { ...source, id: "runner-failed", brief: "Third runner case." },
    ],
  });
};

const makeFractionalDataset = () => {
  const source = SOLUTION_ARCHITECT_EVAL_DATASET.cases[0]!;
  const expectations = {
    expectedStatus: "approval_required" as const,
    requirementConcepts: [
      { label: "approval", anyOf: ["approval requirement"] },
    ],
    integrationConcepts: [{ label: "test CRM", anyOf: ["test crm"] }],
    architectureConcepts,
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
      { label: "approve message", anyOf: ["approve message"] },
    ],
    uncertaintyConcepts: [
      {
        topic: { label: "test CRM", anyOf: ["test crm"] },
        qualifier: {
          label: "requires verification",
          anyOf: ["requires verification"],
        },
      },
    ],
  };

  return SolutionArchitectEvalDatasetSchema.parse({
    id: "fractional-aggregation-v1",
    cases: [
      {
        ...source,
        id: "fractional-case-one",
        brief: "First fractional aggregation case.",
        expectations,
      },
      {
        ...source,
        id: "fractional-case-two",
        brief: "Second fractional aggregation case.",
        expectations,
      },
    ],
  });
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("offline eval runner", () => {
  it("executes sequentially exactly once and contains rejection, invalid, and failed results", async () => {
    const dataset = makeDataset();
    const calls: string[] = [];
    let active = false;
    const sentinel = "fake-eval-provider-secret-never-expose";
    const execute = vi.fn(async ({ brief }: { readonly brief: string }) => {
      expect(active).toBe(false);
      active = true;
      calls.push(brief);
      await Promise.resolve();
      active = false;

      if (brief === "First runner case.") {
        throw new Error(`Executor rejected with ${sentinel}`);
      }
      if (brief === "Second runner case.") return { invalid: true };
      return failedResult;
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network access is forbidden"));
    const consoleSpies = [
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
    ];
    vi.stubEnv("FAKE_EVAL_SENTINEL", sentinel);

    const summary = await runSolutionArchitectEval({ execute, dataset });

    expect(calls).toEqual(dataset.cases.map(({ brief }) => brief));
    expect(execute).toHaveBeenCalledTimes(3);
    expect(summary.dataset).toBe(dataset.id);
    expect(summary.cases).toBe(3);
    expect(Object.keys(summary.scores)).toEqual(
      SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
    );
    expect(summary.failures).toEqual([
      { caseId: "runner-rejected", reason: "Executor rejected." },
      {
        caseId: "runner-invalid",
        reason: "Result was not a valid AgentRunResult.",
      },
      {
        caseId: "runner-failed",
        reason: "Runtime returned a failed result.",
      },
    ]);
    expect(summary.failures).toHaveLength(summary.cases);
    expect(JSON.stringify(summary)).not.toContain(sentinel);
    expect(EvalSummarySchema.safeParse(summary).success).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(process.env.FAKE_EVAL_SENTINEL).toBe(sentinel);
  });

  it("rounds serialized aggregate scores and the weighted overall to four decimals", async () => {
    const dataset = makeDataset();
    const summary = await runSolutionArchitectEval({
      dataset,
      execute: vi.fn(async () => failedResult),
    });

    for (const value of [
      ...Object.values(summary.scores),
      summary.overallScore,
    ]) {
      expect(Number(value.toFixed(4))).toBe(value);
    }
    expect(summary.scores.schemaValidity).toBe(1);
    expect(summary.overallScore).toBe(0.1);
  });

  it("weights unrounded aggregate means before serializing the overall score", async () => {
    const dataset = makeFractionalDataset();

    const summary = await runSolutionArchitectEval({
      dataset,
      execute: vi.fn(async () => fractionalResult),
    });

    expect(summary.scores.architectureCorrectness).toBe(0.381);
    expect(summary.overallScore).toBe(0.9071);
    const overallFromSerializedComponents =
      summary.scores.schemaValidity! * 0.1 +
      summary.scores.requirementsExtraction! * 0.15 +
      summary.scores.specialistCoverage! * 0.1 +
      summary.scores.integrationIdentification! * 0.1 +
      summary.scores.architectureCorrectness! * 0.15 +
      summary.scores.solutionCompleteness! * 0.1 +
      summary.scores.approvalControlConformance! * 0.2 +
      summary.scores.groundedness! * 0.1;
    expect(Number(overallFromSerializedComponents.toFixed(4))).toBe(0.9072);
    expect(summary.overallScore).not.toBe(
      Number(overallFromSerializedComponents.toFixed(4)),
    );
  });

  it("emits one failure with multiple threshold reasons joined in fixed order", async () => {
    const source = SOLUTION_ARCHITECT_EVAL_DATASET.cases[0]!;
    const dataset = SolutionArchitectEvalDatasetSchema.parse({
      id: "multiple-threshold-reasons-v1",
      cases: [
        {
          ...source,
          id: "multiple-threshold-reasons",
          brief: "Multiple threshold reason case.",
        },
      ],
    });
    const result = {
      id: "low-score-run",
      status: "approval_required" as const,
      output: {
        executiveSummary: "An incomplete architecture.",
        businessRequirements: [],
        architecture: {},
        agents: [],
        automations: [],
        integrations: [],
        humanApprovalPoints: [],
        risks: [],
        implementationPlan: [],
      },
      proposedActions: [
        {
          id: "wrong-action",
          type: "other_external_side_effect" as const,
          description: "Unrelated external action",
        },
      ],
      usage,
      trace: [],
    };

    const summary = await runSolutionArchitectEval({
      dataset,
      execute: vi.fn(async () => result),
    });

    expect(summary.failures).toEqual([
      {
        caseId: "multiple-threshold-reasons",
        reason:
          "Required consequential action types were missing. Groundedness was below 0.75. Overall score was below 0.80.",
      },
    ]);
  });

  it("validates dataset and baseline compatibility before any execution", async () => {
    const dataset = makeDataset();
    const execute = vi.fn(async () => failedResult);
    const baseline = EvalSummarySchema.parse({
      dataset: "different-dataset",
      cases: dataset.cases.length,
      scores: Object.fromEntries(
        SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [id, 1]),
      ),
      overallScore: 1,
      failures: [],
    });

    await expect(
      runSolutionArchitectEval({ execute, dataset, baseline }),
    ).rejects.toThrow();
    expect(execute).not.toHaveBeenCalled();

    await expect(
      runSolutionArchitectEval({
        execute,
        dataset: {
          ...dataset,
          cases: [dataset.cases[0]!, dataset.cases[0]!],
        },
      }),
    ).rejects.toThrow();
    expect(execute).not.toHaveBeenCalled();
  });

  it("accepts a compatible baseline as comparison metadata only", async () => {
    const dataset = makeDataset();
    const baseline = EvalSummarySchema.parse({
      dataset: dataset.id,
      cases: dataset.cases.length,
      scores: Object.fromEntries(
        SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [id, 0.5]),
      ),
      overallScore: 0.5,
      failures: [],
    });
    const baselineSnapshot = structuredClone(baseline);
    const execute = vi.fn(async () => failedResult);

    const withoutBaseline = await runSolutionArchitectEval({
      execute,
      dataset,
    });
    const withBaseline = await runSolutionArchitectEval({
      execute,
      dataset,
      baseline,
    });

    expect(withBaseline.baselineScore).toBe(0.5);
    expect(withBaseline.scores).toEqual(withoutBaseline.scores);
    expect(withBaseline.overallScore).toBe(withoutBaseline.overallScore);
    expect(withBaseline.failures).toEqual(withoutBaseline.failures);
    expect(baseline).toEqual(baselineSnapshot);
    expect(execute).toHaveBeenCalledTimes(dataset.cases.length * 2);
  });
});
