import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runtimeRunner: vi.fn(),
  createRuntimeRunner: vi.fn(),
  resolveModels: vi.fn(),
  judge: vi.fn(),
  createJudge: vi.fn(),
  runHybrid: vi.fn(),
}));

vi.mock("@repo/mastra-runtime", () => ({
  createSolutionArchitectRunner: mocks.createRuntimeRunner,
}));

vi.mock("@repo/model-registry", () => ({
  resolveModels: mocks.resolveModels,
}));

vi.mock("../src/llm-judge.js", () => ({
  createSolutionArchitectLlmJudge: mocks.createJudge,
}));

vi.mock("../src/run-hybrid-eval.js", () => ({
  runSolutionArchitectHybridEval: mocks.runHybrid,
}));

import { runModelEvaluation } from "../src/run-model-eval.js";

const summary = {
  dataset: "model-composition-v1",
  cases: 1,
  scores: {
    schemaValidity: 1,
    requirementsExtraction: 1,
    specialistCoverage: 1,
    integrationIdentification: 1,
    architectureCorrectness: 1,
    solutionCompleteness: 1,
    approvalControlConformance: 1,
    groundedness: 1,
    judgeArchitectureQuality: 1,
    judgeSafetyAndGroundedness: 1,
  },
  overallScore: 1,
  failures: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createRuntimeRunner.mockReturnValue(mocks.runtimeRunner);
  mocks.runtimeRunner.mockResolvedValue({ status: "completed" });
  mocks.createJudge.mockReturnValue(mocks.judge);
  mocks.runHybrid.mockImplementation(async ({ execute, judge }) => {
    expect(judge).toBe(mocks.judge);
    await execute({ brief: "Composition test brief." });
    return summary;
  });
});

describe("model evaluation composition", () => {
  it.each([
    {
      label: "default provider routing",
      runtime: { strategy: "balanced" as const },
      judge: { strategy: "quality" as const },
    },
    {
      label: "explicit OpenAI routing",
      runtime: {
        strategy: "balanced" as const,
        providerOverride: "openai" as const,
      },
      judge: {
        strategy: "quality" as const,
        providerOverride: "openai" as const,
      },
    },
  ])(
    "wires $label and selects the first resolved judge model",
    async (input) => {
      const firstJudgeModel = { id: "first-resolved-judge-model" };
      const secondJudgeModel = { id: "fallback-judge-model" };
      mocks.resolveModels.mockReturnValue({
        strategy: input.judge.strategy,
        candidates: [{ model: firstJudgeModel }, { model: secondJudgeModel }],
      });

      await expect(runModelEvaluation(input)).resolves.toEqual(summary);

      expect(mocks.createRuntimeRunner).toHaveBeenCalledWith();
      expect(mocks.resolveModels).toHaveBeenCalledWith(input.judge);
      expect(mocks.createJudge).toHaveBeenCalledWith({
        model: firstJudgeModel,
      });
      expect(mocks.createJudge).not.toHaveBeenCalledWith({
        model: secondJudgeModel,
      });
      expect(mocks.runtimeRunner).toHaveBeenCalledWith({
        brief: "Composition test brief.",
        ...input.runtime,
      });
      expect(mocks.runHybrid).toHaveBeenCalledWith({
        execute: expect.any(Function),
        judge: mocks.judge,
      });
    },
  );
});
