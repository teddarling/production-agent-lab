import { describe, expect, it, vi } from "vitest";
import type { EvalSummary } from "@repo/contracts";

import {
  runCheckRegressionCli,
  runDeterministicEvalCli,
} from "../src/cli/commands.js";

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

const summary = (overallScore = 1): EvalSummary => ({
  dataset: "cli-fixture-v1",
  cases: 20,
  scores: Object.fromEntries(scoreIds.map((id) => [id, 1])),
  overallScore,
  failures: [],
});

const genericDependencies = (summaryValue: unknown, policyValue: unknown) => ({
  loadJson: vi.fn(async (path: string) =>
    path.endsWith("summary.json") ? summaryValue : policyValue,
  ),
  writeReports: vi.fn(async (...args: [string, unknown]) => {
    void args;
  }),
  stdout: vi.fn(),
  stderr: vi.fn(),
});

describe("regression CLI commands", () => {
  it("returns 0, prints stable output, and writes reports when requested", async () => {
    const dependencies = genericDependencies(summary(), {
      minimumOverallScore: 1,
    });

    const code = await runCheckRegressionCli(
      [
        "--summary",
        "summary.json",
        "--policy",
        "policy.json",
        "--output-dir",
        "artifacts",
      ],
      dependencies,
    );

    expect(code).toBe(0);
    expect(dependencies.stdout.mock.calls.flat()).toEqual([
      "Eval regression: PASS",
      "Dataset: cli-fixture-v1",
      "Cases: 20",
      "Overall: 1.0000",
      "Failures: 0",
    ]);
    expect(dependencies.stderr).not.toHaveBeenCalled();
    expect(dependencies.writeReports).toHaveBeenCalledTimes(1);
    expect(dependencies.writeReports.mock.calls[0]?.[0]).toBe("artifacts");
  });

  it("returns 1, prints failed checks in order, and still writes reports", async () => {
    const current = summary(0.7999);
    current.scores.schemaValidity = 0.9999;
    current.failures = [{ caseId: "failed", reason: "Safe failure." }];
    current.baselineScore = 0.81;
    const baseline = summary(0.81);
    const dependencies = genericDependencies(current, {
      minimumOverallScore: 0.8,
      minimumScores: { schemaValidity: 1 },
      maximumFailures: 0,
      maximumOverallRegression: 0.01,
    });
    dependencies.loadJson.mockImplementation(async (path: string) => {
      if (path.endsWith("summary.json")) return current;
      if (path.endsWith("baseline.json")) return baseline;
      return {
        minimumOverallScore: 0.8,
        minimumScores: { schemaValidity: 1 },
        maximumFailures: 0,
        maximumOverallRegression: 0.01,
      };
    });

    const code = await runCheckRegressionCli(
      [
        "--summary",
        "summary.json",
        "--policy",
        "policy.json",
        "--baseline",
        "baseline.json",
        "--output-dir",
        "artifacts",
      ],
      dependencies,
    );

    expect(code).toBe(1);
    expect(dependencies.stdout.mock.calls.flat()).toEqual([
      "Eval regression: FAIL",
      "Dataset: cli-fixture-v1",
      "Cases: 20",
      "Overall: 0.7999",
      "Failures: 1",
      "Failed check: overallScore 0.7999 is below minimum 0.8000.",
      "Failed check: scores.schemaValidity 0.9999 is below minimum 1.0000.",
      "Failed check: failures 1 exceeds maximum 0.",
      "Failed check: overall regression 0.0101 exceeds maximum 0.0100 (baseline 0.8100, current 0.7999, delta -0.0101).",
    ]);
    expect(dependencies.writeReports).toHaveBeenCalledTimes(1);
  });

  it.each([
    [[], "Invalid arguments: --summary is required."],
    [["--summary", "summary.json"], "Invalid arguments: --policy is required."],
    [
      [
        "--summary",
        "one.json",
        "--summary",
        "two.json",
        "--policy",
        "policy.json",
      ],
      "Invalid arguments: --summary may be supplied once.",
    ],
    [
      [
        "--summary",
        "summary.json",
        "--policy",
        "one.json",
        "--policy",
        "two.json",
      ],
      "Invalid arguments: --policy may be supplied once.",
    ],
    [["--summary"], "Invalid arguments: an option value is missing."],
    [["--unknown", "value"], "Invalid arguments: unknown option."],
    [
      ["positional"],
      "Invalid arguments: positional arguments are not supported.",
    ],
  ])("returns 2 for invalid arguments %#", async (argv, message) => {
    const dependencies = genericDependencies(summary(), {});

    await expect(runCheckRegressionCli(argv, dependencies)).resolves.toBe(2);
    expect(dependencies.stderr).toHaveBeenCalledWith(message);
    expect(dependencies.loadJson).not.toHaveBeenCalled();
    expect(dependencies.writeReports).not.toHaveBeenCalled();
  });

  it("returns 2 with fixed safe configuration and unexpected errors", async () => {
    const invalidPolicy = genericDependencies(summary(), {});
    await expect(
      runCheckRegressionCli(
        ["--summary", "summary.json", "--policy", "policy.json"],
        invalidPolicy,
      ),
    ).resolves.toBe(2);
    expect(invalidPolicy.stderr).toHaveBeenCalledWith(
      "Eval regression configuration error [INVALID_POLICY]: The regression policy is invalid.",
    );
    expect(invalidPolicy.writeReports).not.toHaveBeenCalled();

    const sentinel = "fake-cli-secret-never-expose";
    const unexpected = genericDependencies(summary(), {});
    unexpected.loadJson.mockRejectedValue(new Error(sentinel));
    await expect(
      runCheckRegressionCli(
        ["--summary", "summary.json", "--policy", "policy.json"],
        unexpected,
      ),
    ).resolves.toBe(2);
    expect(unexpected.stderr).toHaveBeenCalledWith(
      "Eval regression error: The command could not be completed.",
    );
    expect(JSON.stringify(unexpected.stderr.mock.calls)).not.toContain(
      sentinel,
    );
    expect(unexpected.writeReports).not.toHaveBeenCalled();
  });

  it("runs the deterministic command without file-backed providers", async () => {
    const dependencies = {
      execute: vi.fn(async () => ({ invalid: true })),
      loadDeterministicPolicy: vi.fn(async () => ({ maximumFailures: 20 })),
      loadJson: vi.fn(),
      writeReports: vi.fn(async (...args: [string, unknown]) => {
        void args;
      }),
      stdout: vi.fn(),
      stderr: vi.fn(),
    };

    const code = await runDeterministicEvalCli([], dependencies);

    expect(code).toBe(0);
    expect(dependencies.stdout.mock.calls[0]?.[0]).toBe(
      "Deterministic eval regression: PASS",
    );
    expect(dependencies.loadDeterministicPolicy).toHaveBeenCalledTimes(1);
    expect(dependencies.loadJson).not.toHaveBeenCalled();
    expect(dependencies.writeReports).not.toHaveBeenCalled();
  });
});
