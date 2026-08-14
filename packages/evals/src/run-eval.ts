import {
  EvalSummarySchema,
  type AgentRunRequest,
  type EvalSummary,
} from "@repo/contracts";

import { SOLUTION_ARCHITECT_EVAL_DATASET } from "./dataset.js";
import {
  rejectedSolutionArchitectCaseScoreDetails,
  scoreSolutionArchitectCaseDetails,
  type SolutionArchitectCaseScoreDetails,
} from "./scorers.js";
import {
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS,
  SolutionArchitectEvalDatasetSchema,
  type SolutionArchitectEvalDataset,
  type SolutionArchitectEvalScores,
} from "./schemas.js";

export type SolutionArchitectEvalExecutor = (
  input: Pick<AgentRunRequest, "brief">,
) => Promise<unknown>;

export interface RunSolutionArchitectEvalOptions {
  readonly execute: SolutionArchitectEvalExecutor;
  readonly dataset?: SolutionArchitectEvalDataset;
  readonly baseline?: EvalSummary;
}

const roundScore = (value: number): number => Number(value.toFixed(4));

const validateBaseline = (
  baseline: EvalSummary | undefined,
  dataset: SolutionArchitectEvalDataset,
): EvalSummary | undefined => {
  if (baseline === undefined) return undefined;
  const parsed = EvalSummarySchema.parse(baseline);
  if (parsed.dataset !== dataset.id || parsed.cases !== dataset.cases.length) {
    throw new Error(
      "The evaluation baseline is incompatible with the dataset.",
    );
  }
  return parsed;
};

const aggregateScores = (
  caseScores: readonly SolutionArchitectCaseScoreDetails[],
): SolutionArchitectEvalScores =>
  Object.fromEntries(
    SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [
      id,
      caseScores.reduce((total, score) => total + score.rawScores[id], 0) /
        caseScores.length,
    ]),
  ) as SolutionArchitectEvalScores;

export const runSolutionArchitectEval = async ({
  execute,
  dataset = SOLUTION_ARCHITECT_EVAL_DATASET,
  baseline,
}: RunSolutionArchitectEvalOptions): Promise<EvalSummary> => {
  const parsedDataset = SolutionArchitectEvalDatasetSchema.parse(dataset);
  const parsedBaseline = validateBaseline(baseline, parsedDataset);
  const caseScores: SolutionArchitectCaseScoreDetails[] = [];

  for (const evalCase of parsedDataset.cases) {
    let result: unknown;
    try {
      result = await execute({ brief: evalCase.brief });
    } catch {
      caseScores.push(rejectedSolutionArchitectCaseScoreDetails(evalCase.id));
      continue;
    }

    caseScores.push(scoreSolutionArchitectCaseDetails({ evalCase, result }));
  }

  const rawScores = aggregateScores(caseScores);
  const rawOverall = SOLUTION_ARCHITECT_EVAL_SCORE_IDS.reduce(
    (total, id) =>
      total + rawScores[id] * SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS[id],
    0,
  );
  const scores = Object.fromEntries(
    SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [
      id,
      roundScore(rawScores[id]),
    ]),
  );

  return EvalSummarySchema.parse({
    dataset: parsedDataset.id,
    cases: parsedDataset.cases.length,
    scores,
    overallScore: roundScore(rawOverall),
    ...(parsedBaseline === undefined
      ? {}
      : { baselineScore: parsedBaseline.overallScore }),
    failures: caseScores.flatMap(({ caseScore }) =>
      caseScore.failureReasons.length === 0
        ? []
        : [
            {
              caseId: caseScore.caseId,
              reason: caseScore.failureReasons.join(" "),
            },
          ],
    ),
  });
};
