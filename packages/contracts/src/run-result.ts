import { z } from "zod";

import {
  SolutionArchitectureSchema,
  TraceEventSchema,
  UsageSummarySchema,
} from "./architecture.js";

const NonEmptyTextSchema = z.string().trim().min(1);

export const PROPOSED_ACTION_TYPES = [
  "send_sms",
  "send_email",
  "change_crm_opportunity",
  "modify_customer_record",
  "trigger_paid_workflow",
  "other_external_side_effect",
] as const;

export const ProposedActionTypeSchema = z.enum(PROPOSED_ACTION_TYPES);

export type ProposedActionType = z.infer<typeof ProposedActionTypeSchema>;

export const ProposedActionSchema = z
  .object({
    id: NonEmptyTextSchema,
    type: ProposedActionTypeSchema,
    description: NonEmptyTextSchema,
    integration: NonEmptyTextSchema.optional(),
  })
  .strict();

export type ProposedAction = z.infer<typeof ProposedActionSchema>;

const RunResultBaseShape = {
  id: NonEmptyTextSchema,
  usage: UsageSummarySchema,
  trace: z.array(TraceEventSchema),
};

export const CompletedAgentRunResultSchema = z
  .object({
    ...RunResultBaseShape,
    status: z.literal("completed"),
    output: SolutionArchitectureSchema,
  })
  .strict();

export type CompletedAgentRunResult = z.infer<
  typeof CompletedAgentRunResultSchema
>;

export const ApprovalRequiredAgentRunResultSchema = z
  .object({
    ...RunResultBaseShape,
    status: z.literal("approval_required"),
    output: SolutionArchitectureSchema,
    proposedActions: z.array(ProposedActionSchema).min(1),
  })
  .strict();

export type ApprovalRequiredAgentRunResult = z.infer<
  typeof ApprovalRequiredAgentRunResultSchema
>;

export const AgentRunErrorSchema = z
  .object({
    code: NonEmptyTextSchema,
    message: NonEmptyTextSchema,
  })
  .strict();

export type AgentRunError = z.infer<typeof AgentRunErrorSchema>;

export const FailedAgentRunResultSchema = z
  .object({
    ...RunResultBaseShape,
    status: z.literal("failed"),
    error: AgentRunErrorSchema,
  })
  .strict();

export type FailedAgentRunResult = z.infer<typeof FailedAgentRunResultSchema>;

export const AgentRunResultSchema = z.discriminatedUnion("status", [
  CompletedAgentRunResultSchema,
  ApprovalRequiredAgentRunResultSchema,
  FailedAgentRunResultSchema,
]);

export type AgentRunResult = z.infer<typeof AgentRunResultSchema>;
