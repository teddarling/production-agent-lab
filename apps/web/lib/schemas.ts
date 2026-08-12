/**
 * Zod schemas mirroring the frozen contracts in @repo/contracts.
 *
 * The contracts package is types-only by design; runtime validation at the
 * web boundary lives here. Every schema is `satisfies z.ZodType<T>` against
 * its contract type, so any drift from the frozen shapes fails typecheck.
 */
import { z } from "zod";

import type {
  AgentRunRequest,
  AgentRunResult,
  EvalSummary,
  ModelStrategy,
  ProviderCredentials,
  ProviderId,
  SolutionArchitecture,
  TraceEvent,
  TraceEventType,
  UsageSummary,
} from "@repo/contracts";

export const providerIdSchema = z.enum([
  "openai",
  "anthropic",
  "google",
  "xai",
  "openrouter",
]) satisfies z.ZodType<ProviderId>;

export const modelStrategySchema = z.enum([
  "quality",
  "balanced",
  "fast",
]) satisfies z.ZodType<ModelStrategy>;

export const providerCredentialsSchema = z.object({
  openai: z.string().optional(),
  anthropic: z.string().optional(),
  google: z.string().optional(),
  xai: z.string().optional(),
  openrouter: z.string().optional(),
}) satisfies z.ZodType<ProviderCredentials>;

export const agentRunRequestSchema = z.object({
  brief: z.string(),
  strategy: modelStrategySchema,
  providerOverride: providerIdSchema.optional(),
  modelOverride: z.string().optional(),
  credentials: providerCredentialsSchema.optional(),
}) satisfies z.ZodType<AgentRunRequest>;

export const traceEventTypeSchema = z.enum([
  "run.started",
  "workflow.started",
  "agent.started",
  "agent.completed",
  "tool.started",
  "tool.completed",
  "model.request",
  "model.response",
  "model.fallback",
  "approval.required",
  "run.completed",
  "run.failed",
]) satisfies z.ZodType<TraceEventType>;

export const traceEventSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  type: traceEventTypeSchema,
  node: z.string().optional(),
  label: z.string(),
  durationMs: z.number().optional(),
  data: z.unknown().optional(),
}) satisfies z.ZodType<TraceEvent>;

export const usageSummarySchema = z.object({
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  durationMs: z.number(),
  estimatedCost: z.number().optional(),
}) satisfies z.ZodType<UsageSummary>;

export const solutionArchitectureSchema = z.object({
  executiveSummary: z.string(),
  businessRequirements: z.array(z.string()),
  architecture: z.object({
    frontend: z.array(z.string()).optional(),
    backend: z.array(z.string()).optional(),
    data: z.array(z.string()).optional(),
    infrastructure: z.array(z.string()).optional(),
  }),
  agents: z.array(
    z.object({
      name: z.string(),
      responsibility: z.string(),
    }),
  ),
  automations: z.array(z.string()),
  integrations: z.array(z.string()),
  humanApprovalPoints: z.array(z.string()),
  risks: z.array(z.string()),
  implementationPlan: z.array(
    z.object({
      phase: z.string(),
      deliverables: z.array(z.string()),
    }),
  ),
}) satisfies z.ZodType<SolutionArchitecture>;

export const runStatusSchema = z.enum([
  "completed",
  "approval_required",
  "failed",
]) satisfies z.ZodType<AgentRunResult["status"]>;

export const agentRunResultSchema = z.object({
  id: z.string(),
  status: runStatusSchema,
  output: solutionArchitectureSchema.optional(),
  usage: usageSummarySchema,
  trace: z.array(traceEventSchema),
  error: z
    .object({
      code: z.string(),
      message: z.string(),
    })
    .optional(),
}) satisfies z.ZodType<AgentRunResult>;

export const evalSummarySchema = z.object({
  dataset: z.string(),
  cases: z.number(),
  scores: z.record(z.string(), z.number()),
  overallScore: z.number(),
  baselineScore: z.number().optional(),
  failures: z.array(
    z.object({
      caseId: z.string(),
      reason: z.string(),
    }),
  ),
}) satisfies z.ZodType<EvalSummary>;
