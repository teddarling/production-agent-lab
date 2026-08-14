import type { SolutionArchitectEvalExecutor } from "../run-eval.js";
import type { RegressionReportArtifacts } from "../regression-report.js";
import type { ModelEvalReportArtifacts } from "../regression-report.js";
import type { RunModelEvaluationInput } from "../run-model-eval.js";
import type { EvalSummary } from "@repo/contracts";

export interface EvalCliDependencies {
  readonly loadJson: (path: string) => Promise<unknown>;
  readonly writeReports: (
    outputDirectory: string,
    artifacts: RegressionReportArtifacts,
  ) => Promise<void>;
  readonly stdout: (line: string) => void;
  readonly stderr: (line: string) => void;
}

export interface DeterministicEvalCliDependencies extends EvalCliDependencies {
  readonly execute: SolutionArchitectEvalExecutor;
  readonly loadDeterministicPolicy: () => Promise<unknown>;
}

export interface ModelEvalCliDependencies {
  readonly runEvaluation: (
    input: RunModelEvaluationInput,
  ) => Promise<EvalSummary>;
  readonly writeArtifacts: (
    outputDirectory: string,
    artifacts: ModelEvalReportArtifacts,
  ) => Promise<void>;
  readonly stdout: (line: string) => void;
  readonly stderr: (line: string) => void;
}
