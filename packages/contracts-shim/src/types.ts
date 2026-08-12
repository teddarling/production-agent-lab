/**
 * TEMPORARY verbatim mirror of the frozen shared contracts.
 *
 * The canonical copy will live in `packages/contracts`, owned by the runtime
 * team. These interfaces are frozen: do not modify them without stopping and
 * documenting why. See docs/decisions/0001-contracts-shim.md.
 */

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "xai"
  | "openrouter";

export type ModelStrategy = "quality" | "balanced" | "fast";

export interface ProviderCredentials {
  openai?: string;
  anthropic?: string;
  google?: string;
  xai?: string;
  openrouter?: string;
}

export interface AgentRunRequest {
  brief: string;
  strategy: ModelStrategy;

  providerOverride?: ProviderId;
  modelOverride?: string;

  credentials?: ProviderCredentials;
}

export type TraceEventType =
  | "run.started"
  | "workflow.started"
  | "agent.started"
  | "agent.completed"
  | "tool.started"
  | "tool.completed"
  | "model.request"
  | "model.response"
  | "model.fallback"
  | "approval.required"
  | "run.completed"
  | "run.failed";

export interface TraceEvent {
  id: string;
  timestamp: string;
  type: TraceEventType;
  node?: string;
  label: string;
  durationMs?: number;
  data?: unknown;
}

export interface UsageSummary {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  durationMs: number;
  estimatedCost?: number;
}

export interface SolutionArchitecture {
  executiveSummary: string;

  businessRequirements: string[];

  architecture: {
    frontend?: string[];
    backend?: string[];
    data?: string[];
    infrastructure?: string[];
  };

  agents: Array<{
    name: string;
    responsibility: string;
  }>;

  automations: string[];
  integrations: string[];
  humanApprovalPoints: string[];
  risks: string[];

  implementationPlan: Array<{
    phase: string;
    deliverables: string[];
  }>;
}

export interface AgentRunResult {
  id: string;

  status: "completed" | "approval_required" | "failed";

  output?: SolutionArchitecture;

  usage: UsageSummary;
  trace: TraceEvent[];

  error?: {
    code: string;
    message: string;
  };
}

export interface EvalSummary {
  dataset: string;
  cases: number;

  scores: Record<string, number>;

  overallScore: number;
  baselineScore?: number;

  failures: Array<{
    caseId: string;
    reason: string;
  }>;
}
