import { z } from "zod";

import {
  AgentRoleSchema,
  AgentRunRequestSchema,
  SolutionArchitectureSchema,
} from "@repo/contracts";

const NonEmptyTextSchema = z.string().trim().min(1);
const TextListSchema = z.array(NonEmptyTextSchema);

export const SolutionArchitectWorkflowInputSchema = z
  .strictObject(AgentRunRequestSchema.shape)
  .pick({ brief: true });

export type SolutionArchitectWorkflowInput = z.infer<
  typeof SolutionArchitectWorkflowInputSchema
>;

export const IntakeAnalysisSchema = z
  .object({
    businessSummary: NonEmptyTextSchema,
    goals: TextListSchema.min(1),
    painPoints: TextListSchema.min(1),
    currentSystems: TextListSchema,
    leadSources: TextListSchema,
    stakeholders: TextListSchema,
    constraints: TextListSchema,
    humanControlRequirements: TextListSchema,
    assumptions: TextListSchema,
    openQuestions: TextListSchema,
  })
  .strict();

export type IntakeAnalysis = z.infer<typeof IntakeAnalysisSchema>;

const AiOpportunitySchema = z
  .object({
    name: NonEmptyTextSchema,
    purpose: NonEmptyTextSchema,
    inputs: TextListSchema,
    outputs: TextListSchema,
    humanOversight: TextListSchema,
  })
  .strict();

export const AiArchitectureReportSchema = z
  .object({
    opportunities: z.array(AiOpportunitySchema).min(1),
    recommendedAgents: z.array(AgentRoleSchema),
    guardrails: TextListSchema,
    risks: TextListSchema,
    assumptions: TextListSchema,
  })
  .strict();

export type AiArchitectureReport = z.infer<typeof AiArchitectureReportSchema>;

const AutomationSchema = z
  .object({
    name: NonEmptyTextSchema,
    trigger: NonEmptyTextSchema,
    actions: TextListSchema.min(1),
    externalSideEffects: TextListSchema,
    humanControlPoints: TextListSchema,
  })
  .strict();

export const AutomationArchitectureReportSchema = z
  .object({
    automations: z.array(AutomationSchema).min(1),
    complexity: z.enum(["low", "medium", "high"]),
    risks: TextListSchema,
    assumptions: TextListSchema,
  })
  .strict();

export type AutomationArchitectureReport = z.infer<
  typeof AutomationArchitectureReportSchema
>;

const IntegrationSchema = z
  .object({
    system: NonEmptyTextSchema,
    purpose: NonEmptyTextSchema,
    reads: TextListSchema,
    writes: TextListSchema,
    requirements: TextListSchema,
    unknowns: TextListSchema,
  })
  .strict();

export const IntegrationArchitectureReportSchema = z
  .object({
    integrations: z.array(IntegrationSchema),
    dataFlows: TextListSchema,
    risks: TextListSchema,
    assumptions: TextListSchema,
  })
  .strict();

export type IntegrationArchitectureReport = z.infer<
  typeof IntegrationArchitectureReportSchema
>;

export const SolutionArchitectWorkflowExecutionSchema = z
  .object({
    runId: NonEmptyTextSchema,
    status: z.literal("success"),
    output: SolutionArchitectureSchema,
  })
  .strict();

export type SolutionArchitectWorkflowExecution = z.infer<
  typeof SolutionArchitectWorkflowExecutionSchema
>;
