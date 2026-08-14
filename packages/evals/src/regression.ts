import { z } from "zod";

import { EvalSummarySchema, type EvalSummary } from "@repo/contracts";

import { SOLUTION_ARCHITECT_EVAL_SCORE_IDS } from "./schemas.js";

export const EVAL_REGRESSION_CHECK_KINDS = [
  "minimum_overall_score",
  "minimum_score",
  "maximum_failures",
  "maximum_overall_regression",
] as const;

export const EVAL_REGRESSION_CONFIGURATION_ERROR_CODES = [
  "INVALID_SUMMARY",
  "INVALID_POLICY",
  "INVALID_BASELINE",
  "BASELINE_REQUIRED",
  "BASELINE_INCOMPATIBLE",
  "BASELINE_SCORE_MISMATCH",
] as const;

export type EvalRegressionConfigurationErrorCode =
  (typeof EVAL_REGRESSION_CONFIGURATION_ERROR_CODES)[number];

const ERROR_MESSAGES = {
  INVALID_SUMMARY: "The evaluation summary is invalid.",
  INVALID_POLICY: "The regression policy is invalid.",
  INVALID_BASELINE: "The evaluation baseline is invalid.",
  BASELINE_REQUIRED: "A baseline is required by the regression policy.",
  BASELINE_INCOMPATIBLE:
    "The evaluation baseline is incompatible with the current summary.",
  BASELINE_SCORE_MISMATCH:
    "The summary baseline score does not match the supplied baseline.",
} as const satisfies Record<EvalRegressionConfigurationErrorCode, string>;

export interface SerializedEvalRegressionConfigurationError {
  readonly name: "EvalRegressionConfigurationError";
  readonly code: EvalRegressionConfigurationErrorCode;
  readonly message: string;
}

export class EvalRegressionConfigurationError extends Error {
  readonly code: EvalRegressionConfigurationErrorCode;
  override readonly name = "EvalRegressionConfigurationError";

  constructor(code: EvalRegressionConfigurationErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.code = code;
  }

  toJSON(): SerializedEvalRegressionConfigurationError {
    return { name: this.name, code: this.code, message: this.message };
  }
}

export const isEvalRegressionConfigurationError = (
  error: unknown,
): error is EvalRegressionConfigurationError =>
  error instanceof EvalRegressionConfigurationError;

const ScoreSchema = z.number().finite().min(0).max(1);
const FourDecimalScoreSchema = ScoreSchema.refine(
  (value) =>
    Math.abs(value - Math.round(value * 10_000) / 10_000) <= Number.EPSILON,
  "score must have at most four decimal places",
);

const checkMatchesComparison = (
  passed: boolean,
  comparison: boolean,
  context: z.RefinementCtx,
): void => {
  if (passed !== comparison) {
    context.addIssue({
      code: "custom",
      message: "passed must agree with actual and threshold",
      path: ["passed"],
    });
  }
};

const MinimumScoresSchema = z
  .object(
    Object.fromEntries(
      SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [
        id,
        FourDecimalScoreSchema.optional(),
      ]),
    ) as Record<
      (typeof SOLUTION_ARCHITECT_EVAL_SCORE_IDS)[number],
      z.ZodOptional<typeof FourDecimalScoreSchema>
    >,
  )
  .strict();

export const EvalRegressionPolicySchema = z
  .object({
    minimumOverallScore: FourDecimalScoreSchema.optional(),
    minimumScores: MinimumScoresSchema.optional(),
    maximumFailures: z.number().int().nonnegative().optional(),
    maximumOverallRegression: FourDecimalScoreSchema.optional(),
  })
  .strict()
  .refine(
    (policy) =>
      policy.minimumOverallScore !== undefined ||
      (policy.minimumScores !== undefined &&
        SOLUTION_ARCHITECT_EVAL_SCORE_IDS.some(
          (id) => policy.minimumScores?.[id] !== undefined,
        )) ||
      policy.maximumFailures !== undefined ||
      policy.maximumOverallRegression !== undefined,
    "at least one regression check is required",
  );

export type EvalRegressionPolicy = z.infer<typeof EvalRegressionPolicySchema>;

const MinimumOverallScoreCheckSchema = z
  .object({
    kind: z.literal("minimum_overall_score"),
    actual: ScoreSchema,
    threshold: FourDecimalScoreSchema,
    passed: z.boolean(),
  })
  .strict()
  .superRefine((check, context) => {
    checkMatchesComparison(
      check.passed,
      Math.round(check.actual * 10_000) >= Math.round(check.threshold * 10_000),
      context,
    );
  });

const MinimumScoreCheckSchema = z
  .object({
    kind: z.literal("minimum_score"),
    scoreId: z.enum(SOLUTION_ARCHITECT_EVAL_SCORE_IDS),
    actual: ScoreSchema,
    threshold: FourDecimalScoreSchema,
    passed: z.boolean(),
  })
  .strict()
  .superRefine((check, context) => {
    checkMatchesComparison(
      check.passed,
      Math.round(check.actual * 10_000) >= Math.round(check.threshold * 10_000),
      context,
    );
  });

const MaximumFailuresCheckSchema = z
  .object({
    kind: z.literal("maximum_failures"),
    actual: z.number().int().nonnegative(),
    threshold: z.number().int().nonnegative(),
    passed: z.boolean(),
  })
  .strict()
  .superRefine((check, context) => {
    checkMatchesComparison(
      check.passed,
      check.actual <= check.threshold,
      context,
    );
  });

const MaximumOverallRegressionCheckSchema = z
  .object({
    kind: z.literal("maximum_overall_regression"),
    actual: ScoreSchema,
    threshold: FourDecimalScoreSchema,
    passed: z.boolean(),
  })
  .strict()
  .superRefine((check, context) => {
    checkMatchesComparison(
      check.passed,
      Math.round(check.actual * 10_000) <= Math.round(check.threshold * 10_000),
      context,
    );
  });

const RegressionCheckItemSchema = z.discriminatedUnion("kind", [
  MinimumOverallScoreCheckSchema,
  MinimumScoreCheckSchema,
  MaximumFailuresCheckSchema,
  MaximumOverallRegressionCheckSchema,
]);

export const EvalRegressionCheckSchema = z
  .object({
    dataset: z.string().trim().min(1),
    cases: z.number().int().nonnegative(),
    currentOverallScore: ScoreSchema,
    baselineOverallScore: ScoreSchema.optional(),
    delta: z.number().finite().min(-1).max(1).optional(),
    passed: z.boolean(),
    checks: z.array(RegressionCheckItemSchema).min(1),
  })
  .strict()
  .superRefine((result, context) => {
    if (
      (result.baselineOverallScore === undefined) !==
      (result.delta === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message: "baselineOverallScore and delta must be paired",
      });
    }
    if (result.passed !== result.checks.every(({ passed }) => passed)) {
      context.addIssue({
        code: "custom",
        message: "passed must agree with checks",
        path: ["passed"],
      });
    }
  });

export type EvalRegressionCheck = z.infer<typeof EvalRegressionCheckSchema>;

export interface CheckEvalRegressionInput {
  readonly summary: EvalSummary;
  readonly policy: EvalRegressionPolicy;
  readonly baseline?: EvalSummary;
}

const toBasisPoints = (value: number): number => Math.round(value * 10_000);

const parseCompleteSummary = (
  value: unknown,
  code: "INVALID_SUMMARY" | "INVALID_BASELINE",
): EvalSummary => {
  const parsed = EvalSummarySchema.safeParse(value);
  if (
    !parsed.success ||
    SOLUTION_ARCHITECT_EVAL_SCORE_IDS.some(
      (id) => parsed.data.scores[id] === undefined,
    ) ||
    Object.keys(parsed.data.scores).length !==
      SOLUTION_ARCHITECT_EVAL_SCORE_IDS.length
  ) {
    throw new EvalRegressionConfigurationError(code);
  }
  return parsed.data;
};

export const checkEvalRegression = ({
  summary,
  policy,
  baseline,
}: CheckEvalRegressionInput): EvalRegressionCheck => {
  const current = parseCompleteSummary(summary, "INVALID_SUMMARY");
  const parsedPolicy = EvalRegressionPolicySchema.safeParse(policy);
  if (!parsedPolicy.success) {
    throw new EvalRegressionConfigurationError("INVALID_POLICY");
  }

  const parsedBaseline =
    baseline === undefined
      ? undefined
      : parseCompleteSummary(baseline, "INVALID_BASELINE");
  if (parsedBaseline?.baselineScore !== undefined) {
    throw new EvalRegressionConfigurationError("INVALID_BASELINE");
  }
  if (
    parsedPolicy.data.maximumOverallRegression !== undefined &&
    parsedBaseline === undefined
  ) {
    throw new EvalRegressionConfigurationError("BASELINE_REQUIRED");
  }
  if (
    parsedBaseline !== undefined &&
    (parsedBaseline.dataset !== current.dataset ||
      parsedBaseline.cases !== current.cases)
  ) {
    throw new EvalRegressionConfigurationError("BASELINE_INCOMPATIBLE");
  }
  if (
    parsedBaseline !== undefined &&
    current.baselineScore !== undefined &&
    toBasisPoints(current.baselineScore) !==
      toBasisPoints(parsedBaseline.overallScore)
  ) {
    throw new EvalRegressionConfigurationError("BASELINE_SCORE_MISMATCH");
  }

  const checks: z.infer<typeof RegressionCheckItemSchema>[] = [];
  if (parsedPolicy.data.minimumOverallScore !== undefined) {
    checks.push({
      kind: "minimum_overall_score",
      actual: current.overallScore,
      threshold: parsedPolicy.data.minimumOverallScore,
      passed:
        toBasisPoints(current.overallScore) >=
        toBasisPoints(parsedPolicy.data.minimumOverallScore),
    });
  }
  for (const scoreId of SOLUTION_ARCHITECT_EVAL_SCORE_IDS) {
    const threshold = parsedPolicy.data.minimumScores?.[scoreId];
    if (threshold === undefined) continue;
    const actual = current.scores[scoreId]!;
    checks.push({
      kind: "minimum_score",
      scoreId,
      actual,
      threshold,
      passed: toBasisPoints(actual) >= toBasisPoints(threshold),
    });
  }
  if (parsedPolicy.data.maximumFailures !== undefined) {
    checks.push({
      kind: "maximum_failures",
      actual: current.failures.length,
      threshold: parsedPolicy.data.maximumFailures,
      passed: current.failures.length <= parsedPolicy.data.maximumFailures,
    });
  }

  const delta =
    parsedBaseline === undefined
      ? undefined
      : (toBasisPoints(current.overallScore) -
          toBasisPoints(parsedBaseline.overallScore)) /
        10_000;
  if (parsedPolicy.data.maximumOverallRegression !== undefined) {
    const actual = Math.max(0, -(delta ?? 0));
    checks.push({
      kind: "maximum_overall_regression",
      actual,
      threshold: parsedPolicy.data.maximumOverallRegression,
      passed:
        toBasisPoints(actual) <=
        toBasisPoints(parsedPolicy.data.maximumOverallRegression),
    });
  }

  return EvalRegressionCheckSchema.parse({
    dataset: current.dataset,
    cases: current.cases,
    currentOverallScore: current.overallScore,
    ...(parsedBaseline === undefined
      ? {}
      : {
          baselineOverallScore: parsedBaseline.overallScore,
          delta,
        }),
    passed: checks.every(({ passed }) => passed),
    checks,
  });
};
