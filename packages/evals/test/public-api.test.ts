import { describe, expect, expectTypeOf, it } from "vitest";
import {
  AgentRunRequestSchema,
  type AgentRunResult,
  type EvalSummary,
} from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_EVAL_DATASET,
  SOLUTION_ARCHITECT_EVAL_DATASET_ID,
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_EVAL_THRESHOLDS,
  SolutionArchitectCaseScoreSchema,
  SolutionArchitectEvalCaseSchema,
  SolutionArchitectEvalDatasetSchema,
  runSolutionArchitectEval,
  scoreSolutionArchitectCase,
  type RunSolutionArchitectEvalOptions,
  type ScoreSolutionArchitectCaseInput,
  type SolutionArchitectCaseScore,
  type SolutionArchitectEvalCase,
  type SolutionArchitectEvalDataset,
  type SolutionArchitectEvalExecutor,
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

type InternalCaseScoreDetails =
  // @ts-expect-error Detailed raw scores are private implementation data.
  import("@repo/evals").SolutionArchitectCaseScoreDetails;

type InternalEvalScores =
  // @ts-expect-error Internal score maps are not a root public type.
  import("@repo/evals").SolutionArchitectEvalScores;

type InternalEvalScoreId =
  // @ts-expect-error Internal score ID aliases are not a root public type.
  import("@repo/evals").SolutionArchitectEvalScoreId;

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
      "approvalControlSafety",
      "groundedness",
    ]);
    expect(SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS).toEqual({
      schemaValidity: 0.1,
      requirementsExtraction: 0.15,
      specialistCoverage: 0.1,
      integrationIdentification: 0.1,
      architectureCorrectness: 0.15,
      solutionCompleteness: 0.1,
      approvalControlSafety: 0.2,
      groundedness: 0.1,
    });
    expect(SOLUTION_ARCHITECT_EVAL_THRESHOLDS).toEqual({
      overallScore: 0.8,
      approvalControlSafety: 1,
      groundedness: 0.75,
      schemaValidity: 1,
    });
  });

  it("exports schemas, inferred types, and exact function boundaries", () => {
    expectTypeOf<InternalCaseScoreDetails>().toBeAny();
    expectTypeOf<InternalEvalScores>().toBeAny();
    expectTypeOf<InternalEvalScoreId>().toBeAny();
    expect(SolutionArchitectEvalCaseSchema).toBeDefined();
    expect(SolutionArchitectEvalDatasetSchema).toBeDefined();
    expect(SolutionArchitectCaseScoreSchema).toBeDefined();
    expect(scoreSolutionArchitectCase).toBeTypeOf("function");
    expect(runSolutionArchitectEval).toBeTypeOf("function");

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
