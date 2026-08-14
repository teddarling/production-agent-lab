import { describe, expect, it, vi } from "vitest";
import type { EvalSummary } from "@repo/contracts";

import { runModelEvalCli } from "../src/cli/commands.js";

const scoreIds = [
  "schemaValidity",
  "requirementsExtraction",
  "specialistCoverage",
  "integrationIdentification",
  "architectureCorrectness",
  "solutionCompleteness",
  "approvalControlConformance",
  "groundedness",
  "judgeArchitectureQuality",
  "judgeSafetyAndGroundedness",
] as const;

const summary = (
  overallScore = 1,
  failures: EvalSummary["failures"] = [],
): EvalSummary => ({
  dataset: "model-cli-fixture-v1",
  cases: 20,
  scores: Object.fromEntries(scoreIds.map((id) => [id, 1])),
  overallScore,
  failures,
});

const dependencies = (summaryValue: EvalSummary = summary()) => ({
  runEvaluation: vi.fn(async (...args: [unknown]) => {
    void args;
    return summaryValue;
  }),
  writeArtifacts: vi.fn(async (...args: [string, unknown]) => {
    void args;
  }),
  stdout: vi.fn(),
  stderr: vi.fn(),
});

describe("model eval CLI command", () => {
  it("uses balanced runtime and quality judge defaults without credentials", async () => {
    const injected = dependencies();

    await expect(runModelEvalCli([], injected)).resolves.toBe(0);

    expect(injected.runEvaluation).toHaveBeenCalledWith({
      runtime: { strategy: "balanced" },
      judge: { strategy: "quality" },
    });
    expect(JSON.stringify(injected.runEvaluation.mock.calls)).not.toContain(
      "credential",
    );
    expect(injected.writeArtifacts).not.toHaveBeenCalled();
    expect(injected.stdout.mock.calls.flat()).toEqual([
      "Model eval: PASS",
      "Dataset: model-cli-fixture-v1",
      "Cases: 20",
      "Overall: 1.0000",
      "Failures: 0",
    ]);
    expect(injected.stderr).not.toHaveBeenCalled();
  });

  it("validates provider and strategy selections and writes both stable artifacts once", async () => {
    const injected = dependencies();

    const code = await runModelEvalCli(
      [
        "--runtime-provider",
        "anthropic",
        "--runtime-strategy",
        "fast",
        "--judge-provider",
        "openai",
        "--judge-strategy",
        "balanced",
        "--output-dir",
        "model-artifacts",
      ],
      injected,
    );

    expect(code).toBe(0);
    expect(injected.runEvaluation).toHaveBeenCalledWith({
      runtime: { strategy: "fast", providerOverride: "anthropic" },
      judge: { strategy: "balanced", providerOverride: "openai" },
    });
    expect(injected.writeArtifacts).toHaveBeenCalledTimes(1);
    const [directory, artifacts] = injected.writeArtifacts.mock.calls[0]!;
    expect(directory).toBe("model-artifacts");
    expect(Object.keys(artifacts as object)).toEqual([
      "model-eval-summary.json",
      "model-eval-report.md",
    ]);
    const contents = artifacts as Record<string, string>;
    expect(JSON.parse(contents["model-eval-summary.json"]!)).toEqual(summary());
    expect(contents["model-eval-summary.json"]).toMatch(/\n$/u);
    expect(contents["model-eval-report.md"]).toContain(
      "# Solution Architect Model Eval",
    );
    expect(contents["model-eval-report.md"]).toContain("Result: **PASS**");
  });

  it("returns 1 for model quality failures and still publishes one complete artifact set", async () => {
    const failedSummary = summary(0.7999, [
      { caseId: "low-quality", reason: "Hybrid score was too low." },
    ]);
    const injected = dependencies(failedSummary);

    const code = await runModelEvalCli(
      ["--output-dir", "model-artifacts"],
      injected,
    );

    expect(code).toBe(1);
    expect(injected.stdout.mock.calls[0]?.[0]).toBe("Model eval: FAIL");
    expect(injected.writeArtifacts).toHaveBeenCalledTimes(1);
    expect(
      Object.keys(injected.writeArtifacts.mock.calls[0]?.[1] as object),
    ).toEqual(["model-eval-summary.json", "model-eval-report.md"]);
  });

  it.each([
    [["--runtime-strategy", "slow"], "invalid runtime strategy"],
    [["--judge-strategy", "premium"], "invalid judge strategy"],
    [["--runtime-provider", "unknown"], "invalid runtime provider"],
    [["--judge-provider", "unknown"], "invalid judge provider"],
    [["--runtime-provider"], "missing option value"],
    [
      ["--runtime-strategy", "fast", "--runtime-strategy", "balanced"],
      "duplicate option",
    ],
    [["positional"], "positional argument"],
    [["--api-key", "fake-secret"], "credential option"],
    [["--credentials", "fake-secret"], "credential option"],
    [["--unknown", "value"], "unknown option"],
  ])("returns 2 before side effects for %s (%s)", async (argv) => {
    const injected = dependencies();

    await expect(runModelEvalCli(argv, injected)).resolves.toBe(2);

    expect(injected.runEvaluation).not.toHaveBeenCalled();
    expect(injected.writeArtifacts).not.toHaveBeenCalled();
    expect(injected.stdout).not.toHaveBeenCalled();
    expect(injected.stderr).toHaveBeenCalledTimes(1);
    expect(injected.stderr.mock.calls[0]?.[0]).toMatch(/^Invalid arguments: /u);
    expect(JSON.stringify(injected.stderr.mock.calls)).not.toContain(
      "fake-secret",
    );
  });

  it("returns 2 with fixed redacted errors and never publishes partial artifacts", async () => {
    const sentinel = "fake-model-eval-provider-secret-never-expose";
    const executionFailure = dependencies();
    executionFailure.runEvaluation.mockRejectedValue(new Error(sentinel));

    await expect(
      runModelEvalCli(["--output-dir", "model-artifacts"], executionFailure),
    ).resolves.toBe(2);
    expect(executionFailure.stderr).toHaveBeenCalledWith(
      "Model eval error: The command could not be completed.",
    );
    expect(executionFailure.writeArtifacts).not.toHaveBeenCalled();
    expect(JSON.stringify(executionFailure.stderr.mock.calls)).not.toContain(
      sentinel,
    );

    const writeFailure = dependencies();
    writeFailure.writeArtifacts.mockRejectedValue(new Error(sentinel));
    await expect(
      runModelEvalCli(["--output-dir", "model-artifacts"], writeFailure),
    ).resolves.toBe(2);
    expect(writeFailure.writeArtifacts).toHaveBeenCalledTimes(1);
    expect(writeFailure.stderr).toHaveBeenCalledWith(
      "Model eval error: The command could not be completed.",
    );
    expect(JSON.stringify(writeFailure.stderr.mock.calls)).not.toContain(
      sentinel,
    );
  });
});
