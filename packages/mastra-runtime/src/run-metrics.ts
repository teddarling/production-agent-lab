import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

import type {
  JsonValue,
  TraceEvent,
  TraceEventType,
  UsageSummary,
} from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_AGENT_IDS,
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  type SolutionArchitectAgentId,
  type SolutionArchitectToolId,
} from "./constants.js";
import type { MastraRuntimeErrorCode } from "./errors.js";

const AGENT_LABELS = {
  "intake-agent": "Intake Analyzer",
  "ai-architect": "AI Architect",
  "automation-architect": "Automation Architect",
  "integration-architect": "Integration Architect",
  "solution-architect": "Solution Architect",
} as const satisfies Record<SolutionArchitectAgentId, string>;

const STEP_AGENT_IDS = {
  "analyze-intake": "intake-agent",
  "design-ai-architecture": "ai-architect",
  "design-automation-architecture": "automation-architect",
  "design-integration-architecture": "integration-architect",
  "synthesize-solution-architecture": "solution-architect",
} as const satisfies Record<string, SolutionArchitectAgentId>;

interface RunMetrics {
  readonly runId: string;
  readonly startedAt: number;
  readonly startedPerformance: number;
  workflowStartedAt?: number;
  generationAttempts: number;
  recordedGenerations: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  usageComplete: boolean;
  toolEvents: TimedTraceEvent[];
}

interface TimedTraceEvent {
  readonly timestampMs: number;
  readonly type: TraceEventType;
  readonly node?: string;
  readonly label: string;
  readonly durationMs?: number;
  readonly data?: JsonValue;
}

interface StepTiming {
  readonly status?: unknown;
  readonly startedAt?: unknown;
  readonly endedAt?: unknown;
}

export type RunTerminal =
  | { readonly status: "completed" }
  | {
      readonly status: "approval_required";
      readonly proposedActionCount: number;
    }
  | { readonly status: "failed"; readonly errorCode: MastraRuntimeErrorCode };

const activeRuns = new Map<string, RunMetrics>();
const activeRunContext = new AsyncLocalStorage<string>();

const isTokenCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;

const traceId = (
  runId: string,
  type: TraceEventType,
  node: string | undefined,
  occurrence: number,
): string =>
  `trace_${createHash("sha256")
    .update(JSON.stringify([runId, type, node ?? "", occurrence]), "utf8")
    .digest("hex")}`;

const compareTimedEvents = (
  left: TimedTraceEvent,
  right: TimedTraceEvent,
): number => {
  const timeDifference = left.timestampMs - right.timestampMs;
  if (timeDifference !== 0) return timeDifference;

  const leftRank = SOLUTION_ARCHITECT_AGENT_IDS.indexOf(
    left.node as SolutionArchitectAgentId,
  );
  const rightRank = SOLUTION_ARCHITECT_AGENT_IDS.indexOf(
    right.node as SolutionArchitectAgentId,
  );
  const leftIsAgent = leftRank >= 0;
  const rightIsAgent = rightRank >= 0;
  if (leftIsAgent && rightIsAgent) {
    const rankDifference = leftRank - rightRank;
    if (rankDifference !== 0) return rankDifference;
    return left.type === right.type
      ? 0
      : left.type === "agent.started"
        ? -1
        : 1;
  }

  if (!leftIsAgent && !rightIsAgent) {
    if (left.node !== right.node || left.type === right.type) return 0;
    return left.type === "tool.started" ? -1 : 1;
  }

  if (left.type === "agent.started" || right.type === "agent.completed") {
    return -1;
  }
  if (right.type === "agent.started" || left.type === "agent.completed") {
    return 1;
  }

  return 0;
};

const agentEventsFromSteps = (steps: unknown): TimedTraceEvent[] => {
  const stepRecord = asRecord(steps);
  if (stepRecord === undefined) return [];

  const events: TimedTraceEvent[] = [];
  for (const [stepId, agentId] of Object.entries(STEP_AGENT_IDS)) {
    const timing = asRecord(stepRecord[stepId]) as StepTiming | undefined;
    if (timing === undefined || !isTokenCount(timing.startedAt)) continue;

    events.push({
      timestampMs: timing.startedAt,
      type: "agent.started",
      node: agentId,
      label: `${AGENT_LABELS[agentId]} started.`,
    });
    if (timing.status === "success" && isTokenCount(timing.endedAt)) {
      events.push({
        timestampMs: timing.endedAt,
        type: "agent.completed",
        node: agentId,
        label: `${AGENT_LABELS[agentId]} completed.`,
        durationMs: Math.max(0, timing.endedAt - timing.startedAt),
      });
    }
  }

  return events.sort(compareTimedEvents);
};

const withTraceIds = (
  runId: string,
  events: readonly TimedTraceEvent[],
): TraceEvent[] => {
  const occurrences = new Map<string, number>();

  return events.map(({ timestampMs, ...event }) => {
    const occurrenceKey = `${event.type}\u0000${event.node ?? ""}`;
    const occurrence = occurrences.get(occurrenceKey) ?? 0;
    occurrences.set(occurrenceKey, occurrence + 1);

    return {
      id: traceId(runId, event.type, event.node, occurrence),
      timestamp: new Date(timestampMs).toISOString(),
      ...event,
    };
  });
};

export const beginRunMetrics = (runId: string): void => {
  activeRuns.set(runId, {
    runId,
    startedAt: Date.now(),
    startedPerformance: performance.now(),
    generationAttempts: 0,
    recordedGenerations: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    usageComplete: true,
    toolEvents: [],
  });
};

export const withRunMetricsContext = async <Result>(
  runId: string,
  operation: () => Promise<Result>,
): Promise<Result> => activeRunContext.run(runId, operation);

export interface ToolMetricHandle {
  readonly runId: string;
  readonly toolId: SolutionArchitectToolId;
  readonly startedAt: number;
  readonly startedPerformance: number;
}

export const recordToolStarted = (
  toolId: SolutionArchitectToolId,
): ToolMetricHandle | undefined => {
  const runId = activeRunContext.getStore();
  if (runId === undefined) return undefined;
  const metrics = activeRuns.get(runId);
  if (metrics === undefined) return undefined;

  const startedAt = Date.now();
  metrics.toolEvents.push({
    timestampMs: startedAt,
    type: "tool.started",
    node: toolId,
    label: `Tool ${toolId} started.`,
  });
  return {
    runId,
    toolId,
    startedAt,
    startedPerformance: performance.now(),
  };
};

export const recordToolCompleted = (
  handle: ToolMetricHandle | undefined,
): void => {
  if (handle === undefined) return;
  const metrics = activeRuns.get(handle.runId);
  if (metrics === undefined) return;

  metrics.toolEvents.push({
    timestampMs: Math.max(handle.startedAt, Date.now()),
    type: "tool.completed",
    node: handle.toolId,
    label: `Tool ${handle.toolId} completed.`,
    durationMs: Math.max(0, performance.now() - handle.startedPerformance),
  });
};

export const recordWorkflowStarted = (runId: string): void => {
  const metrics = activeRuns.get(runId);
  if (metrics !== undefined) metrics.workflowStartedAt = Date.now();
};

export const recordGenerationStarted = (runId: string): void => {
  const metrics = activeRuns.get(runId);
  if (metrics !== undefined) metrics.generationAttempts += 1;
};

export const recordGenerationUsage = (runId: string, usage: unknown): void => {
  const metrics = activeRuns.get(runId);
  if (metrics === undefined) return;

  metrics.recordedGenerations += 1;
  const value = asRecord(usage);
  const rawInputTokens = value?.inputTokens;
  const rawOutputTokens = value?.outputTokens;
  const rawTotalTokens = value?.totalTokens;
  const inputValid = isTokenCount(rawInputTokens);
  const outputValid = isTokenCount(rawOutputTokens);
  const totalValid = isTokenCount(rawTotalTokens);
  const inputTokens = inputValid ? rawInputTokens : 0;
  const outputTokens = outputValid ? rawOutputTokens : 0;
  const tokenLowerBound = inputTokens + outputTokens;
  const totalTokens = totalValid ? rawTotalTokens : tokenLowerBound;

  metrics.inputTokens += inputTokens;
  metrics.outputTokens += outputTokens;
  metrics.totalTokens += totalTokens;
  if (
    !inputValid ||
    !outputValid ||
    !totalValid ||
    (totalValid && rawTotalTokens < tokenLowerBound)
  ) {
    metrics.usageComplete = false;
  }
};

export const finishRunMetrics = (
  runId: string,
  terminal: RunTerminal,
  steps?: unknown,
): { readonly usage: UsageSummary; readonly trace: TraceEvent[] } => {
  const metrics = activeRuns.get(runId);
  activeRuns.delete(runId);

  const finishedAt = Date.now();
  const finishedPerformance = performance.now();
  const current =
    metrics ??
    ({
      runId,
      startedAt: finishedAt,
      startedPerformance: finishedPerformance,
      generationAttempts: 0,
      recordedGenerations: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      usageComplete: false,
      toolEvents: [],
    } satisfies RunMetrics);
  const usageComplete =
    current.usageComplete &&
    current.generationAttempts === current.recordedGenerations;
  const usage: UsageSummary = {
    inputTokens: current.inputTokens,
    outputTokens: current.outputTokens,
    totalTokens: current.totalTokens,
    durationMs: Math.max(0, finishedPerformance - current.startedPerformance),
  };
  const events: TimedTraceEvent[] = [
    {
      timestampMs: current.startedAt,
      type: "run.started",
      label: "Run started.",
    },
  ];

  if (current.workflowStartedAt !== undefined) {
    events.push({
      timestampMs: current.workflowStartedAt,
      type: "workflow.started",
      node: SOLUTION_ARCHITECT_WORKFLOW_ID,
      label: "Solution architect workflow started.",
    });
    events.push(
      ...[...agentEventsFromSteps(steps), ...current.toolEvents].sort(
        compareTimedEvents,
      ),
    );
  }
  if (terminal.status === "approval_required") {
    events.push({
      timestampMs: finishedAt,
      type: "approval.required",
      node: SOLUTION_ARCHITECT_WORKFLOW_ID,
      label: "Approval required.",
      data: { proposedActionCount: terminal.proposedActionCount },
    });
  }
  events.push(
    terminal.status === "failed"
      ? {
          timestampMs: finishedAt,
          type: "run.failed",
          label: "Run failed.",
          data: {
            status: "failed",
            errorCode: terminal.errorCode,
            usageComplete,
          },
        }
      : {
          timestampMs: finishedAt,
          type: "run.completed",
          label: "Run completed.",
          data: { status: terminal.status, usageComplete },
        },
  );

  return { usage, trace: withTraceIds(runId, events) };
};
