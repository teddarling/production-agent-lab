import { randomUUID } from "node:crypto";

import {
  AgentRunRequestSchema,
  AgentRunResultSchema,
  type AgentRunRequest,
  type AgentRunResult,
  type FailedAgentRunResult,
  type JsonValue,
  type TraceEvent,
  type TraceEventType,
  type UsageSummary,
} from "@repo/contracts";
import {
  isModelRegistryError,
  resolveModels,
  type ProviderEnvironment,
  type ResolvedModelCandidate,
} from "@repo/model-registry";

import {
  createSolutionArchitectRuntime,
  type CreateSolutionArchitectRuntimeOptions,
  type SolutionArchitectRuntime,
} from "./runtime.js";

export type RunSolutionArchitect = (
  request: AgentRunRequest,
) => Promise<AgentRunResult>;

export interface SolutionArchitectRunnerDependencies {
  readonly resolveModels: typeof resolveModels;
  readonly createRuntime: (
    options: CreateSolutionArchitectRuntimeOptions,
  ) => Pick<SolutionArchitectRuntime, "execute">;
  readonly createId: () => string;
  readonly now: () => number;
}

export interface CreateSolutionArchitectRunnerOptions {
  readonly environment?: ProviderEnvironment;
  readonly toolDependencies?: CreateSolutionArchitectRuntimeOptions["toolDependencies"];
  readonly dependencies?: SolutionArchitectRunnerDependencies;
}

type SafeRuntimeFailureCode = "AGENT_EXECUTION_FAILED" | "INVALID_AGENT_OUTPUT";

interface PendingTraceEvent {
  readonly timestamp: string;
  readonly type: TraceEventType;
  readonly node?: string;
  readonly label: string;
  readonly durationMs?: number;
  readonly data?: JsonValue;
}

interface AggregatedRun {
  readonly id: string;
  readonly startedAt: number;
  readonly trace: PendingTraceEvent[];
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

const INVALID_REQUEST_ERROR = {
  code: "INVALID_INPUT",
  message: "Solution architect request is invalid.",
} as const;

const WORKFLOW_FAILURE_ERROR = {
  code: "WORKFLOW_EXECUTION_FAILED",
  message: "The solution architect workflow failed.",
} as const;

const ALL_MODELS_FAILED_ERROR = {
  code: "ALL_MODELS_FAILED",
  message: "No configured model completed the solution architect run.",
} as const;

const DEFAULT_DEPENDENCIES: SolutionArchitectRunnerDependencies = {
  resolveModels,
  createRuntime: createSolutionArchitectRuntime,
  createId: randomUUID,
  now: Date.now,
};

const timestamp = (milliseconds: number): string =>
  new Date(milliseconds).toISOString();

const isNestedRunBoundary = ({ type }: TraceEvent): boolean =>
  type === "run.started" || type === "run.completed" || type === "run.failed";

const appendInnerTrace = (
  aggregate: AggregatedRun,
  events: readonly TraceEvent[],
): void => {
  for (const event of events) {
    if (isNestedRunBoundary(event)) continue;
    aggregate.trace.push({
      timestamp: event.timestamp,
      type: event.type,
      label: event.label,
      ...(event.node === undefined ? {} : { node: event.node }),
      ...(event.durationMs === undefined
        ? {}
        : { durationMs: event.durationMs }),
      ...(event.data === undefined ? {} : { data: event.data }),
    });
  }
};

const addUsage = (aggregate: AggregatedRun, usage: UsageSummary): void => {
  aggregate.inputTokens += usage.inputTokens;
  aggregate.outputTokens += usage.outputTokens;
  aggregate.totalTokens += usage.totalTokens;
};

const candidateData = (
  candidate: ResolvedModelCandidate,
  attempt: number,
): {
  readonly attempt: number;
  readonly providerId: ResolvedModelCandidate["providerId"];
  readonly modelId: string;
  readonly selectionSource: ResolvedModelCandidate["selectionSource"];
} => ({
  attempt,
  providerId: candidate.providerId,
  modelId: candidate.modelId,
  selectionSource: candidate.selectionSource,
});

const appendModelEvent = (
  aggregate: AggregatedRun,
  now: () => number,
  type: "model.request" | "model.response" | "model.error" | "model.fallback",
  label: string,
  data: JsonValue,
): void => {
  aggregate.trace.push({
    timestamp: timestamp(now()),
    type,
    label,
    data,
  });
};

const withTraceIds = (
  runId: string,
  events: readonly PendingTraceEvent[],
): TraceEvent[] =>
  events.map((event, index) => ({
    id: `${runId}:trace:${index + 1}`,
    ...event,
  }));

const finishUsage = (
  aggregate: AggregatedRun,
  finishedAt: number,
): UsageSummary => ({
  inputTokens: aggregate.inputTokens,
  outputTokens: aggregate.outputTokens,
  totalTokens: aggregate.totalTokens,
  durationMs: Math.max(0, finishedAt - aggregate.startedAt),
});

const finishResult = (
  aggregate: AggregatedRun,
  now: () => number,
  result:
    | Pick<
        Extract<AgentRunResult, { status: "completed" }>,
        "status" | "output"
      >
    | Pick<
        Extract<AgentRunResult, { status: "approval_required" }>,
        "status" | "output" | "proposedActions"
      >
    | Pick<FailedAgentRunResult, "status" | "error">,
): AgentRunResult => {
  const finishedAt = now();
  aggregate.trace.push(
    result.status === "failed"
      ? {
          timestamp: timestamp(finishedAt),
          type: "run.failed",
          label: "Run failed.",
          data: { status: "failed", errorCode: result.error.code },
        }
      : {
          timestamp: timestamp(finishedAt),
          type: "run.completed",
          label: "Run completed.",
          data: { status: result.status },
        },
  );

  return AgentRunResultSchema.parse({
    id: aggregate.id,
    ...result,
    usage: finishUsage(aggregate, finishedAt),
    trace: withTraceIds(aggregate.id, aggregate.trace),
  });
};

const finishFailure = (
  aggregate: AggregatedRun,
  now: () => number,
  error: FailedAgentRunResult["error"],
): FailedAgentRunResult =>
  finishResult(aggregate, now, {
    status: "failed",
    error,
  }) as FailedAgentRunResult;

const selectionInput = ({
  strategy,
  credentials,
  providerOverride,
  modelOverride,
}: AgentRunRequest): Parameters<typeof resolveModels>[0] => ({
  strategy,
  ...(credentials === undefined ? {} : { credentials }),
  ...(providerOverride === undefined ? {} : { providerOverride }),
  ...(modelOverride === undefined ? {} : { modelOverride }),
});

const isSafeModelFailure = (code: string): code is SafeRuntimeFailureCode =>
  code === "AGENT_EXECUTION_FAILED" || code === "INVALID_AGENT_OUTPUT";

export const createSolutionArchitectRunner = (
  options: CreateSolutionArchitectRunnerOptions = {},
): RunSolutionArchitect => {
  const dependencies = options.dependencies ?? DEFAULT_DEPENDENCIES;

  return async (request) => {
    const aggregate: AggregatedRun = {
      id: dependencies.createId(),
      startedAt: dependencies.now(),
      trace: [],
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    };
    aggregate.trace.push({
      timestamp: timestamp(aggregate.startedAt),
      type: "run.started",
      label: "Run started.",
    });

    const parsedRequest = AgentRunRequestSchema.safeParse(request);
    if (!parsedRequest.success) {
      return finishFailure(aggregate, dependencies.now, INVALID_REQUEST_ERROR);
    }

    let resolvedModels;
    try {
      const input = selectionInput(parsedRequest.data);
      resolvedModels =
        options.environment === undefined
          ? dependencies.resolveModels(input)
          : dependencies.resolveModels(input, {
              environment: options.environment,
            });
    } catch (error) {
      return finishFailure(
        aggregate,
        dependencies.now,
        isModelRegistryError(error)
          ? { code: error.code, message: error.message }
          : WORKFLOW_FAILURE_ERROR,
      );
    }

    for (const [
      candidateIndex,
      candidate,
    ] of resolvedModels.candidates.entries()) {
      const attempt = candidateIndex + 1;
      const metadata = candidateData(candidate, attempt);
      appendModelEvent(
        aggregate,
        dependencies.now,
        "model.request",
        "Model request started.",
        metadata,
      );

      let attemptResult: AgentRunResult;
      try {
        const runtime = dependencies.createRuntime({
          model: candidate.model,
          ...(options.toolDependencies === undefined
            ? {}
            : { toolDependencies: options.toolDependencies }),
        });
        const parsedAttempt = AgentRunResultSchema.safeParse(
          await runtime.execute({ brief: parsedRequest.data.brief }),
        );
        if (!parsedAttempt.success) {
          return finishFailure(
            aggregate,
            dependencies.now,
            WORKFLOW_FAILURE_ERROR,
          );
        }
        attemptResult = parsedAttempt.data;
      } catch {
        return finishFailure(
          aggregate,
          dependencies.now,
          WORKFLOW_FAILURE_ERROR,
        );
      }

      addUsage(aggregate, attemptResult.usage);
      appendInnerTrace(aggregate, attemptResult.trace);

      if (attemptResult.status !== "failed") {
        appendModelEvent(
          aggregate,
          dependencies.now,
          "model.response",
          "Model request completed.",
          metadata,
        );
        return finishResult(
          aggregate,
          dependencies.now,
          attemptResult.status === "completed"
            ? { status: "completed", output: attemptResult.output }
            : {
                status: "approval_required",
                output: attemptResult.output,
                proposedActions: attemptResult.proposedActions,
              },
        );
      }

      if (isSafeModelFailure(attemptResult.error.code)) {
        appendModelEvent(
          aggregate,
          dependencies.now,
          "model.error",
          "Model request failed.",
          { ...metadata, errorCode: attemptResult.error.code },
        );
      }

      if (attemptResult.error.code !== "AGENT_EXECUTION_FAILED") {
        return finishFailure(aggregate, dependencies.now, attemptResult.error);
      }

      const nextCandidate = resolvedModels.candidates[candidateIndex + 1];
      if (nextCandidate !== undefined) {
        appendModelEvent(
          aggregate,
          dependencies.now,
          "model.fallback",
          "Falling back to the next configured model.",
          {
            ...metadata,
            errorCode: "AGENT_EXECUTION_FAILED",
            nextProviderId: nextCandidate.providerId,
            nextModelId: nextCandidate.modelId,
          },
        );
      }
    }

    return finishFailure(aggregate, dependencies.now, ALL_MODELS_FAILED_ERROR);
  };
};

export const runSolutionArchitect: RunSolutionArchitect =
  createSolutionArchitectRunner();
