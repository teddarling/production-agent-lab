import { z } from "zod";

const NonEmptyTextSchema = z.string().trim().min(1);

export const ArchitectureLayersSchema = z
  .object({
    frontend: z.array(NonEmptyTextSchema).optional(),
    backend: z.array(NonEmptyTextSchema).optional(),
    data: z.array(NonEmptyTextSchema).optional(),
    infrastructure: z.array(NonEmptyTextSchema).optional(),
  })
  .strict();

export type ArchitectureLayers = z.infer<typeof ArchitectureLayersSchema>;

export const AgentRoleSchema = z
  .object({
    name: NonEmptyTextSchema,
    responsibility: NonEmptyTextSchema,
  })
  .strict();

export type AgentRole = z.infer<typeof AgentRoleSchema>;

export const ImplementationPhaseSchema = z
  .object({
    phase: NonEmptyTextSchema,
    deliverables: z.array(NonEmptyTextSchema),
  })
  .strict();

export type ImplementationPhase = z.infer<typeof ImplementationPhaseSchema>;

export const SolutionArchitectureSchema = z
  .object({
    executiveSummary: NonEmptyTextSchema,
    businessRequirements: z.array(NonEmptyTextSchema),
    architecture: ArchitectureLayersSchema,
    agents: z.array(AgentRoleSchema),
    automations: z.array(NonEmptyTextSchema),
    integrations: z.array(NonEmptyTextSchema),
    humanApprovalPoints: z.array(NonEmptyTextSchema),
    risks: z.array(NonEmptyTextSchema),
    implementationPlan: z.array(ImplementationPhaseSchema),
  })
  .strict();

export type SolutionArchitecture = z.infer<typeof SolutionArchitectureSchema>;

export const JsonValueSchema = z.json();

export type JsonValue = z.infer<typeof JsonValueSchema>;

export const TRACE_EVENT_TYPES = [
  "run.started",
  "workflow.started",
  "agent.started",
  "agent.completed",
  "tool.started",
  "tool.completed",
  "model.request",
  "model.response",
  "model.error",
  "model.fallback",
  "approval.required",
  "run.completed",
  "run.failed",
] as const;

export const TraceEventTypeSchema = z.enum(TRACE_EVENT_TYPES);

export type TraceEventType = z.infer<typeof TraceEventTypeSchema>;

export const TraceEventSchema = z
  .object({
    id: NonEmptyTextSchema,
    timestamp: z.iso.datetime({ offset: true }),
    type: TraceEventTypeSchema,
    node: NonEmptyTextSchema.optional(),
    label: NonEmptyTextSchema,
    durationMs: z.number().finite().nonnegative().optional(),
    data: JsonValueSchema.optional(),
  })
  .strict();

export type TraceEvent = z.infer<typeof TraceEventSchema>;

export const UsageSummarySchema = z
  .object({
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
    durationMs: z.number().finite().nonnegative(),
    estimatedCost: z.number().finite().nonnegative().optional(),
  })
  .strict();

export type UsageSummary = z.infer<typeof UsageSummarySchema>;
