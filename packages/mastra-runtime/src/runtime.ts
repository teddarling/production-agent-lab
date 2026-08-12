import { Mastra } from "@mastra/core/mastra";
import type { LanguageModel } from "ai";

import { createSolutionArchitectAgents } from "./agents.js";
import {
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  type SolutionArchitectAgentId,
} from "./constants.js";
import { isMastraRuntimeError, MastraRuntimeError } from "./errors.js";
import {
  SolutionArchitectWorkflowExecutionSchema,
  SolutionArchitectWorkflowInputSchema,
  type SolutionArchitectWorkflowExecution,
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
  ) => Promise<SolutionArchitectWorkflowExecution>;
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
      const parsedInput = SolutionArchitectWorkflowInputSchema.safeParse(input);
      if (!parsedInput.success) {
        throw new MastraRuntimeError("INVALID_INPUT");
      }

      const runId = crypto.randomUUID();
      let result;
      try {
        const run = await workflow.createRun({ runId });
        result = await run.start({ inputData: parsedInput.data });
      } catch (error) {
        if (isMastraRuntimeError(error)) throw error;
        throw new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
          workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
          runId,
        });
      }

      if (result.status === "failed") {
        const stepError = findStepRuntimeError(result.steps);
        if (stepError !== undefined) throw stepError;
        throw new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
          workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
          runId,
        });
      }

      if (result.status !== "success") {
        throw new MastraRuntimeError("UNEXPECTED_WORKFLOW_STATUS", {
          workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
          runId,
        });
      }

      const execution = SolutionArchitectWorkflowExecutionSchema.safeParse({
        runId,
        status: "success",
        output: result.result,
      });
      if (!execution.success) {
        throw new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
          workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
          runId,
        });
      }

      return execution.data;
    },
  };
};
