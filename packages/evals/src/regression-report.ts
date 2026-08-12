import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { EvalSummary } from "@repo/contracts";

import type { EvalRegressionCheck } from "./regression.js";
import { SOLUTION_ARCHITECT_EVAL_SCORE_IDS } from "./schemas.js";

export interface RegressionReportOptions {
  readonly kind: "evaluation" | "deterministic_oracle";
}

export interface RegressionReportArtifacts {
  readonly "eval-summary.json": string;
  readonly "regression-check.json": string;
  readonly "eval-report.md": string;
}

const escapeMarkdownTableCell = (value: string): string =>
  value
    .replace(/\\/gu, "\\\\")
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/\|/gu, "\\|")
    .replace(/`/gu, "\\`")
    .replace(/\r\n|\r|\n/gu, " ");

const formatCheck = (
  check: EvalRegressionCheck["checks"][number],
): readonly [string, string, string, string] => {
  switch (check.kind) {
    case "minimum_overall_score":
      return [
        "Minimum overall score",
        check.actual.toFixed(4),
        `>= ${check.threshold.toFixed(4)}`,
        check.passed ? "PASS" : "FAIL",
      ];
    case "minimum_score":
      return [
        `Minimum ${check.scoreId}`,
        check.actual.toFixed(4),
        `>= ${check.threshold.toFixed(4)}`,
        check.passed ? "PASS" : "FAIL",
      ];
    case "maximum_failures":
      return [
        "Maximum failures",
        String(check.actual),
        `<= ${check.threshold}`,
        check.passed ? "PASS" : "FAIL",
      ];
    case "maximum_overall_regression":
      return [
        "Maximum overall regression",
        check.actual.toFixed(4),
        `<= ${check.threshold.toFixed(4)}`,
        check.passed ? "PASS" : "FAIL",
      ];
  }
};

const createMarkdownReport = (
  summary: EvalSummary,
  check: EvalRegressionCheck,
  options: RegressionReportOptions,
): string => {
  const lines = ["# Solution Architect Eval Regression", ""];
  if (options.kind === "deterministic_oracle") {
    lines.push(
      "> Synthetic oracle only: this verifies deterministic dataset, runner, scorer, and threshold plumbing. It does not measure model behavior.",
      "",
    );
  }
  lines.push(
    `- Dataset: \`${escapeMarkdownTableCell(summary.dataset)}\``,
    `- Cases: ${summary.cases}`,
    `- Overall score: ${summary.overallScore.toFixed(4)}`,
    `- Failures: ${summary.failures.length}`,
    `- Result: **${check.passed ? "PASS" : "FAIL"}**`,
  );
  if (check.baselineOverallScore !== undefined && check.delta !== undefined) {
    lines.push(
      `- Baseline score: ${check.baselineOverallScore.toFixed(4)}`,
      `- Delta: ${check.delta.toFixed(4)}`,
    );
  }
  lines.push(
    "",
    "## Scores",
    "",
    "| Score | Actual |",
    "| --- | ---: |",
    ...SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map(
      (id) => `| ${id} | ${summary.scores[id]!.toFixed(4)} |`,
    ),
    "",
    "## Checks",
    "",
    "| Check | Actual | Threshold | Result |",
    "| --- | ---: | ---: | :---: |",
    ...check.checks.map((item) => `| ${formatCheck(item).join(" | ")} |`),
  );
  if (summary.failures.length > 0) {
    lines.push(
      "",
      "## Case failures",
      "",
      "| Case | Reason |",
      "| --- | --- |",
      ...summary.failures.map(
        ({ caseId, reason }) =>
          `| \`${escapeMarkdownTableCell(caseId)}\` | ${escapeMarkdownTableCell(reason)} |`,
      ),
    );
  }
  return `${lines.join("\n")}\n`;
};

export const createRegressionReportArtifacts = (
  summary: EvalSummary,
  check: EvalRegressionCheck,
  options: RegressionReportOptions,
): RegressionReportArtifacts => ({
  "eval-summary.json": `${JSON.stringify(summary, null, 2)}\n`,
  "regression-check.json": `${JSON.stringify(check, null, 2)}\n`,
  "eval-report.md": createMarkdownReport(summary, check, options),
});

export const writeRegressionReportArtifacts = async (
  outputDirectory: string,
  artifacts: RegressionReportArtifacts,
): Promise<void> => {
  await mkdir(outputDirectory, { recursive: true });
  const temporaryFiles: string[] = [];
  try {
    for (const [filename, content] of Object.entries(artifacts)) {
      const finalPath = join(outputDirectory, filename);
      const temporaryPath = join(
        outputDirectory,
        `.${filename}.${process.pid}.${randomUUID()}.tmp`,
      );
      temporaryFiles.push(temporaryPath);
      await writeFile(temporaryPath, content, { encoding: "utf8", flag: "wx" });
      await rename(temporaryPath, finalPath);
      temporaryFiles.pop();
    }
  } catch (error) {
    await Promise.all(
      temporaryFiles.map((path) =>
        rm(path, { force: true }).catch(() => undefined),
      ),
    );
    throw error;
  }
};
