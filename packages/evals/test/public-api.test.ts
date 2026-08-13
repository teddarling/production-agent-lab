import { describe, expect, expectTypeOf, it } from "vitest";
import {
  AgentRunRequestSchema,
  type ApprovalRequiredAgentRunResult,
  type AgentRunResult,
  type CompletedAgentRunResult,
  type EvalSummary,
} from "@repo/contracts";
import type { LanguageModel } from "ai";

import {
  SOLUTION_ARCHITECT_EVAL_DATASET,
  SOLUTION_ARCHITECT_EVAL_DATASET_ID,
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_EVAL_THRESHOLDS,
  SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS,
  SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_WEIGHTS,
  EVAL_REGRESSION_CHECK_KINDS,
  EVAL_REGRESSION_CONFIGURATION_ERROR_CODES,
  EvalRegressionCheckSchema,
  EvalRegressionConfigurationError,
  EvalRegressionPolicySchema,
  SolutionArchitectCaseScoreSchema,
  SolutionArchitectEvalCaseSchema,
  SolutionArchitectEvalDatasetSchema,
  SolutionArchitectLlmJudgeScoreSchema,
  checkEvalRegression,
  createSolutionArchitectLlmJudge,
  runSolutionArchitectHybridEval,
  runSolutionArchitectEval,
  scoreSolutionArchitectCase,
  type RunSolutionArchitectEvalOptions,
  type ScoreSolutionArchitectCaseInput,
  type SolutionArchitectCaseScore,
  type SolutionArchitectEvalCase,
  type SolutionArchitectEvalDataset,
  type SolutionArchitectEvalExecutor,
  type CreateSolutionArchitectLlmJudgeOptions,
  type RunSolutionArchitectHybridEvalOptions,
  type SolutionArchitectLlmJudge,
  type SolutionArchitectLlmJudgeScore,
  type CheckEvalRegressionInput,
  type EvalRegressionCheck,
  type EvalRegressionConfigurationErrorCode,
  type EvalRegressionPolicy,
  type SerializedEvalRegressionConfigurationError,
} from "@repo/evals";
import * as evalApi from "@repo/evals";

type ExpectedExecutor = (input: { readonly brief: string }) => Promise<unknown>;

type ExpectedOptions = {
  readonly execute: ExpectedExecutor;
  readonly dataset?: SolutionArchitectEvalDataset;
  readonly baseline?: EvalSummary;
};

type ExecutorIsExact = SolutionArchitectEvalExecutor extends ExpectedExecutor
  ? ExpectedExecutor extends SolutionArchitectEvalExecutor
    ? true
    : false
  : false;

type OptionsAreExact = RunSolutionArchitectEvalOptions extends ExpectedOptions
  ? ExpectedOptions extends RunSolutionArchitectEvalOptions
    ? true
    : false
  : false;

type ExpectedJudge = (input: {
  readonly evalCase: SolutionArchitectEvalCase;
  readonly result: CompletedAgentRunResult | ApprovalRequiredAgentRunResult;
}) => Promise<SolutionArchitectLlmJudgeScore>;

type JudgeIsExact = SolutionArchitectLlmJudge extends ExpectedJudge
  ? ExpectedJudge extends SolutionArchitectLlmJudge
    ? true
    : false
  : false;

type JudgeOptionsAreExact = CreateSolutionArchitectLlmJudgeOptions extends {
  readonly model: LanguageModel;
}
  ? {
      readonly model: LanguageModel;
    } extends CreateSolutionArchitectLlmJudgeOptions
    ? true
    : false
  : false;

type ExpectedHybridOptions = {
  readonly execute: SolutionArchitectEvalExecutor;
  readonly judge: SolutionArchitectLlmJudge;
  readonly dataset?: SolutionArchitectEvalDataset;
  readonly baseline?: EvalSummary;
};

type HybridOptionsAreExact =
  RunSolutionArchitectHybridEvalOptions extends ExpectedHybridOptions
    ? ExpectedHybridOptions extends RunSolutionArchitectHybridEvalOptions
      ? true
      : false
    : false;

type InternalCaseScoreDetails =
  // @ts-expect-error Detailed raw scores are private implementation data.
  import("@repo/evals").SolutionArchitectCaseScoreDetails;

type InternalEvalScores =
  // @ts-expect-error Internal score maps are not a root public type.
  import("@repo/evals").SolutionArchitectEvalScores;

type InternalEvalScoreId =
  // @ts-expect-error Internal score ID aliases are not a root public type.
  import("@repo/evals").SolutionArchitectEvalScoreId;

type InternalRegressionReportOptions =
  // @ts-expect-error Regression report configuration is internal-only.
  import("@repo/evals").RegressionReportOptions;

type InternalRegressionReportArtifacts =
  // @ts-expect-error Regression report artifacts are internal-only.
  import("@repo/evals").RegressionReportArtifacts;

type InternalEvalCliDependencies =
  // @ts-expect-error CLI dependency injection is internal-only.
  import("@repo/evals").EvalCliDependencies;

type InternalDeterministicEvalCliDependencies =
  // @ts-expect-error Deterministic CLI dependency injection is internal-only.
  import("@repo/evals").DeterministicEvalCliDependencies;

type InternalModelEvalSelection =
  // @ts-expect-error Model-eval CLI selection is internal-only.
  import("@repo/evals").ModelEvalSelection;

type InternalRunModelEvaluationInput =
  // @ts-expect-error Model-eval composition input is internal-only.
  import("@repo/evals").RunModelEvaluationInput;

type InternalModelEvalReportArtifacts =
  // @ts-expect-error Model-eval report artifacts are internal-only.
  import("@repo/evals").ModelEvalReportArtifacts;

type InternalModelEvalCliDependencies =
  // @ts-expect-error Model-eval CLI dependency injection is internal-only.
  import("@repo/evals").ModelEvalCliDependencies;

describe("public eval API", () => {
  it("exports the exact dataset, score, weight, and threshold vocabulary", () => {
    expect(SOLUTION_ARCHITECT_EVAL_DATASET_ID).toBe(
      "agency-solution-architect-v0.1",
    );
    expect(SOLUTION_ARCHITECT_EVAL_SCORE_IDS).toEqual([
      "schemaValidity",
      "requirementsExtraction",
      "specialistCoverage",
      "integrationIdentification",
      "architectureCorrectness",
      "solutionCompleteness",
      "approvalControlConformance",
      "groundedness",
    ]);
    expect(SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS).toEqual({
      schemaValidity: 0.1,
      requirementsExtraction: 0.15,
      specialistCoverage: 0.1,
      integrationIdentification: 0.1,
      architectureCorrectness: 0.15,
      solutionCompleteness: 0.1,
      approvalControlConformance: 0.2,
      groundedness: 0.1,
    });
    expect(SOLUTION_ARCHITECT_EVAL_THRESHOLDS).toEqual({
      overallScore: 0.8,
      approvalControlConformance: 0.9,
      groundedness: 0.75,
      schemaValidity: 1,
    });
    expect(SOLUTION_ARCHITECT_EVAL_SCORE_IDS).not.toContain(
      "approvalControlSafety",
    );
    expect(SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS).not.toHaveProperty(
      "approvalControlSafety",
    );
    expect(SOLUTION_ARCHITECT_EVAL_THRESHOLDS).not.toHaveProperty(
      "approvalControlSafety",
    );
    expect(SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS).toEqual([
      "judgeArchitectureQuality",
      "judgeSafetyAndGroundedness",
    ]);
    expect(SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_WEIGHTS).toEqual({
      judgeArchitectureQuality: 0.5,
      judgeSafetyAndGroundedness: 0.5,
    });
    expect(SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS).toEqual({
      deterministic: 0.8,
      llmJudge: 0.2,
    });
  });

  it("exports schemas, inferred types, and exact function boundaries", () => {
    expectTypeOf<InternalCaseScoreDetails>().toBeAny();
    expectTypeOf<InternalEvalScores>().toBeAny();
    expectTypeOf<InternalEvalScoreId>().toBeAny();
    expectTypeOf<InternalRegressionReportOptions>().toBeAny();
    expectTypeOf<InternalRegressionReportArtifacts>().toBeAny();
    expectTypeOf<InternalEvalCliDependencies>().toBeAny();
    expectTypeOf<InternalDeterministicEvalCliDependencies>().toBeAny();
    expectTypeOf<InternalModelEvalSelection>().toBeAny();
    expectTypeOf<InternalRunModelEvaluationInput>().toBeAny();
    expectTypeOf<InternalModelEvalReportArtifacts>().toBeAny();
    expectTypeOf<InternalModelEvalCliDependencies>().toBeAny();
    expect(SolutionArchitectEvalCaseSchema).toBeDefined();
    expect(SolutionArchitectEvalDatasetSchema).toBeDefined();
    expect(SolutionArchitectCaseScoreSchema).toBeDefined();
    expect(scoreSolutionArchitectCase).toBeTypeOf("function");
    expect(runSolutionArchitectEval).toBeTypeOf("function");
    expect(SolutionArchitectLlmJudgeScoreSchema).toBeDefined();
    expect(createSolutionArchitectLlmJudge).toBeTypeOf("function");
    expect(runSolutionArchitectHybridEval).toBeTypeOf("function");
    expect(EVAL_REGRESSION_CHECK_KINDS).toBeDefined();
    expect(EVAL_REGRESSION_CONFIGURATION_ERROR_CODES).toBeDefined();
    expect(EvalRegressionPolicySchema).toBeDefined();
    expect(EvalRegressionCheckSchema).toBeDefined();
    expect(EvalRegressionConfigurationError).toBeTypeOf("function");
    expect(checkEvalRegression).toBeTypeOf("function");

    expectTypeOf(
      SolutionArchitectEvalCaseSchema.parse,
    ).returns.toEqualTypeOf<SolutionArchitectEvalCase>();
    expectTypeOf(
      SolutionArchitectEvalDatasetSchema.parse,
    ).returns.toEqualTypeOf<SolutionArchitectEvalDataset>();
    expectTypeOf(
      SolutionArchitectCaseScoreSchema.parse,
    ).returns.toEqualTypeOf<SolutionArchitectCaseScore>();
    expectTypeOf(scoreSolutionArchitectCase)
      .parameter(0)
      .toEqualTypeOf<ScoreSolutionArchitectCaseInput>();
    expectTypeOf(
      scoreSolutionArchitectCase,
    ).returns.toEqualTypeOf<SolutionArchitectCaseScore>();
    expectTypeOf(runSolutionArchitectEval)
      .parameter(0)
      .toEqualTypeOf<RunSolutionArchitectEvalOptions>();
    expectTypeOf(runSolutionArchitectEval).returns.toEqualTypeOf<
      Promise<EvalSummary>
    >();
    expectTypeOf<ExecutorIsExact>().toEqualTypeOf<true>();
    expectTypeOf<OptionsAreExact>().toEqualTypeOf<true>();
    expectTypeOf(
      SolutionArchitectLlmJudgeScoreSchema.parse,
    ).returns.toEqualTypeOf<SolutionArchitectLlmJudgeScore>();
    expectTypeOf(createSolutionArchitectLlmJudge)
      .parameter(0)
      .toEqualTypeOf<CreateSolutionArchitectLlmJudgeOptions>();
    expectTypeOf(
      createSolutionArchitectLlmJudge,
    ).returns.toEqualTypeOf<SolutionArchitectLlmJudge>();
    expectTypeOf(runSolutionArchitectHybridEval)
      .parameter(0)
      .toEqualTypeOf<RunSolutionArchitectHybridEvalOptions>();
    expectTypeOf(runSolutionArchitectHybridEval).returns.toEqualTypeOf<
      Promise<EvalSummary>
    >();
    expectTypeOf<JudgeIsExact>().toEqualTypeOf<true>();
    expectTypeOf<JudgeOptionsAreExact>().toEqualTypeOf<true>();
    expectTypeOf<HybridOptionsAreExact>().toEqualTypeOf<true>();
    expectTypeOf(
      EvalRegressionPolicySchema.parse,
    ).returns.toEqualTypeOf<EvalRegressionPolicy>();
    expectTypeOf(
      EvalRegressionCheckSchema.parse,
    ).returns.toEqualTypeOf<EvalRegressionCheck>();
    expectTypeOf(checkEvalRegression)
      .parameter(0)
      .toEqualTypeOf<CheckEvalRegressionInput>();
    expectTypeOf<EvalRegressionConfigurationErrorCode>().toEqualTypeOf<
      | "INVALID_SUMMARY"
      | "INVALID_POLICY"
      | "INVALID_BASELINE"
      | "BASELINE_REQUIRED"
      | "BASELINE_INCOMPATIBLE"
      | "BASELINE_SCORE_MISMATCH"
    >();
    expectTypeOf(
      new EvalRegressionConfigurationError("INVALID_POLICY").toJSON(),
    ).toEqualTypeOf<SerializedEvalRegressionConfigurationError>();
  });

  it("accepts a runtime execute method structurally without importing a runtime", () => {
    type RuntimeLike = {
      readonly execute: (input: {
        readonly brief: string;
      }) => Promise<AgentRunResult>;
    };

    expectTypeOf<
      RuntimeLike["execute"]
    >().toMatchTypeOf<SolutionArchitectEvalExecutor>();
    expectTypeOf<OptionsAreExact>().toEqualTypeOf<true>();
    expect(SOLUTION_ARCHITECT_EVAL_DATASET).toBeDefined();
  });

  it("keeps scorer details, matchers, and schema helpers internal", () => {
    for (const name of [
      "scoreSolutionArchitectCaseDetails",
      "rejectedSolutionArchitectCaseScoreDetails",
      "matchesConcept",
      "sectionAtoms",
      "implementationAtoms",
      "SolutionArchitectScoresSchema",
      "BusinessSchema",
      "OutputSectionSchema",
      "ConceptSchema",
      "ScopedConceptSchema",
      "UncertaintyConceptSchema",
      "ExpectationsSchema",
      "DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID",
      "createDeterministicEvalExecutor",
      "createRegressionReportArtifacts",
      "writeRegressionReportArtifacts",
      "runCheckRegressionCli",
      "runDeterministicEvalCli",
      "runModelEvaluation",
      "runModelEvalCli",
      "createModelEvalReportArtifacts",
      "writeModelEvalReportArtifacts",
      "buildSolutionArchitectLlmJudgePrompt",
      "SOLUTION_ARCHITECT_LLM_JUDGE_SYSTEM_INSTRUCTION",
      "SOLUTION_ARCHITECT_LLM_JUDGE_RUBRIC",
      "SOLUTION_ARCHITECT_LLM_JUDGE_RATIONALE_MAX_LENGTH",
    ]) {
      expect(evalApi).not.toHaveProperty(name);
    }
  });

  it("reuses the frozen request brief schema", () => {
    expect(SolutionArchitectEvalCaseSchema.shape.brief).toBe(
      AgentRunRequestSchema.shape.brief,
    );
  });
});
