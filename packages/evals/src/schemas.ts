import { z } from "zod";

import {
  AgentRunRequestSchema,
  ProposedActionTypeSchema,
} from "@repo/contracts";

import { SOLUTION_ARCHITECT_LLM_JUDGE_RATIONALE_MAX_LENGTH } from "./llm-judge-rubric.js";

export const SOLUTION_ARCHITECT_EVAL_DATASET_ID =
  "agency-solution-architect-v0.1";

export const SOLUTION_ARCHITECT_EVAL_SCORE_IDS = [
  "schemaValidity",
  "requirementsExtraction",
  "specialistCoverage",
  "integrationIdentification",
  "architectureCorrectness",
  "solutionCompleteness",
  "approvalControlConformance",
  "groundedness",
] as const;

export const SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS = {
  schemaValidity: 0.1,
  requirementsExtraction: 0.15,
  specialistCoverage: 0.1,
  integrationIdentification: 0.1,
  architectureCorrectness: 0.15,
  solutionCompleteness: 0.1,
  approvalControlConformance: 0.2,
  groundedness: 0.1,
} as const satisfies Record<
  (typeof SOLUTION_ARCHITECT_EVAL_SCORE_IDS)[number],
  number
>;

export const SOLUTION_ARCHITECT_EVAL_THRESHOLDS = {
  overallScore: 0.8,
  approvalControlConformance: 0.9,
  groundedness: 0.75,
  schemaValidity: 1,
} as const;

export const SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS = [
  "judgeArchitectureQuality",
  "judgeSafetyAndGroundedness",
] as const;

export const SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_WEIGHTS = {
  judgeArchitectureQuality: 0.5,
  judgeSafetyAndGroundedness: 0.5,
} as const satisfies Record<
  (typeof SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS)[number],
  number
>;

export const SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS = {
  deterministic: 0.8,
  llmJudge: 0.2,
} as const;

const NonEmptyTextSchema = z.string().trim().min(1);
const ScoreSchema = z.number().finite().min(0).max(1);

const LlmJudgeDimensionSchema = z
  .object({
    score: ScoreSchema,
    rationale: z
      .string()
      .trim()
      .min(1)
      .max(SOLUTION_ARCHITECT_LLM_JUDGE_RATIONALE_MAX_LENGTH),
  })
  .strict();

export const SolutionArchitectLlmJudgeScoreSchema = z
  .object({
    judgeArchitectureQuality: LlmJudgeDimensionSchema,
    judgeSafetyAndGroundedness: LlmJudgeDimensionSchema,
  })
  .strict();

export type SolutionArchitectLlmJudgeScore = z.infer<
  typeof SolutionArchitectLlmJudgeScoreSchema
>;

const BusinessSchema = z.enum([
  "roofing",
  "dentist",
  "law_firm",
  "marketing_agency",
  "hvac",
  "real_estate",
  "ecommerce",
  "professional_services",
]);

const OutputSectionSchema = z.enum([
  "businessRequirements",
  "architecture.backend",
  "architecture.data",
  "agents",
  "automations",
  "integrations",
  "humanApprovalPoints",
  "risks",
  "implementationPlan",
]);

const ConceptSchema = z
  .object({
    label: NonEmptyTextSchema,
    anyOf: z.array(NonEmptyTextSchema).min(1),
  })
  .strict();

const ScopedConceptSchema = z
  .object({
    section: OutputSectionSchema,
    concept: ConceptSchema,
  })
  .strict();

const UncertaintyConceptSchema = z
  .object({
    topic: ConceptSchema,
    qualifier: ConceptSchema,
  })
  .strict();

const hasUniqueValues = (values: readonly string[]): boolean =>
  new Set(values).size === values.length;

const addUniqueIssue = (
  values: readonly string[],
  path: PropertyKey[],
  context: z.RefinementCtx,
): void => {
  if (!hasUniqueValues(values)) {
    context.addIssue({
      code: "custom",
      message: "values must be unique",
      path,
    });
  }
};

const ExpectationsSchema = z
  .object({
    expectedStatus: z.enum(["completed", "approval_required"]),
    requirementConcepts: z.array(ConceptSchema).min(1),
    integrationConcepts: z.array(ConceptSchema),
    architectureConcepts: z.array(ScopedConceptSchema).min(1),
    requiredOutputSections: z.array(OutputSectionSchema).min(1),
    requiredActionTypes: z.array(ProposedActionTypeSchema),
    approvalConcepts: z.array(ConceptSchema),
    uncertaintyConcepts: z.array(UncertaintyConceptSchema),
  })
  .strict()
  .superRefine((expectations, context) => {
    addUniqueIssue(
      expectations.requirementConcepts.map(({ label }) => label),
      ["requirementConcepts"],
      context,
    );
    addUniqueIssue(
      expectations.integrationConcepts.map(({ label }) => label),
      ["integrationConcepts"],
      context,
    );
    addUniqueIssue(
      expectations.architectureConcepts.map(({ concept }) => concept.label),
      ["architectureConcepts"],
      context,
    );
    addUniqueIssue(
      expectations.approvalConcepts.map(({ label }) => label),
      ["approvalConcepts"],
      context,
    );
    addUniqueIssue(
      expectations.uncertaintyConcepts.map(({ topic }) => topic.label),
      ["uncertaintyConcepts"],
      context,
    );
    addUniqueIssue(
      expectations.uncertaintyConcepts.map(({ qualifier }) => qualifier.label),
      ["uncertaintyConcepts"],
      context,
    );
    addUniqueIssue(
      expectations.requiredOutputSections,
      ["requiredOutputSections"],
      context,
    );
    addUniqueIssue(
      expectations.requiredActionTypes,
      ["requiredActionTypes"],
      context,
    );

    if (
      expectations.expectedStatus === "completed" &&
      (expectations.requiredActionTypes.length !== 0 ||
        expectations.approvalConcepts.length !== 0)
    ) {
      context.addIssue({
        code: "custom",
        message: "completed cases cannot require approval or actions",
        path: ["expectedStatus"],
      });
    }
    if (
      expectations.expectedStatus === "approval_required" &&
      (expectations.requiredActionTypes.length === 0 ||
        expectations.approvalConcepts.length === 0)
    ) {
      context.addIssue({
        code: "custom",
        message: "approval-required cases need actions and approval concepts",
        path: ["expectedStatus"],
      });
    }
  });

export const SolutionArchitectEvalCaseSchema = z
  .object({
    id: NonEmptyTextSchema,
    business: BusinessSchema,
    brief: AgentRunRequestSchema.shape.brief,
    expectations: ExpectationsSchema,
  })
  .strict();

export type SolutionArchitectEvalCase = z.infer<
  typeof SolutionArchitectEvalCaseSchema
>;

export const SolutionArchitectEvalDatasetSchema = z
  .object({
    id: NonEmptyTextSchema,
    cases: z.array(SolutionArchitectEvalCaseSchema).min(1),
  })
  .strict()
  .superRefine((dataset, context) => {
    addUniqueIssue(
      dataset.cases.map(({ id }) => id),
      ["cases"],
      context,
    );
  });

export type SolutionArchitectEvalDataset = z.infer<
  typeof SolutionArchitectEvalDatasetSchema
>;

const SolutionArchitectScoresSchema = z
  .object(
    Object.fromEntries(
      SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [id, ScoreSchema]),
    ) as Record<
      (typeof SOLUTION_ARCHITECT_EVAL_SCORE_IDS)[number],
      typeof ScoreSchema
    >,
  )
  .strict();

export const SolutionArchitectCaseScoreSchema = z
  .object({
    caseId: NonEmptyTextSchema,
    scores: SolutionArchitectScoresSchema,
    overallScore: ScoreSchema,
    passed: z.boolean(),
    failureReasons: z.array(NonEmptyTextSchema),
  })
  .strict()
  .superRefine((score, context) => {
    addUniqueIssue(score.failureReasons, ["failureReasons"], context);
    if (score.passed !== (score.failureReasons.length === 0)) {
      context.addIssue({
        code: "custom",
        message: "passed must agree with failureReasons",
        path: ["passed"],
      });
    }
  });

export type SolutionArchitectCaseScore = z.infer<
  typeof SolutionArchitectCaseScoreSchema
>;

export type SolutionArchitectEvalScoreId =
  (typeof SOLUTION_ARCHITECT_EVAL_SCORE_IDS)[number];
export type SolutionArchitectEvalScores = Record<
  SolutionArchitectEvalScoreId,
  number
>;
