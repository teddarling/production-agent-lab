import {
  MODEL_STRATEGIES,
  PROVIDER_IDS,
  EvalSummarySchema,
  type EvalSummary,
  type ModelStrategy,
  type ProviderId,
} from "@repo/contracts";

import { runSolutionArchitectEval } from "../run-eval.js";
import {
  checkEvalRegression,
  isEvalRegressionConfigurationError,
  type EvalRegressionCheck,
  type EvalRegressionPolicy,
} from "../regression.js";
import { createRegressionReportArtifacts } from "../regression-report.js";
import { createModelEvalReportArtifacts } from "../regression-report.js";
import type { RunModelEvaluationInput } from "../run-model-eval.js";
import type {
  DeterministicEvalCliDependencies,
  EvalCliDependencies,
  ModelEvalCliDependencies,
} from "./dependencies.js";

type ExitCode = 0 | 1 | 2;

class CliArgumentError extends Error {}

interface GenericArguments {
  readonly summary: string;
  readonly policy: string;
  readonly baseline?: string;
  readonly outputDirectory?: string;
}

interface DeterministicArguments {
  readonly outputDirectory?: string;
}

interface ModelEvalArguments extends RunModelEvaluationInput {
  readonly outputDirectory?: string;
}

const parseOptions = (
  argv: readonly string[],
  allowed: readonly string[],
): Readonly<Record<string, string>> => {
  const values: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 2) {
    const option = argv[index];
    if (option === undefined || !option.startsWith("--")) {
      throw new CliArgumentError(
        "Invalid arguments: positional arguments are not supported.",
      );
    }
    if (!allowed.includes(option)) {
      throw new CliArgumentError("Invalid arguments: unknown option.");
    }
    const value = argv[index + 1];
    if (
      value === undefined ||
      value.trim().length === 0 ||
      value.startsWith("--")
    ) {
      throw new CliArgumentError(
        "Invalid arguments: an option value is missing.",
      );
    }
    if (values[option] !== undefined) {
      throw new CliArgumentError(
        `Invalid arguments: ${option} may be supplied once.`,
      );
    }
    values[option] = value;
  }
  return values;
};

const parseGenericArguments = (argv: readonly string[]): GenericArguments => {
  const values = parseOptions(argv, [
    "--summary",
    "--policy",
    "--baseline",
    "--output-dir",
  ]);
  if (values["--summary"] === undefined) {
    throw new CliArgumentError("Invalid arguments: --summary is required.");
  }
  if (values["--policy"] === undefined) {
    throw new CliArgumentError("Invalid arguments: --policy is required.");
  }
  return {
    summary: values["--summary"],
    policy: values["--policy"],
    ...(values["--baseline"] === undefined
      ? {}
      : { baseline: values["--baseline"] }),
    ...(values["--output-dir"] === undefined
      ? {}
      : { outputDirectory: values["--output-dir"] }),
  };
};

const parseDeterministicArguments = (
  argv: readonly string[],
): DeterministicArguments => {
  const values = parseOptions(argv, ["--output-dir"]);
  return values["--output-dir"] === undefined
    ? {}
    : { outputDirectory: values["--output-dir"] };
};

const parseModelEvalArguments = (
  argv: readonly string[],
): ModelEvalArguments => {
  const values = parseOptions(argv, [
    "--runtime-provider",
    "--runtime-strategy",
    "--judge-provider",
    "--judge-strategy",
    "--output-dir",
  ]);
  const runtimeStrategy = values["--runtime-strategy"] ?? "balanced";
  const judgeStrategy = values["--judge-strategy"] ?? "quality";
  const runtimeProvider = values["--runtime-provider"];
  const judgeProvider = values["--judge-provider"];
  if (!MODEL_STRATEGIES.includes(runtimeStrategy as ModelStrategy)) {
    throw new CliArgumentError("Invalid arguments: invalid runtime strategy.");
  }
  if (!MODEL_STRATEGIES.includes(judgeStrategy as ModelStrategy)) {
    throw new CliArgumentError("Invalid arguments: invalid judge strategy.");
  }
  if (
    runtimeProvider !== undefined &&
    !PROVIDER_IDS.includes(runtimeProvider as ProviderId)
  ) {
    throw new CliArgumentError("Invalid arguments: invalid runtime provider.");
  }
  if (
    judgeProvider !== undefined &&
    !PROVIDER_IDS.includes(judgeProvider as ProviderId)
  ) {
    throw new CliArgumentError("Invalid arguments: invalid judge provider.");
  }

  return {
    runtime: {
      strategy: runtimeStrategy as ModelStrategy,
      ...(runtimeProvider === undefined
        ? {}
        : { providerOverride: runtimeProvider as ProviderId }),
    },
    judge: {
      strategy: judgeStrategy as ModelStrategy,
      ...(judgeProvider === undefined
        ? {}
        : { providerOverride: judgeProvider as ProviderId }),
    },
    ...(values["--output-dir"] === undefined
      ? {}
      : { outputDirectory: values["--output-dir"] }),
  };
};

const failedCheckLine = (
  item: EvalRegressionCheck["checks"][number],
  check: EvalRegressionCheck,
): string => {
  switch (item.kind) {
    case "minimum_overall_score":
      return `Failed check: overallScore ${item.actual.toFixed(4)} is below minimum ${item.threshold.toFixed(4)}.`;
    case "minimum_score":
      return `Failed check: scores.${item.scoreId} ${item.actual.toFixed(4)} is below minimum ${item.threshold.toFixed(4)}.`;
    case "maximum_failures":
      return `Failed check: failures ${item.actual} exceeds maximum ${item.threshold}.`;
    case "maximum_overall_regression":
      return `Failed check: overall regression ${item.actual.toFixed(4)} exceeds maximum ${item.threshold.toFixed(4)} (baseline ${check.baselineOverallScore!.toFixed(4)}, current ${check.currentOverallScore.toFixed(4)}, delta ${check.delta!.toFixed(4)}).`;
  }
};

const printResult = (
  label: "Eval regression" | "Deterministic eval regression",
  summary: EvalSummary,
  check: EvalRegressionCheck,
  stdout: (line: string) => void,
): void => {
  stdout(`${label}: ${check.passed ? "PASS" : "FAIL"}`);
  stdout(`Dataset: ${summary.dataset}`);
  stdout(`Cases: ${summary.cases}`);
  stdout(`Overall: ${summary.overallScore.toFixed(4)}`);
  stdout(`Failures: ${summary.failures.length}`);
  for (const item of check.checks) {
    if (!item.passed) stdout(failedCheckLine(item, check));
  }
};

const printSafeError = (
  error: unknown,
  stderr: (line: string) => void,
): void => {
  if (error instanceof CliArgumentError) {
    stderr(error.message);
    return;
  }
  if (isEvalRegressionConfigurationError(error)) {
    stderr(
      `Eval regression configuration error [${error.code}]: ${error.message}`,
    );
    return;
  }
  stderr("Eval regression error: The command could not be completed.");
};

export const runCheckRegressionCli = async (
  argv: readonly string[],
  dependencies: EvalCliDependencies,
): Promise<ExitCode> => {
  try {
    const options = parseGenericArguments(argv);
    const [summaryValue, policyValue, baselineValue] = await Promise.all([
      dependencies.loadJson(options.summary),
      dependencies.loadJson(options.policy),
      options.baseline === undefined
        ? Promise.resolve(undefined)
        : dependencies.loadJson(options.baseline),
    ]);
    const check = checkEvalRegression({
      summary: summaryValue as EvalSummary,
      policy: policyValue as EvalRegressionPolicy,
      ...(baselineValue === undefined
        ? {}
        : { baseline: baselineValue as EvalSummary }),
    });
    const summary = EvalSummarySchema.parse(summaryValue);
    printResult("Eval regression", summary, check, dependencies.stdout);
    if (options.outputDirectory !== undefined) {
      await dependencies.writeReports(
        options.outputDirectory,
        createRegressionReportArtifacts(summary, check, { kind: "evaluation" }),
      );
    }
    return check.passed ? 0 : 1;
  } catch (error) {
    printSafeError(error, dependencies.stderr);
    return 2;
  }
};

export const runDeterministicEvalCli = async (
  argv: readonly string[],
  dependencies: DeterministicEvalCliDependencies,
): Promise<ExitCode> => {
  try {
    const options = parseDeterministicArguments(argv);
    const policyValue = await dependencies.loadDeterministicPolicy();
    const summary = await runSolutionArchitectEval({
      execute: dependencies.execute,
    });
    const check = checkEvalRegression({
      summary,
      policy: policyValue as EvalRegressionPolicy,
    });
    printResult(
      "Deterministic eval regression",
      summary,
      check,
      dependencies.stdout,
    );
    if (options.outputDirectory !== undefined) {
      await dependencies.writeReports(
        options.outputDirectory,
        createRegressionReportArtifacts(summary, check, {
          kind: "deterministic_oracle",
        }),
      );
    }
    return check.passed ? 0 : 1;
  } catch (error) {
    printSafeError(error, dependencies.stderr);
    return 2;
  }
};

export const runModelEvalCli = async (
  argv: readonly string[],
  dependencies: ModelEvalCliDependencies,
): Promise<ExitCode> => {
  try {
    const { outputDirectory, ...selections } = parseModelEvalArguments(argv);
    const summary = EvalSummarySchema.parse(
      await dependencies.runEvaluation(selections),
    );
    dependencies.stdout(
      `Model eval: ${summary.failures.length === 0 ? "PASS" : "FAIL"}`,
    );
    dependencies.stdout(`Dataset: ${summary.dataset}`);
    dependencies.stdout(`Cases: ${summary.cases}`);
    dependencies.stdout(`Overall: ${summary.overallScore.toFixed(4)}`);
    dependencies.stdout(`Failures: ${summary.failures.length}`);
    if (outputDirectory !== undefined) {
      await dependencies.writeArtifacts(
        outputDirectory,
        createModelEvalReportArtifacts(summary, selections),
      );
    }
    return summary.failures.length === 0 ? 0 : 1;
  } catch (error) {
    dependencies.stderr(
      error instanceof CliArgumentError
        ? error.message
        : "Model eval error: The command could not be completed.",
    );
    return 2;
  }
};
