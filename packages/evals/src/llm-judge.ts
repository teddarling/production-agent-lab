import { generateText, Output, type LanguageModel } from "ai";
import type {
  ApprovalRequiredAgentRunResult,
  CompletedAgentRunResult,
} from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_LLM_JUDGE_SYSTEM_INSTRUCTION,
  buildSolutionArchitectLlmJudgePrompt,
} from "./llm-judge-rubric.js";
import {
  SolutionArchitectLlmJudgeScoreSchema,
  type SolutionArchitectEvalCase,
  type SolutionArchitectLlmJudgeScore,
} from "./schemas.js";

export interface CreateSolutionArchitectLlmJudgeOptions {
  readonly model: LanguageModel;
}

export type SolutionArchitectLlmJudge = (input: {
  readonly evalCase: SolutionArchitectEvalCase;
  readonly result: CompletedAgentRunResult | ApprovalRequiredAgentRunResult;
}) => Promise<SolutionArchitectLlmJudgeScore>;

const judgeOutputTokenBudget = (model: LanguageModel): number =>
  typeof model !== "string" && model.provider === "anthropic.messages"
    ? 8_000
    : 1_000;

export const createSolutionArchitectLlmJudge =
  ({
    model,
  }: CreateSolutionArchitectLlmJudgeOptions): SolutionArchitectLlmJudge =>
  async ({ evalCase, result }) => {
    const generated = await generateText({
      model,
      system: SOLUTION_ARCHITECT_LLM_JUDGE_SYSTEM_INSTRUCTION,
      prompt: buildSolutionArchitectLlmJudgePrompt({
        caseId: evalCase.id,
        brief: evalCase.brief,
        result,
      }),
      output: Output.object({ schema: SolutionArchitectLlmJudgeScoreSchema }),
      maxOutputTokens: judgeOutputTokenBudget(model),
      maxRetries: 0,
    });

    return SolutionArchitectLlmJudgeScoreSchema.parse(generated.output);
  };
