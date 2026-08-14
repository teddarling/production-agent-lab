import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import type { EvalSummary } from "@repo/contracts";

import { checkEvalRegression } from "@repo/evals";
import {
  createRegressionReportArtifacts,
  writeRegressionReportArtifacts,
} from "../src/regression-report.js";

const summary: EvalSummary = {
  dataset: "report-fixture-v1",
  cases: 2,
  scores: {
    schemaValidity: 1,
    requirementsExtraction: 0.9,
    specialistCoverage: 0.8,
    integrationIdentification: 0.7,
    architectureCorrectness: 0.6,
    solutionCompleteness: 0.5,
    approvalControlConformance: 1,
    groundedness: 0.75,
  },
  overallScore: 0.8,
  baselineScore: 0.81,
  failures: [
    {
      caseId: "case|one",
      reason: "Approval <missing> | verification.",
    },
  ],
};

const check = checkEvalRegression({
  summary,
  baseline: { ...summary, overallScore: 0.81, baselineScore: undefined },
  policy: {
    minimumOverallScore: 0.8,
    minimumScores: { schemaValidity: 1 },
    maximumFailures: 1,
    maximumOverallRegression: 0.01,
  },
});

describe("regression report artifacts", () => {
  it("creates stable JSON and Markdown without raw result content", () => {
    const first = createRegressionReportArtifacts(summary, check, {
      kind: "evaluation",
    });
    const second = createRegressionReportArtifacts(summary, check, {
      kind: "evaluation",
    });

    expect(first).toEqual(second);
    expect(Object.keys(first)).toEqual([
      "eval-summary.json",
      "regression-check.json",
      "eval-report.md",
    ]);
    expect(first["eval-summary.json"]).toBe(
      `${JSON.stringify(summary, null, 2)}\n`,
    );
    expect(first["regression-check.json"]).toBe(
      `${JSON.stringify(check, null, 2)}\n`,
    );
    expect(first["eval-report.md"].startsWith("# ")).toBe(true);
    expect(first["eval-report.md"]).toContain("| schemaValidity | 1.0000 |");
    expect(first["eval-report.md"]).toContain(
      "| approvalControlConformance | 1.0000 |",
    );
    expect(first["eval-report.md"]).not.toContain("approvalControlSafety");
    expect(first["eval-report.md"]).toContain("case\\|one");
    expect(first["eval-report.md"]).toContain(
      "Approval &lt;missing&gt; \\| verification.",
    );
    expect(first["eval-report.md"].endsWith("\n")).toBe(true);
    expect(JSON.stringify(first)).not.toContain("provider-secret");
  });

  it("marks deterministic reports and writes exactly three final files", async () => {
    const artifacts = createRegressionReportArtifacts(summary, check, {
      kind: "deterministic_oracle",
    });
    expect(artifacts["eval-report.md"]).toContain("\n> ");
    expect(artifacts["eval-report.md"].toLowerCase()).toContain(
      "deterministic",
    );
    const directory = await mkdtemp(join(tmpdir(), "eval-report-test-"));

    try {
      await writeRegressionReportArtifacts(directory, artifacts);

      expect((await readdir(directory)).sort()).toEqual([
        "eval-report.md",
        "eval-summary.json",
        "regression-check.json",
      ]);
      for (const [filename, content] of Object.entries(artifacts)) {
        await expect(readFile(join(directory, filename), "utf8")).resolves.toBe(
          content,
        );
      }
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});
