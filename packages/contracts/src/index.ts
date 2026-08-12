/**
 * Shared contracts between the web app, agent orchestration, and evals.
 *
 * ============================================================================
 * THESE CONTRACTS ARE FROZEN.
 *
 * Do not modify them without stopping and documenting why. See the change
 * policy in packages/contracts/README.md.
 * ============================================================================
 *
 * This package contains types only — no runtime code, no dependencies.
 */

// ---------------------------------------------------------------------------
// Providers and model selection
// ---------------------------------------------------------------------------

export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "xai"
  | "openrouter";

export type ModelStrategy = "quality" | "balanced" | "fast";

/**
 * API keys supplied by the user for a single run. Request-scoped pass-through
 * only: these must never be persisted, logged, or included in trace events.
 */
export interface ProviderCredentials {
  openai?: string;
  anthropic?: string;
  google?: string;
  xai?: string;
  openrouter?: string;
}

// ---------------------------------------------------------------------------
// Run request
// ---------------------------------------------------------------------------

export interface AgentRunRequest {
  brief: string;
  strategy: ModelStrategy;

  providerOverride?: ProviderId;
  /** Provider-specific model id. Only meaningful alongside providerOverride. */
  modelOverride?: string;

  credentials?: ProviderCredentials;
}

// ---------------------------------------------------------------------------
// Tracing
// ---------------------------------------------------------------------------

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
  /** ISO 8601 timestamp. */
  timestamp: string;
  type: TraceEventType;
  /** Workflow node that emitted the event, when applicable. */
  node?: string;
  /** Human-readable description for display in the trace UI. */
  label: string;
  durationMs?: number;
  /** Event-specific payload. Must never contain credentials. */
  data?: unknown;
}

// ---------------------------------------------------------------------------
// Usage
// ---------------------------------------------------------------------------

export interface UsageSummary {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  durationMs: number;
  /** USD. Omitted when pricing is unknown for the model used. */
  estimatedCost?: number;
}

// ---------------------------------------------------------------------------
// Agent output
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Run result
// ---------------------------------------------------------------------------

export interface AgentRunResult {
  id: string;

  status: "completed" | "approval_required" | "failed";

  /** Present when status is "completed". */
  output?: SolutionArchitecture;

  usage: UsageSummary;
  trace: TraceEvent[];

  /** Present when status is "failed". */
  error?: {
    code: string;
    message: string;
  };
}

// ---------------------------------------------------------------------------
// Evals
// ---------------------------------------------------------------------------

export interface EvalSummary {
  dataset: string;
  cases: number;

  /** Score per named metric, each in the range 0–1. */
  scores: Record<string, number>;

  overallScore: number;
  baselineScore?: number;

  failures: Array<{
    caseId: string;
    reason: string;
  }>;
}
