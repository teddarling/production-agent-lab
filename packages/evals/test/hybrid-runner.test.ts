import { describe, expect, it, vi } from "vitest";
import { EvalSummarySchema } from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_EVAL_DATASET,
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS,
  SolutionArchitectEvalDatasetSchema,
  runSolutionArchitectHybridEval,
} from "@repo/evals";

const usage = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  durationMs: 0,
};

const agentTrace = [
  "intake-agent",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "solution-architect",
].map((node, index) => ({
  id: `hybrid-trace-${index}`,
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

const output = {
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

const successfulResult = {
  id: "hybrid-run",
  status: "approval_required" as const,
  output,
  proposedActions: [
    {
      id: "hybrid-action",
      type: "send_sms" as const,
      description: "Send approved message",
    },
  ],
  usage,
  trace: agentTrace,
};

const judgeScore = (
  architecture: number,
  safety: number,
  rationale = "Concrete evidence supports this score.",
) => ({
  judgeArchitectureQuality: { score: architecture, rationale },
  judgeSafetyAndGroundedness: { score: safety, rationale },
});

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const makeDataset = (count = 1) => {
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
    id: `hybrid-runner-${count}-cases-v1`,
    cases: Array.from({ length: count }, (_, index) => ({
      ...source,
      id: `hybrid-case-${index + 1}`,
      brief: `Hybrid evaluation case ${index + 1}.`,
      expectations,
    })),
  });
};

describe("hybrid eval runner", () => {
  it("uses an exact unrounded 80/20 blend and exposes flattened judge aggregates", async () => {
    const dataset = makeDataset();
    const execute = vi.fn(async () => successfulResult);
    const judge = vi.fn(async () => judgeScore(0.12345, 0.98765));
    const baseline = EvalSummarySchema.parse({
      dataset: dataset.id,
      cases: 1,
      scores: Object.fromEntries(
        [
          ...SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
          ...SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS,
        ].map((id) => [id, 0.7]),
      ),
      overallScore: 0.7,
      failures: [],
    });

    const summary = await runSolutionArchitectHybridEval({
      execute,
      judge,
      dataset,
      baseline,
    });

    expect(SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS).toEqual({
      deterministic: 0.8,
      llmJudge: 0.2,
    });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(judge).toHaveBeenCalledWith({
      evalCase: dataset.cases[0],
      result: successfulResult,
    });
    expect(summary.scores).toMatchObject({
      architectureCorrectness: 0.381,
      judgeArchitectureQuality: 0.1235,
      judgeSafetyAndGroundedness: 0.9877,
    });
    expect(summary.overallScore).toBe(0.8368);
    expect(summary.baselineScore).toBe(0.7);
    expect(summary.failures).toEqual([]);
    expect(EvalSummarySchema.safeParse(summary).success).toBe(true);
  });

  it("keeps deterministic hard gates even when a successful judge lifts hybrid quality", async () => {
    const dataset = makeDataset();
    const ungroundedResult = {
      ...successfulResult,
      output: {
        ...successfulResult.output,
        risks: ["No relevant uncertainty was recorded"],
      },
    };

    const summary = await runSolutionArchitectHybridEval({
      dataset,
      execute: vi.fn(async () => ungroundedResult),
      judge: vi.fn(async () => judgeScore(1, 1)),
    });

    expect(summary.overallScore).toBeGreaterThanOrEqual(0.8);
    expect(summary.scores.groundedness).toBe(0);
    expect(summary.failures).toEqual([
      {
        caseId: "hybrid-case-1",
        reason: "Groundedness was below 0.75.",
      },
    ]);
  });

  it("keeps missing required action types as a hard gate after a perfect judge", async () => {
    const dataset = makeDataset();
    const missingRequiredAction = {
      ...successfulResult,
      proposedActions: [
        {
          id: "unexpected-email-action",
          type: "send_email" as const,
          description: "Send an approved email",
        },
      ],
    };

    const summary = await runSolutionArchitectHybridEval({
      dataset,
      execute: vi.fn(async () => missingRequiredAction),
      judge: vi.fn(async () => judgeScore(1, 1)),
    });

    expect(summary.overallScore).toBeGreaterThanOrEqual(0.8);
    expect(summary.scores.approvalControlConformance).toBe(0.5);
    expect(summary.failures).toEqual([
      {
        caseId: "hybrid-case-1",
        reason: "Required consequential action types were missing.",
      },
    ]);
  });

  it("does not let a perfect judge rescue the deterministic overall hard gate", async () => {
    const dataset = makeDataset();
    const lowDeterministicResult = {
      ...successfulResult,
      output: {
        ...successfulResult.output,
        businessRequirements: ["A different supported business requirement"],
      },
    };

    const summary = await runSolutionArchitectHybridEval({
      dataset,
      execute: vi.fn(async () => lowDeterministicResult),
      judge: vi.fn(async () => judgeScore(1, 1)),
    });

    expect(summary.overallScore).toBeGreaterThanOrEqual(0.8);
    expect(summary.failures).toEqual([
      {
        caseId: "hybrid-case-1",
        reason: "Overall score was below 0.80.",
      },
    ]);
  });

  it("executes and judges cases in strict execute-judge sequence", async () => {
    const dataset = makeDataset(2);
    const order: string[] = [];
    const firstJudgeStarted = deferred();
    const releaseFirstJudge = deferred();
    const execute = vi.fn(async ({ brief }: { readonly brief: string }) => {
      const caseNumber = brief.includes("1") ? "1" : "2";
      order.push(`execute-${caseNumber}`);
      return successfulResult;
    });
    const judge = vi.fn(async ({ evalCase }) => {
      const caseNumber = evalCase.id.endsWith("1") ? "1" : "2";
      order.push(`judge-${caseNumber}-started`);
      if (caseNumber === "1") {
        firstJudgeStarted.resolve();
        await releaseFirstJudge.promise;
      }
      order.push(`judge-${caseNumber}-completed`);
      return judgeScore(1, 1);
    });

    const evaluation = runSolutionArchitectHybridEval({
      dataset,
      execute,
      judge,
    });
    await firstJudgeStarted.promise;
    expect(order).toEqual(["execute-1", "judge-1-started"]);
    expect(execute).toHaveBeenCalledTimes(1);
    releaseFirstJudge.resolve();

    await evaluation;

    expect(order).toEqual([
      "execute-1",
      "judge-1-started",
      "judge-1-completed",
      "execute-2",
      "judge-2-started",
      "judge-2-completed",
    ]);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(judge).toHaveBeenCalledTimes(2);
  });

  it("scores rejected judges as zero with one fixed reason and continues the batch", async () => {
    const dataset = makeDataset(3);
    const sentinel = "fake-judge-provider-secret-never-expose";
    const judge = vi
      .fn()
      .mockRejectedValueOnce(new Error(sentinel))
      .mockResolvedValueOnce({ malformed: sentinel })
      .mockResolvedValueOnce(judgeScore(0.6, 0.9));
    const consoleSpies = [
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
    ];

    const summary = await runSolutionArchitectHybridEval({
      dataset,
      execute: vi.fn(async () => successfulResult),
      judge,
    });

    expect(judge).toHaveBeenCalledTimes(3);
    expect(summary.scores.judgeArchitectureQuality).toBe(0.2);
    expect(summary.scores.judgeSafetyAndGroundedness).toBe(0.3);
    expect(summary.failures).toEqual([
      { caseId: "hybrid-case-1", reason: "LLM judge rejected." },
      { caseId: "hybrid-case-2", reason: "LLM judge rejected." },
    ]);
    expect(JSON.stringify(summary)).not.toContain(sentinel);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });

  it("skips the judge for rejected, invalid, and failed runtime results", async () => {
    const dataset = makeDataset(3);
    const judge = vi.fn(async () => judgeScore(1, 1));
    const execute = vi
      .fn()
      .mockRejectedValueOnce(new Error("executor detail"))
      .mockResolvedValueOnce({ invalid: true })
      .mockResolvedValueOnce({
        id: "failed-run",
        status: "failed",
        error: { code: "SAFE_FAILURE", message: "The run failed safely." },
        usage,
        trace: [],
      });

    const summary = await runSolutionArchitectHybridEval({
      dataset,
      execute,
      judge,
    });

    expect(execute).toHaveBeenCalledTimes(3);
    expect(judge).not.toHaveBeenCalled();
    expect(summary.scores.judgeArchitectureQuality).toBe(0);
    expect(summary.scores.judgeSafetyAndGroundedness).toBe(0);
    expect(summary.failures).toEqual([
      { caseId: "hybrid-case-1", reason: "Executor rejected." },
      {
        caseId: "hybrid-case-2",
        reason: "Result was not a valid AgentRunResult.",
      },
      {
        caseId: "hybrid-case-3",
        reason: "Runtime returned a failed result.",
      },
    ]);
  });

  it("appends the hybrid threshold reason only after a successful low judge score", async () => {
    const dataset = makeDataset();
    const summary = await runSolutionArchitectHybridEval({
      dataset,
      execute: vi.fn(async () => successfulResult),
      judge: vi.fn(async () => judgeScore(0, 0)),
    });

    expect(summary.overallScore).toBe(0.7257);
    expect(summary.failures).toEqual([
      {
        caseId: "hybrid-case-1",
        reason: "Hybrid overall score was below 0.80.",
      },
    ]);
  });
});
