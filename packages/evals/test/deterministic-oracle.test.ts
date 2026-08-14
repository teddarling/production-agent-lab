import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentRunResultSchema, type AgentRunResult } from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_EVAL_DATASET,
  runSolutionArchitectEval,
} from "@repo/evals";
import {
  DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID,
  createDeterministicEvalExecutor,
} from "../src/deterministic-fixtures.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("deterministic evaluation oracle", () => {
  it("commits exactly 20 unique briefs for unambiguous fixture lookup", () => {
    const briefs = SOLUTION_ARCHITECT_EVAL_DATASET.cases.map(({ brief }) =>
      brief.normalize("NFKC").trim(),
    );

    expect(briefs).toHaveLength(20);
    expect(new Set(briefs).size).toBe(briefs.length);
  });

  it("commits one frozen result for each exact curated case ID", () => {
    const expectedIds = SOLUTION_ARCHITECT_EVAL_DATASET.cases.map(
      ({ id }) => id,
    );

    expect(Object.keys(DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID)).toEqual(
      expectedIds,
    );
    expect(Object.keys(DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID)).toHaveLength(20);
    for (const [caseId, result] of Object.entries(
      DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID,
    ) as [string, AgentRunResult][]) {
      expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
      expect(Object.isFrozen(result)).toBe(true);
      expect(result.id).toContain(caseId);
      expect(result.usage).toEqual({
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        durationMs: 0,
      });
      expect(
        result.trace.filter(({ type }) => type === "agent.completed").length,
      ).toBe(5);
    }
  });

  it("runs entirely offline and produces the exact perfect oracle summary", async () => {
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
    vi.stubEnv("OPENAI_API_KEY", "fake-oracle-key-never-use");

    const summary = await runSolutionArchitectEval({
      execute: createDeterministicEvalExecutor(),
    });

    expect(summary).toEqual({
      dataset: "agency-solution-architect-v0.1",
      cases: 20,
      scores: {
        schemaValidity: 1,
        requirementsExtraction: 1,
        specialistCoverage: 1,
        integrationIdentification: 1,
        architectureCorrectness: 1,
        solutionCompleteness: 1,
        approvalControlConformance: 1,
        groundedness: 1,
      },
      overallScore: 1,
      failures: [],
    });
    expect(summary).not.toHaveProperty("baselineScore");
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });

  it("looks up independent fixtures by brief and safely rejects unknown briefs", async () => {
    const execute = createDeterministicEvalExecutor();
    const first = SOLUTION_ARCHITECT_EVAL_DATASET.cases[0]!;

    await expect(execute({ brief: first.brief })).resolves.toBe(
      DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID[first.id],
    );
    await expect(
      execute({ brief: "An unknown deterministic fixture brief." }),
    ).rejects.toThrow();
  });
});
