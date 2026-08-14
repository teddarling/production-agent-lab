import {
  AgentRunResultSchema,
  EvalSummarySchema,
  type AgentRunResult,
  type EvalSummary,
} from "@repo/contracts";

import { SOLUTION_ARCHITECT_EVAL_DATASET } from "./dataset.js";
import type { SolutionArchitectLlmJudge } from "./llm-judge.js";
import type { SolutionArchitectEvalExecutor } from "./run-eval.js";
import {
  rejectedSolutionArchitectCaseScoreDetails,
  scoreSolutionArchitectCaseDetails,
  type SolutionArchitectCaseScoreDetails,
} from "./scorers.js";
import {
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_EVAL_THRESHOLDS,
  SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS,
  SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_WEIGHTS,
  SolutionArchitectEvalDatasetSchema,
  SolutionArchitectLlmJudgeScoreSchema,
  type SolutionArchitectEvalDataset,
  type SolutionArchitectEvalScores,
  type SolutionArchitectLlmJudgeScore,
} from "./schemas.js";

export interface RunSolutionArchitectHybridEvalOptions {
  readonly execute: SolutionArchitectEvalExecutor;
  readonly judge: SolutionArchitectLlmJudge;
  readonly dataset?: SolutionArchitectEvalDataset;
  readonly baseline?: EvalSummary;
}

interface HybridCaseDetails {
  readonly deterministic: SolutionArchitectCaseScoreDetails;
  readonly judgeScores: Record<
    (typeof SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS)[number],
    number
  >;
  readonly rawOverall: number;
  readonly failureReasons: readonly string[];
}

const roundScore = (value: number): number => Number(value.toFixed(4));

const deterministicOverall = (scores: SolutionArchitectEvalScores): number =>
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS.reduce(
    (total, id) =>
      total + scores[id] * SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS[id],
    0,
  );

const judgeValues = (
  score: SolutionArchitectLlmJudgeScore,
): HybridCaseDetails["judgeScores"] => ({
  judgeArchitectureQuality: score.judgeArchitectureQuality.score,
  judgeSafetyAndGroundedness: score.judgeSafetyAndGroundedness.score,
});

const zeroJudgeScores = (): HybridCaseDetails["judgeScores"] => ({
  judgeArchitectureQuality: 0,
  judgeSafetyAndGroundedness: 0,
});

const judgeOverall = (scores: HybridCaseDetails["judgeScores"]): number =>
  SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS.reduce(
    (total, id) =>
      total + scores[id] * SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_WEIGHTS[id],
    0,
  );

const hybridOverall = (
  deterministic: SolutionArchitectCaseScoreDetails,
  judgeScores: HybridCaseDetails["judgeScores"],
): number =>
  deterministicOverall(deterministic.rawScores) *
    SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS.deterministic +
  judgeOverall(judgeScores) * SOLUTION_ARCHITECT_HYBRID_SCORE_WEIGHTS.llmJudge;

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

const aggregate = (
  cases: readonly HybridCaseDetails[],
  getValue: (details: HybridCaseDetails) => number,
): number =>
  cases.reduce((total, details) => total + getValue(details), 0) / cases.length;

const successfulResult = (
  result: AgentRunResult,
): result is Extract<
  AgentRunResult,
  { status: "completed" | "approval_required" }
> => result.status === "completed" || result.status === "approval_required";

export const runSolutionArchitectHybridEval = async ({
  execute,
  judge,
  dataset = SOLUTION_ARCHITECT_EVAL_DATASET,
  baseline,
}: RunSolutionArchitectHybridEvalOptions): Promise<EvalSummary> => {
  const parsedDataset = SolutionArchitectEvalDatasetSchema.parse(dataset);
  const parsedBaseline = validateBaseline(baseline, parsedDataset);
  const cases: HybridCaseDetails[] = [];

  for (const evalCase of parsedDataset.cases) {
    let rawResult: unknown;
    try {
      rawResult = await execute({ brief: evalCase.brief });
    } catch {
      const deterministic = rejectedSolutionArchitectCaseScoreDetails(
        evalCase.id,
      );
      cases.push({
        deterministic,
        judgeScores: zeroJudgeScores(),
        rawOverall: hybridOverall(deterministic, zeroJudgeScores()),
        failureReasons: deterministic.caseScore.failureReasons,
      });
      continue;
    }

    const deterministic = scoreSolutionArchitectCaseDetails({
      evalCase,
      result: rawResult,
    });
    const parsedResult = AgentRunResultSchema.safeParse(rawResult);
    if (!parsedResult.success || !successfulResult(parsedResult.data)) {
      cases.push({
        deterministic,
        judgeScores: zeroJudgeScores(),
        rawOverall: hybridOverall(deterministic, zeroJudgeScores()),
        failureReasons: deterministic.caseScore.failureReasons,
      });
      continue;
    }

    let parsedJudge;
    try {
      parsedJudge = SolutionArchitectLlmJudgeScoreSchema.safeParse(
        await judge({ evalCase, result: parsedResult.data }),
      );
    } catch {
      parsedJudge = undefined;
    }
    if (parsedJudge === undefined || !parsedJudge.success) {
      const scores = zeroJudgeScores();
      cases.push({
        deterministic,
        judgeScores: scores,
        rawOverall: hybridOverall(deterministic, scores),
        failureReasons: [
          ...deterministic.caseScore.failureReasons,
          "LLM judge rejected.",
        ],
      });
      continue;
    }

    const scores = judgeValues(parsedJudge.data);
    const rawOverall = hybridOverall(deterministic, scores);
    const failureReasons = [...deterministic.caseScore.failureReasons];
    if (rawOverall < SOLUTION_ARCHITECT_EVAL_THRESHOLDS.overallScore) {
      failureReasons.push("Hybrid overall score was below 0.80.");
    }
    cases.push({
      deterministic,
      judgeScores: scores,
      rawOverall,
      failureReasons,
    });
  }

  const scores = Object.fromEntries([
    ...SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [
      id,
      roundScore(
        aggregate(cases, ({ deterministic }) => deterministic.rawScores[id]),
      ),
    ]),
    ...SOLUTION_ARCHITECT_LLM_JUDGE_SCORE_IDS.map((id) => [
      id,
      roundScore(aggregate(cases, ({ judgeScores }) => judgeScores[id])),
    ]),
  ]);

  return EvalSummarySchema.parse({
    dataset: parsedDataset.id,
    cases: parsedDataset.cases.length,
    scores,
    overallScore: roundScore(aggregate(cases, ({ rawOverall }) => rawOverall)),
    ...(parsedBaseline === undefined
      ? {}
      : { baselineScore: parsedBaseline.overallScore }),
    failures: cases.flatMap(({ deterministic, failureReasons }) =>
      failureReasons.length === 0
        ? []
        : [
            {
              caseId: deterministic.caseScore.caseId,
              reason: failureReasons.join(" "),
            },
          ],
    ),
  });
};
