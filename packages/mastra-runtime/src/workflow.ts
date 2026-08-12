import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

import { SolutionArchitectureSchema } from "@repo/contracts";

import type { SolutionArchitectAgents } from "./agents.js";
import {
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  type SolutionArchitectAgentId,
} from "./constants.js";
import { MastraRuntimeError } from "./errors.js";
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

const AiEnvelopeSchema = IntakeEnvelopeSchema.extend({
  ai: AiArchitectureReportSchema,
}).strict();

const AutomationEnvelopeSchema = AiEnvelopeSchema.extend({
  automation: AutomationArchitectureReportSchema,
}).strict();

const IntegrationEnvelopeSchema = AutomationEnvelopeSchema.extend({
  integration: IntegrationArchitectureReportSchema,
}).strict();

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
  prompt: string,
  schema: z.ZodType<Output>,
): Promise<Output> => {
  let generated: unknown;

  try {
    generated = await agents[agentId].generate(prompt, {
      structuredOutput: {
        schema,
        errorStrategy: "strict",
        jsonPromptInjection: "auto",
      },
    });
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
    execute: async ({ inputData }) => ({
      brief: inputData.brief,
      intake: await generateStructured(
        agents,
        "intake-agent",
        promptWithReports(inputData.brief),
        IntakeAnalysisSchema,
      ),
    }),
  });

  const aiStep = createStep({
    id: "design-ai-architecture",
    inputSchema: IntakeEnvelopeSchema,
    outputSchema: AiEnvelopeSchema,
    execute: async ({ inputData }) => ({
      ...inputData,
      ai: await generateStructured(
        agents,
        "ai-architect",
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
        }),
        AiArchitectureReportSchema,
      ),
    }),
  });

  const automationStep = createStep({
    id: "design-automation-architecture",
    inputSchema: AiEnvelopeSchema,
    outputSchema: AutomationEnvelopeSchema,
    execute: async ({ inputData }) => ({
      ...inputData,
      automation: await generateStructured(
        agents,
        "automation-architect",
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
        }),
        AutomationArchitectureReportSchema,
      ),
    }),
  });

  const integrationStep = createStep({
    id: "design-integration-architecture",
    inputSchema: AutomationEnvelopeSchema,
    outputSchema: IntegrationEnvelopeSchema,
    execute: async ({ inputData }) => ({
      ...inputData,
      integration: await generateStructured(
        agents,
        "integration-architect",
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
        }),
        IntegrationArchitectureReportSchema,
      ),
    }),
  });

  const synthesisStep = createStep({
    id: "synthesize-solution-architecture",
    inputSchema: IntegrationEnvelopeSchema,
    outputSchema: SolutionArchitectureSchema,
    execute: async ({ inputData }) =>
      generateStructured(
        agents,
        "solution-architect",
        promptWithReports(inputData.brief, {
          "Validated intake analysis": inputData.intake,
          "AI architecture report": inputData.ai,
          "Automation architecture report": inputData.automation,
          "Integration architecture report": inputData.integration,
        }),
        SolutionArchitectureSchema,
      ),
  });

  return createWorkflow({
    id: SOLUTION_ARCHITECT_WORKFLOW_ID,
    inputSchema: SolutionArchitectWorkflowInputSchema,
    outputSchema: SolutionArchitectureSchema,
  })
    .then(intakeStep)
    .then(aiStep)
    .then(automationStep)
    .then(integrationStep)
    .then(synthesisStep)
    .commit();
};
