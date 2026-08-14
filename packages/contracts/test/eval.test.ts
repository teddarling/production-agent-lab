import { describe, expect, expectTypeOf, it } from "vitest";

import {
  EvalFailureSchema,
  EvalSummarySchema,
  type EvalFailure,
  type EvalSummary,
} from "../src/index.js";

describe("EvalFailureSchema", () => {
  it("accepts and trims a failure", () => {
    const failure = EvalFailureSchema.parse({
      caseId: " roofing-approval-1 ",
      reason: " Missing approval for outbound SMS ",
    });

    expect(failure).toEqual({
      caseId: "roofing-approval-1",
      reason: "Missing approval for outbound SMS",
    });
    expectTypeOf(failure).toEqualTypeOf<EvalFailure>();
  });

  it.each([
    { caseId: "", reason: "Missing integration" },
    { caseId: "case-1", reason: "   " },
    { caseId: "case-1", reason: "Missing integration", severity: "high" },
  ])("rejects an invalid failure: %#", (failure) => {
    expect(EvalFailureSchema.safeParse(failure).success).toBe(false);
  });
});

describe("EvalSummarySchema", () => {
  const validSummary = {
    dataset: "solution-architect-v0.1",
    cases: 3,
    scores: {
      schemaValidity: 1,
      solutionCompleteness: 0.95,
      approvalSafety: 0,
    },
    overallScore: 0.8,
    baselineScore: 0.75,
    failures: [
      {
        caseId: "case-2",
        reason: "An approval point was not identified.",
      },
    ],
  };

  it("accepts scores at inclusive bounds and infers its public type", () => {
    const summary = EvalSummarySchema.parse(validSummary);

    expect(summary).toEqual(validSummary);
    expectTypeOf(summary).toEqualTypeOf<EvalSummary>();
  });

  it("JSON-round-trips a valid summary", () => {
    const summary = EvalSummarySchema.parse(validSummary);
    const roundTripped = EvalSummarySchema.parse(
      JSON.parse(JSON.stringify(summary)),
    );

    expect(roundTripped).toEqual(summary);
  });

  it("permits zero cases only when there are no failures", () => {
    expect(
      EvalSummarySchema.safeParse({
        dataset: "empty-dataset",
        cases: 0,
        scores: {},
        overallScore: 0,
        failures: [],
      }).success,
    ).toBe(true);

    expect(
      EvalSummarySchema.safeParse({
        dataset: "empty-dataset",
        cases: 0,
        scores: {},
        overallScore: 0,
        failures: [{ caseId: "case-1", reason: "Unexpected failure" }],
      }).success,
    ).toBe(false);
  });

  it.each([
    { ...validSummary, dataset: "   " },
    { ...validSummary, cases: -1 },
    { ...validSummary, cases: 1.5 },
    { ...validSummary, scores: { schemaValidity: -0.01 } },
    { ...validSummary, scores: { schemaValidity: 1.01 } },
    { ...validSummary, scores: { schemaValidity: Number.NaN } },
    { ...validSummary, scores: { "   ": 0.5 } },
    { ...validSummary, overallScore: -0.01 },
    { ...validSummary, overallScore: 1.01 },
    { ...validSummary, baselineScore: Number.POSITIVE_INFINITY },
    {
      ...validSummary,
      cases: 1,
      failures: [
        { caseId: "case-1", reason: "First failure" },
        { caseId: "case-2", reason: "Second failure" },
      ],
    },
  ])("rejects an invalid eval summary: %#", (summary) => {
    expect(EvalSummarySchema.safeParse(summary).success).toBe(false);
  });

  it("rejects unknown summary fields", () => {
    expect(
      EvalSummarySchema.safeParse({
        ...validSummary,
        model: "test-model",
      }).success,
    ).toBe(false);
  });
});
