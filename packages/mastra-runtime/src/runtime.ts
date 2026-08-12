import { Mastra } from "@mastra/core/mastra";
import type { LanguageModel } from "ai";

import {
  AgentRunResultSchema,
  type AgentRunResult,
  type FailedAgentRunResult,
} from "@repo/contracts";

import { createSolutionArchitectAgents } from "./agents.js";
import { normalizeArchitectureDecision } from "./approval.js";
import {
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  type SolutionArchitectAgentId,
} from "./constants.js";
import {
  isMastraRuntimeError,
  MastraRuntimeError,
  type MastraRuntimeErrorCode,
} from "./errors.js";
import {
  beginRunMetrics,
  finishRunMetrics,
  recordWorkflowStarted,
} from "./run-metrics.js";
import {
  SolutionArchitectWorkflowInputSchema,
  type SolutionArchitectWorkflowInput,
} from "./schemas.js";
import type { SolutionArchitectToolDependencies } from "./tool-dependencies.js";
import { createSolutionArchitectTools } from "./tools/create-tools.js";
import { createSolutionArchitectWorkflow } from "./workflow.js";

export interface CreateSolutionArchitectRuntimeOptions {
  readonly model: LanguageModel;
  readonly modelOverrides?: Readonly<
    Partial<Record<SolutionArchitectAgentId, LanguageModel>>
  >;
  readonly toolDependencies?: SolutionArchitectToolDependencies;
}

export interface SolutionArchitectRuntime {
  readonly mastra: Mastra;
  readonly execute: (
    input: SolutionArchitectWorkflowInput,
  ) => Promise<AgentRunResult>;
}

const findStepRuntimeError = (
  steps: unknown,
): MastraRuntimeError | undefined => {
  if (typeof steps !== "object" || steps === null) return undefined;

  for (const step of Object.values(steps)) {
    if (
      typeof step === "object" &&
      step !== null &&
      "error" in step &&
      isMastraRuntimeError(step.error)
    ) {
      return step.error;
    }
  }

  return undefined;
};

export const createSolutionArchitectRuntime = ({
  model,
  modelOverrides,
  toolDependencies,
}: CreateSolutionArchitectRuntimeOptions): SolutionArchitectRuntime => {
  const tools = createSolutionArchitectTools(toolDependencies);
  const agents = createSolutionArchitectAgents(model, modelOverrides, tools);
  const workflow = createSolutionArchitectWorkflow(agents);
  const mastra = new Mastra({
    agents,
    tools,
    workflows: { [SOLUTION_ARCHITECT_WORKFLOW_ID]: workflow },
    logger: false,
  });

  return {
    mastra,
    execute: async (input) => {
      const runId = crypto.randomUUID();
      beginRunMetrics(runId);

      const failedResult = (
        code: MastraRuntimeErrorCode,
        message: string,
        steps?: unknown,
      ): FailedAgentRunResult => {
        const { usage, trace } = finishRunMetrics(
          runId,
          { status: "failed", errorCode: code },
          steps,
        );

        return AgentRunResultSchema.parse({
          id: runId,
          status: "failed",
          error: { code, message },
          usage,
          trace,
        }) as FailedAgentRunResult;
      };
      const fail = (
        error: MastraRuntimeError,
        steps?: unknown,
      ): FailedAgentRunResult => failedResult(error.code, error.message, steps);

      const parsedInput = SolutionArchitectWorkflowInputSchema.safeParse(input);
      if (!parsedInput.success)
        return fail(new MastraRuntimeError("INVALID_INPUT"));

      recordWorkflowStarted(runId);
      let result;
      try {
        const run = await workflow.createRun({ runId });
        result = await run.start({ inputData: parsedInput.data });
      } catch (error) {
        return fail(
          isMastraRuntimeError(error)
            ? error
            : new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
                workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
                runId,
              }),
        );
      }

      if (result.status === "failed") {
        return fail(
          findStepRuntimeError(result.steps) ??
            new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
              workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
              runId,
            }),
          result.steps,
        );
      }

      if (result.status !== "success") {
        return fail(
          new MastraRuntimeError("UNEXPECTED_WORKFLOW_STATUS", {
            workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
            runId,
          }),
          result.steps,
        );
      }

      let decision;
      try {
        decision = normalizeArchitectureDecision(result.result);
      } catch {
        return fail(
          new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
            workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
            runId,
          }),
          result.steps,
        );
      }

      const terminal =
        decision.proposedActions.length === 0
          ? ({ status: "completed" } as const)
          : ({
              status: "approval_required",
              proposedActionCount: decision.proposedActions.length,
            } as const);
      const { usage, trace } = finishRunMetrics(runId, terminal, result.steps);

      return AgentRunResultSchema.parse(
        terminal.status === "completed"
          ? {
              id: runId,
              status: "completed",
              output: decision.output,
              usage,
              trace,
            }
          : {
              id: runId,
              status: "approval_required",
              output: decision.output,
              proposedActions: decision.proposedActions,
              usage,
              trace,
            },
      );
    },
  };
};
