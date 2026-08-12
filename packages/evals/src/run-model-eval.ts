import type { EvalSummary, ModelStrategy, ProviderId } from "@repo/contracts";
import { createSolutionArchitectRunner } from "@repo/mastra-runtime";
import { resolveModels } from "@repo/model-registry";

import { createSolutionArchitectLlmJudge } from "./llm-judge.js";
import { runSolutionArchitectHybridEval } from "./run-hybrid-eval.js";

export interface ModelEvalSelection {
  readonly strategy: ModelStrategy;
  readonly providerOverride?: ProviderId;
}

export interface RunModelEvaluationInput {
  readonly runtime: ModelEvalSelection;
  readonly judge: ModelEvalSelection;
}

export const runModelEvaluation = async ({
  runtime,
  judge,
}: RunModelEvaluationInput): Promise<EvalSummary> => {
  const executeRuntime = createSolutionArchitectRunner();
  const resolvedJudge = resolveModels(judge);
  const evaluate = createSolutionArchitectLlmJudge({
    model: resolvedJudge.candidates[0].model,
  });

  return runSolutionArchitectHybridEval({
    execute: ({ brief }) => executeRuntime({ brief, ...runtime }),
    judge: evaluate,
  });
};
