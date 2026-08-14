import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import type { SolutionArchitectAgents } from "./agents.js";
import { ArchitectureDecisionSchema } from "./approval.js";
import {
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  type SolutionArchitectAgentId,
} from "./constants.js";
import { MastraRuntimeError } from "./errors.js";
import {
  recordGenerationStarted,
  recordGenerationUsage,
  withRunMetricsContext,
} from "./run-metrics.js";
import {
  AiArchitectureReportSchema,
  AutomationArchitectureReportSchema,
  IntakeAnalysisSchema,
  IntegrationArchitectureReportSchema,
  SolutionArchitectWorkflowInputSchema,
} from "./schemas.js";

const IntakeEnvelopeSchema = z
  .object({
    brief: z.string(),
    intake: IntakeAnalysisSchema,
  })
  .strict();

const SpecialistReportsSchema = z
  .object({
    "design-ai-architecture": AiArchitectureReportSchema,
    "design-automation-architecture": AutomationArchitectureReportSchema,
    "design-integration-architecture": IntegrationArchitectureReportSchema,
  })
  .strict();

const promptWithReports = (
  brief: string,
  reports: Readonly<Record<string, unknown>> = {},
): string =>
  [
    `Client brief:\n${brief}`,
    ...Object.entries(reports).map(
      ([label, report]) => `${label}:\n${JSON.stringify(report)}`,
    ),
  ].join("\n\n");

const generateStructured = async <Output extends object>(
  agents: SolutionArchitectAgents,
  agentId: SolutionArchitectAgentId,
  runId: string,
  prompt: string,
  schema: z.ZodType<Output>,
): Promise<Output> => {
  let generated: unknown;

  recordGenerationStarted(runId);
  try {
    const result = await withRunMetricsContext(runId, () =>
      agents[agentId].generate(prompt, {
        structuredOutput: {
          schema,
          errorStrategy: "strict",
          jsonPromptInjection: "auto",
        },
        toolChoice: "auto",
        maxSteps: 4,
      }),
    );
    recordGenerationUsage(runId, result.totalUsage);
    generated = result;
  } catch (error) {
    if (
      error instanceof z.ZodError ||
      (error instanceof Error &&
        "id" in error &&
        error.id === "STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED")
    ) {
      throw new MastraRuntimeError("INVALID_AGENT_OUTPUT", { agentId });
    }
    throw new MastraRuntimeError("AGENT_EXECUTION_FAILED", { agentId });
  }

  const parsed = schema.safeParse(
    typeof generated === "object" && generated !== null && "object" in generated
      ? generated.object
      : undefined,
  );
  if (!parsed.success) {
    throw new MastraRuntimeError("INVALID_AGENT_OUTPUT", { agentId });
  }

  return parsed.data;
};

export const createSolutionArchitectWorkflow = (
  agents: SolutionArchitectAgents,
) => {
  const intakeStep = createStep({
    id: "analyze-intake",
    inputSchema: SolutionArchitectWorkflowInputSchema,
    outputSchema: IntakeEnvelopeSchema,
    execute: async ({ inputData, runId }) => ({
      brief: inputData.brief,
      intake: await generateStructured(
        agents,
        "intake-agent",
        runId,
        promptWithReports(inputData.brief),
        IntakeAnalysisSchema,
      ),
    }),
  });

  const aiStep = createStep({
    id: "design-ai-architecture",
    inputSchema: IntakeEnvelopeSchema,
    outputSchema: AiArchitectureReportSchema,
    execute: async ({ inputData, runId }) =>
      generateStructured(
        agents,
        "ai-architect",
        runId,
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
        }),
        AiArchitectureReportSchema,
      ),
  });

  const automationStep = createStep({
    id: "design-automation-architecture",
    inputSchema: IntakeEnvelopeSchema,
    outputSchema: AutomationArchitectureReportSchema,
    execute: async ({ inputData, runId }) =>
      generateStructured(
        agents,
        "automation-architect",
        runId,
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
        }),
        AutomationArchitectureReportSchema,
      ),
  });

  const integrationStep = createStep({
    id: "design-integration-architecture",
    inputSchema: IntakeEnvelopeSchema,
    outputSchema: IntegrationArchitectureReportSchema,
    execute: async ({ inputData, runId }) =>
      generateStructured(
        agents,
        "integration-architect",
        runId,
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
        }),
        IntegrationArchitectureReportSchema,
      ),
  });

  const synthesisStep = createStep({
    id: "synthesize-solution-architecture",
    inputSchema: SpecialistReportsSchema,
    outputSchema: ArchitectureDecisionSchema,
    execute: async ({ inputData, getStepResult, runId }) => {
      const { brief, intake } = getStepResult(intakeStep);

      return generateStructured(
        agents,
        "solution-architect",
        runId,
        promptWithReports(brief, {
          "Validated intake analysis": intake,
          "AI architecture report": inputData["design-ai-architecture"],
          "Automation architecture report":
            inputData["design-automation-architecture"],
          "Integration architecture report":
            inputData["design-integration-architecture"],
        }),
        ArchitectureDecisionSchema,
      );
    },
  });

  return createWorkflow({
    id: SOLUTION_ARCHITECT_WORKFLOW_ID,
    inputSchema: SolutionArchitectWorkflowInputSchema,
    outputSchema: ArchitectureDecisionSchema,
  })
    .then(intakeStep)
    .parallel([aiStep, automationStep, integrationStep])
    .then(synthesisStep)
    .commit();
};
