import { describe, expect, expectTypeOf, it } from "vitest";
import type { EvalSummary } from "@repo/contracts";

import {
  EVAL_REGRESSION_CHECK_KINDS,
  EVAL_REGRESSION_CONFIGURATION_ERROR_CODES,
  EvalRegressionCheckSchema,
  EvalRegressionConfigurationError,
  EvalRegressionPolicySchema,
  checkEvalRegression,
  isEvalRegressionConfigurationError,
  type CheckEvalRegressionInput,
  type EvalRegressionCheck,
  type EvalRegressionConfigurationErrorCode,
  type EvalRegressionPolicy,
  type SerializedEvalRegressionConfigurationError,
} from "@repo/evals";

const scoreIds = [
  "schemaValidity",
  "requirementsExtraction",
  "specialistCoverage",
  "integrationIdentification",
  "architectureCorrectness",
  "solutionCompleteness",
  "approvalControlConformance",
  "groundedness",
] as const;

const scores = (value: number) =>
  Object.fromEntries(scoreIds.map((id) => [id, value]));

const summary = (overrides: Partial<EvalSummary> = {}): EvalSummary => ({
  dataset: "regression-fixture-v1",
  cases: 20,
  scores: scores(0.9),
  overallScore: 0.9,
  failures: [],
  ...overrides,
});

describe("public regression contract", () => {
  it("exports exact kinds, inferred schemas, and function types", () => {
    expect(EVAL_REGRESSION_CHECK_KINDS).toEqual([
      "minimum_overall_score",
      "minimum_score",
      "maximum_failures",
      "maximum_overall_regression",
    ]);
    expect(EVAL_REGRESSION_CONFIGURATION_ERROR_CODES).toEqual([
      "INVALID_SUMMARY",
      "INVALID_POLICY",
      "INVALID_BASELINE",
      "BASELINE_REQUIRED",
      "BASELINE_INCOMPATIBLE",
      "BASELINE_SCORE_MISMATCH",
    ]);
    expectTypeOf(
      EvalRegressionPolicySchema.parse,
    ).returns.toEqualTypeOf<EvalRegressionPolicy>();
    expectTypeOf(
      EvalRegressionCheckSchema.parse,
    ).returns.toEqualTypeOf<EvalRegressionCheck>();
    expectTypeOf(checkEvalRegression)
      .parameter(0)
      .toEqualTypeOf<CheckEvalRegressionInput>();
    expectTypeOf(
      checkEvalRegression,
    ).returns.toEqualTypeOf<EvalRegressionCheck>();
  });

  it("validates strict policies and exact check result variants", () => {
    const policy = EvalRegressionPolicySchema.parse({
      minimumOverallScore: 0.8,
      minimumScores: { schemaValidity: 1 },
      maximumFailures: 0,
      maximumOverallRegression: 0.025,
    });
    expect(policy).toEqual({
      minimumOverallScore: 0.8,
      minimumScores: { schemaValidity: 1 },
      maximumFailures: 0,
      maximumOverallRegression: 0.025,
    });
    expect(EvalRegressionPolicySchema.safeParse({}).success).toBe(false);
    expect(
      EvalRegressionPolicySchema.safeParse({
        minimumOverallScore: 0.80001,
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionPolicySchema.safeParse({
        minimumScores: { futureScore: 1 },
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionPolicySchema.safeParse({
        minimumScores: { schemaValidity: undefined },
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionPolicySchema.safeParse({
        minimumScores: {
          schemaValidity: undefined,
          groundedness: undefined,
        },
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionPolicySchema.safeParse({
        maximumFailures: -1,
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionPolicySchema.safeParse({
        minimumOverallScore: 0.8,
        unknown: true,
      }).success,
    ).toBe(false);

    const variants = [
      {
        kind: "minimum_overall_score",
        actual: 0.9,
        threshold: 0.8,
        passed: true,
      },
      {
        kind: "minimum_score",
        scoreId: "schemaValidity",
        actual: 1,
        threshold: 1,
        passed: true,
      },
      {
        kind: "maximum_failures",
        actual: 0,
        threshold: 0,
        passed: true,
      },
      {
        kind: "maximum_overall_regression",
        actual: 0.01,
        threshold: 0.02,
        passed: true,
      },
    ];
    for (const check of variants) {
      expect(
        EvalRegressionCheckSchema.safeParse({
          dataset: "fixture",
          cases: 20,
          currentOverallScore: 0.9,
          passed: true,
          checks: [check],
        }).success,
      ).toBe(true);
    }
    expect(
      EvalRegressionCheckSchema.safeParse({
        dataset: "fixture",
        cases: 20,
        currentOverallScore: 0.9,
        baselineOverallScore: 0.8,
        passed: true,
        checks: [variants[0]],
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionCheckSchema.safeParse({
        dataset: "fixture",
        cases: 20,
        currentOverallScore: 0.9,
        passed: false,
        checks: [variants[0]],
      }).success,
    ).toBe(false);
    expect(
      EvalRegressionCheckSchema.safeParse({
        dataset: "fixture",
        cases: 20,
        currentOverallScore: 0.9,
        passed: true,
        checks: [{ ...variants[0], executablePayload: true }],
      }).success,
    ).toBe(false);
  });
});

describe("basis-point regression checks", () => {
  it("uses fixed ordering and passes exact basis-point boundaries", () => {
    const policy = {
      minimumOverallScore: 0.8,
      minimumScores: Object.fromEntries(scoreIds.map((id) => [id, 0.8])),
      maximumFailures: 1,
      maximumOverallRegression: 0.1,
    };
    const baseline = summary({ overallScore: 0.9 });
    const current = summary({
      overallScore: 0.8,
      scores: scores(0.8),
      failures: [{ caseId: "one-failure", reason: "A safe failure." }],
      baselineScore: 0.9,
    });
    const snapshots = structuredClone({ policy, baseline, current });

    const check = checkEvalRegression({
      summary: current,
      baseline,
      policy,
    });

    expect(check.passed).toBe(true);
    expect(check.delta).toBe(-0.1);
    expect(
      check.checks.map(({ kind }: { readonly kind: string }) => kind),
    ).toEqual([
      "minimum_overall_score",
      ...scoreIds.map(() => "minimum_score"),
      "maximum_failures",
      "maximum_overall_regression",
    ]);
    expect(
      check.checks
        .filter(
          ({ kind }: { readonly kind: string }) => kind === "minimum_score",
        )
        .map((item: { readonly kind: string; readonly scoreId?: string }) =>
          item.kind === "minimum_score" ? item.scoreId : null,
        ),
    ).toEqual(scoreIds);
    expect({ policy, baseline, current }).toEqual(snapshots);
  });

  it("rounds both sides to basis points and reports signed improvement/regression", () => {
    const boundaryPass = checkEvalRegression({
      summary: summary({ overallScore: 0.79996 }),
      policy: { minimumOverallScore: 0.8 },
    });
    expect(boundaryPass.passed).toBe(true);
    expect(boundaryPass.checks[0]).toMatchObject({
      actual: 0.79996,
      threshold: 0.8,
      passed: true,
    });

    const improvement = checkEvalRegression({
      summary: summary({ overallScore: 0.91, baselineScore: 0.9 }),
      baseline: summary({ overallScore: 0.9 }),
      policy: { maximumOverallRegression: 0 },
    });
    expect(improvement.delta).toBe(0.01);
    expect(improvement.checks[0]).toMatchObject({ actual: 0, passed: true });

    const regression = checkEvalRegression({
      summary: summary({ overallScore: 0.89, baselineScore: 0.9 }),
      baseline: summary({ overallScore: 0.9 }),
      policy: { maximumOverallRegression: 0.01 },
    });
    expect(regression.delta).toBe(-0.01);
    expect(regression.checks[0]).toMatchObject({
      actual: 0.01,
      threshold: 0.01,
      passed: true,
    });
  });

  it("requires complete current scores without mutating any input", () => {
    const current = summary();
    delete current.scores.groundedness;
    const snapshot = structuredClone(current);
    const policy = { minimumScores: { schemaValidity: 1 } };

    expect(() => checkEvalRegression({ summary: current, policy })).toThrow(
      EvalRegressionConfigurationError,
    );
    expect(current).toEqual(snapshot);
    expect(policy).toEqual({ minimumScores: { schemaValidity: 1 } });
  });

  it("maps explicit undefined component thresholds to INVALID_POLICY", () => {
    const policy = { minimumScores: { schemaValidity: undefined } };

    expect(() =>
      checkEvalRegression({ summary: summary(), policy }),
    ).toThrowError(
      expect.objectContaining({
        name: "EvalRegressionConfigurationError",
        code: "INVALID_POLICY",
        message: "The regression policy is invalid.",
      }),
    );
  });

  it("validates baseline requirements, compatibility, and summary agreement", () => {
    const regressionPolicy = { maximumOverallRegression: 0.01 };
    expect(() =>
      checkEvalRegression({ summary: summary(), policy: regressionPolicy }),
    ).toThrowError(expect.objectContaining({ code: "BASELINE_REQUIRED" }));
    expect(() =>
      checkEvalRegression({
        summary: summary({ baselineScore: 0.9 }),
        baseline: summary({ dataset: "different", overallScore: 0.9 }),
        policy: regressionPolicy,
      }),
    ).toThrowError(expect.objectContaining({ code: "BASELINE_INCOMPATIBLE" }));
    expect(() =>
      checkEvalRegression({
        summary: summary({ baselineScore: 0.85 }),
        baseline: summary({ overallScore: 0.9 }),
        policy: regressionPolicy,
      }),
    ).toThrowError(
      expect.objectContaining({ code: "BASELINE_SCORE_MISMATCH" }),
    );
    expect(() =>
      checkEvalRegression({
        summary: summary({ baselineScore: 0.9 }),
        baseline: summary({ overallScore: 0.9, baselineScore: 0.8 }),
        policy: regressionPolicy,
      }),
    ).toThrowError(expect.objectContaining({ code: "INVALID_BASELINE" }));
  });

  it("accepts a compatible baseline when the current summary omits baselineScore", () => {
    const baseline = summary({ overallScore: 0.9 });

    const check = checkEvalRegression({
      summary: summary({ overallScore: 0.89 }),
      baseline,
      policy: {
        minimumOverallScore: 0.8,
        maximumOverallRegression: 0.01,
      },
    });

    expect(check).toMatchObject({
      baselineOverallScore: 0.9,
      delta: -0.01,
      passed: true,
    });
    expect(check.checks).toEqual([
      {
        kind: "minimum_overall_score",
        actual: 0.89,
        threshold: 0.8,
        passed: true,
      },
      {
        kind: "maximum_overall_regression",
        actual: 0.01,
        threshold: 0.01,
        passed: true,
      },
    ]);
  });

  it("reports baseline and delta even when the policy has no regression check", () => {
    const check = checkEvalRegression({
      summary: summary({ overallScore: 0.91 }),
      baseline: summary({ overallScore: 0.9 }),
      policy: { minimumOverallScore: 0.8 },
    });

    expect(check.baselineOverallScore).toBe(0.9);
    expect(check.delta).toBe(0.01);
    expect(check.checks).toEqual([
      {
        kind: "minimum_overall_score",
        actual: 0.91,
        threshold: 0.8,
        passed: true,
      },
    ]);
  });
});

const errorMessages = {
  INVALID_SUMMARY: "The evaluation summary is invalid.",
  INVALID_POLICY: "The regression policy is invalid.",
  INVALID_BASELINE: "The evaluation baseline is invalid.",
  BASELINE_REQUIRED: "A baseline is required by the regression policy.",
  BASELINE_INCOMPATIBLE:
    "The evaluation baseline is incompatible with the current summary.",
  BASELINE_SCORE_MISMATCH:
    "The summary baseline score does not match the supplied baseline.",
} as const satisfies Record<EvalRegressionConfigurationErrorCode, string>;

describe("EvalRegressionConfigurationError", () => {
  it.each(
    Object.entries(errorMessages) as [
      EvalRegressionConfigurationErrorCode,
      string,
    ][],
  )("uses a fixed safe %s message", (code, message) => {
    const error = new EvalRegressionConfigurationError(code);

    expect(error.name).toBe("EvalRegressionConfigurationError");
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
    expect(error).not.toHaveProperty("cause");
    expect(error.toJSON()).toEqual({
      name: "EvalRegressionConfigurationError",
      code,
      message,
    });
    expectTypeOf(
      error.toJSON(),
    ).toEqualTypeOf<SerializedEvalRegressionConfigurationError>();
    expect(isEvalRegressionConfigurationError(error)).toBe(true);
  });

  it("rejects structural lookalikes and redacts invalid input details", () => {
    expect(
      isEvalRegressionConfigurationError({
        name: "EvalRegressionConfigurationError",
        code: "INVALID_SUMMARY",
        message: errorMessages.INVALID_SUMMARY,
      }),
    ).toBe(false);
    const sentinel = "fake-regression-secret-never-expose";
    const caught = (() => {
      try {
        checkEvalRegression({
          summary: { ...summary(), dataset: sentinel, scores: {} },
          policy: { minimumOverallScore: 0.8 },
        });
      } catch (error) {
        return error;
      }
    })();
    expect(isEvalRegressionConfigurationError(caught)).toBe(true);
    expect(JSON.stringify(caught)).not.toContain(sentinel);
    expect(String(caught)).not.toContain(sentinel);
  });
});
