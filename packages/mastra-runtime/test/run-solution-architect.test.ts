import type { LanguageModel } from "ai";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  AgentRunResultSchema,
  type AgentRunRequest,
  type AgentRunResult,
  type FailedAgentRunResult,
  type ProviderId,
  type TraceEvent,
  type UsageSummary,
} from "@repo/contracts";
import {
  ModelRegistryError,
  resolveModels,
  type ProviderEnvironment,
  type ResolvedModelCandidate,
  type ResolvedModels,
} from "@repo/model-registry";
import {
  createSolutionArchitectRunner,
  runSolutionArchitect,
  type CreateSolutionArchitectRunnerOptions,
  type CreateSolutionArchitectRuntimeOptions,
  type RunSolutionArchitect,
  type SolutionArchitectRunnerDependencies,
  type SolutionArchitectRuntime,
  type SolutionArchitectToolDependencies,
} from "@repo/mastra-runtime";

const request = {
  brief: "Design a controlled lead follow-up workflow.",
  strategy: "balanced",
} as const satisfies AgentRunRequest;

const output = {
  executiveSummary: "A controlled follow-up workflow.",
  businessRequirements: ["Improve follow-up consistency"],
  architecture: { backend: ["Agent runtime"] },
  agents: [{ name: "Drafting Agent", responsibility: "Draft messages" }],
  automations: ["Create follow-up tasks"],
  integrations: ["CRM"],
  humanApprovalPoints: [],
  risks: ["Stale CRM data"],
  implementationPlan: [{ phase: "Pilot", deliverables: ["Pilot workflow"] }],
};

const proposedAction = {
  id: "action_123",
  type: "send_email" as const,
  description: "Send the approved follow-up email.",
  integration: "CRM",
};

const providerEnvironmentNames = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  xai: "XAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
} as const;

const displayNames = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  xai: "xAI",
  openrouter: "OpenRouter",
} as const;

const modelIds = {
  openai: "openai-test-model",
  anthropic: "anthropic-test-model",
  google: "google-test-model",
  xai: "xai-test-model",
  openrouter: "openrouter/test-model",
} as const;

const makeModel = (providerId: ProviderId): LanguageModel =>
  new MockLanguageModelV3({
    provider: `${providerId}.test`,
    modelId: modelIds[providerId],
  });

const makeCandidate = (providerId: ProviderId): ResolvedModelCandidate => ({
  providerId,
  modelId: modelIds[providerId],
  model: makeModel(providerId),
  providerMetadata: {
    id: providerId,
    displayName: displayNames[providerId],
    environmentVariable: providerEnvironmentNames[providerId],
  },
  modelMetadata: {
    providerId,
    modelId: modelIds[providerId],
    displayName: modelIds[providerId],
    recommendedStrategies: ["balanced"],
    source: "catalog",
  },
  selectionSource: "strategy",
  credentialSource: "request",
});

const usage = (
  inputTokens: number,
  outputTokens: number,
  totalTokens: number,
  durationMs = 10,
): UsageSummary => ({ inputTokens, outputTokens, totalTokens, durationMs });

const trace = (
  id: string,
  type: TraceEvent["type"],
  timestamp: string,
  options: Pick<TraceEvent, "node" | "label" | "durationMs" | "data"> & {
    readonly label: string;
  },
): TraceEvent => ({ id, type, timestamp, ...options });

const nestedTrace = (attempt: string): TraceEvent[] => [
  trace(`${attempt}-run-started`, "run.started", "2026-08-12T12:00:00.000Z", {
    label: "Nested run started.",
  }),
  trace(
    `${attempt}-workflow-started`,
    "workflow.started",
    "2026-08-12T12:00:00.001Z",
    { node: `${attempt}-workflow`, label: "Nested workflow started." },
  ),
  trace(
    `${attempt}-agent-started`,
    "agent.started",
    "2026-08-12T12:00:00.002Z",
    {
      node: `${attempt}-agent`,
      label: "Nested agent started.",
      durationMs: 7,
      data: { source: attempt, evidenceCount: 2 },
    },
  ),
  trace(
    `${attempt}-run-completed`,
    "run.completed",
    "2026-08-12T12:00:00.003Z",
    { label: "Nested run completed." },
  ),
];

const completed = (
  id: string,
  attemptUsage = usage(2, 3, 5),
  attemptTrace = nestedTrace(id),
): AgentRunResult => ({
  id,
  status: "completed",
  output,
  usage: attemptUsage,
  trace: attemptTrace,
});

const approvalRequired = (
  id: string,
  attemptUsage = usage(2, 3, 5),
  attemptTrace = nestedTrace(id),
): AgentRunResult => ({
  id,
  status: "approval_required",
  output: { ...output, humanApprovalPoints: [proposedAction.description] },
  proposedActions: [proposedAction],
  usage: attemptUsage,
  trace: attemptTrace,
});

const failureMessages = {
  INVALID_INPUT: "Solution architect input is invalid.",
  AGENT_EXECUTION_FAILED: "An agent could not complete its step.",
  INVALID_AGENT_OUTPUT: "An agent returned invalid structured output.",
  WORKFLOW_EXECUTION_FAILED: "The solution architect workflow failed.",
  UNEXPECTED_WORKFLOW_STATUS:
    "The solution architect workflow did not complete.",
} as const;

type RuntimeFailureCode = keyof typeof failureMessages;

const failed = (
  id: string,
  code: RuntimeFailureCode,
  attemptUsage = usage(1, 1, 2),
  attemptTrace: TraceEvent[] = [
    ...nestedTrace(id).slice(0, -1),
    trace(`${id}-run-failed`, "run.failed", "2026-08-12T12:00:00.003Z", {
      label: "Nested run failed.",
      data: { errorCode: code },
    }),
  ],
): FailedAgentRunResult => ({
  id,
  status: "failed",
  error: { code, message: failureMessages[code] },
  usage: attemptUsage,
  trace: attemptTrace,
});

const makeResolvedModels = (
  candidates: readonly [ResolvedModelCandidate, ...ResolvedModelCandidate[]],
): ResolvedModels => ({ strategy: "balanced", candidates });

interface HarnessOptions {
  readonly candidates?: readonly [
    ResolvedModelCandidate,
    ...ResolvedModelCandidate[],
  ];
  readonly results?: readonly (AgentRunResult | Error)[];
  readonly environment?: ProviderEnvironment;
  readonly resolveError?: Error;
  readonly constructError?: Error;
  readonly ids?: readonly string[];
  readonly times?: readonly number[];
  readonly toolDependencies?: SolutionArchitectToolDependencies;
}

const makeHarness = ({
  candidates = [makeCandidate("openai")],
  results = [completed("attempt-1")],
  environment,
  resolveError,
  constructError,
  ids = ["outer-run"],
  times = [1_000, 1_050],
  toolDependencies,
}: HarnessOptions = {}) => {
  let resultIndex = 0;
  let idIndex = 0;
  let timeIndex = 0;
  const execute = vi.fn(async () => {
    const result = results[resultIndex++];
    if (result instanceof Error) throw result;
    if (result === undefined) throw new Error("Missing test result");
    return result;
  });
  const resolveModelsDependency = vi.fn<typeof resolveModels>(() => {
    if (resolveError !== undefined) throw resolveError;
    return makeResolvedModels(candidates);
  });
  const createRuntime = vi.fn(
    (options: CreateSolutionArchitectRuntimeOptions) => {
      void options;
      if (constructError !== undefined) throw constructError;
      return { execute };
    },
  );
  const dependencies: SolutionArchitectRunnerDependencies = {
    resolveModels: resolveModelsDependency,
    createRuntime,
    createId: () => ids[idIndex++] ?? `outer-run-${idIndex}`,
    now: () => times[timeIndex++] ?? times.at(-1) ?? 0,
  };
  const options: CreateSolutionArchitectRunnerOptions = {
    ...(environment === undefined ? {} : { environment }),
    ...(toolDependencies === undefined ? {} : { toolDependencies }),
    dependencies,
  };

  return {
    runner: createSolutionArchitectRunner(options),
    execute,
    resolveModels: resolveModelsDependency,
    createRuntime,
  };
};

const requireFailure = (result: AgentRunResult): FailedAgentRunResult => {
  expect(result.status).toBe("failed");
  if (result.status !== "failed") throw new Error("Expected failure");
  return result;
};

const expectValidOuterResult = (result: AgentRunResult, id = "outer-run") => {
  expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
  expect(result.id).toBe(id);
  expect(result.trace[0]?.type).toBe("run.started");
  expect(result.trace.at(-1)?.type).toMatch(/^run\.(completed|failed)$/u);
  expect(
    result.trace.filter(({ type }) => type === "run.started"),
  ).toHaveLength(1);
  expect(
    result.trace.filter(
      ({ type }) => type === "run.completed" || type === "run.failed",
    ),
  ).toHaveLength(1);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("run solution architect public API", () => {
  it("exports the exact frozen runner types and functions", () => {
    type ExpectedRunner = (request: AgentRunRequest) => Promise<AgentRunResult>;
    type ExpectedDependencies = {
      readonly resolveModels: typeof resolveModels;
      readonly createRuntime: (
        options: CreateSolutionArchitectRuntimeOptions,
      ) => Pick<SolutionArchitectRuntime, "execute">;
      readonly createId: () => string;
      readonly now: () => number;
    };
    type ExpectedOptions = {
      readonly environment?: ProviderEnvironment;
      readonly toolDependencies?: CreateSolutionArchitectRuntimeOptions["toolDependencies"];
      readonly dependencies?: SolutionArchitectRunnerDependencies;
    };

    expectTypeOf<RunSolutionArchitect>().toEqualTypeOf<ExpectedRunner>();
    expectTypeOf<SolutionArchitectRunnerDependencies>().toEqualTypeOf<ExpectedDependencies>();
    expectTypeOf<CreateSolutionArchitectRunnerOptions>().toEqualTypeOf<ExpectedOptions>();
    expectTypeOf(
      createSolutionArchitectRunner,
    ).returns.toEqualTypeOf<RunSolutionArchitect>();
    expectTypeOf(runSolutionArchitect).toEqualTypeOf<RunSolutionArchitect>();
    expect(createSolutionArchitectRunner).toBeTypeOf("function");
    expect(runSolutionArchitect).toBeTypeOf("function");
  });
});

describe("request validation and model resolution", () => {
  it("rejects the full invalid request before model resolution", async () => {
    const harness = makeHarness();

    const result = await harness.runner({
      ...request,
      brief: "   ",
    } as AgentRunRequest);

    expect(requireFailure(result).error).toEqual({
      code: "INVALID_INPUT",
      message: "Solution architect request is invalid.",
    });
    expect(harness.resolveModels).not.toHaveBeenCalled();
    expect(harness.createRuntime).not.toHaveBeenCalled();
    expectValidOuterResult(result);
  });

  it.each([
    [
      "a model override without its required provider override",
      { ...request, modelOverride: "unscoped-model" },
    ],
    [
      "an unknown top-level field",
      { ...request, unexpected: "must-not-be-accepted" },
    ],
  ] as const)("rejects %s before model resolution", async (caseName, input) => {
    void caseName;
    const harness = makeHarness();

    const result = await harness.runner(input as unknown as AgentRunRequest);

    expect(requireFailure(result).error).toEqual({
      code: "INVALID_INPUT",
      message: "Solution architect request is invalid.",
    });
    expect(harness.resolveModels).not.toHaveBeenCalled();
    expect(harness.createRuntime).not.toHaveBeenCalled();
  });

  it("passes request selection and credentials to the registry and replaces ambient environment", async () => {
    const environment = {
      OPENAI_API_KEY: "environment-secret",
    } satisfies ProviderEnvironment;
    const credentials = { openai: "request-secret" };
    const harness = makeHarness({ environment });

    await harness.runner({
      brief: request.brief,
      strategy: "quality",
      providerOverride: "openai",
      modelOverride: "requested-model",
      credentials,
    });

    expect(harness.resolveModels).toHaveBeenCalledOnce();
    expect(harness.resolveModels).toHaveBeenCalledWith(
      {
        strategy: "quality",
        providerOverride: "openai",
        modelOverride: "requested-model",
        credentials,
      },
      { environment },
    );
  });

  it("uses candidates in exact resolved order and passes tool dependencies to every fresh runtime", async () => {
    const candidates = [
      makeCandidate("anthropic"),
      makeCandidate("openai"),
      makeCandidate("google"),
    ] as const;
    const toolDependencies: SolutionArchitectToolDependencies = {
      capabilityResearch: {
        searchCapabilities: vi.fn(async () => []),
        lookupCapability: vi.fn(async () => undefined),
      },
    };
    const harness = makeHarness({
      candidates,
      results: [
        failed("attempt-1", "AGENT_EXECUTION_FAILED"),
        failed("attempt-2", "AGENT_EXECUTION_FAILED"),
        completed("attempt-3"),
      ],
      toolDependencies,
    });

    const result = await harness.runner(request);

    expect(result.status).toBe("completed");
    expect(
      harness.createRuntime.mock.calls.map(([options]) => options.model),
    ).toEqual(candidates.map(({ model }) => model));
    expect(harness.createRuntime).toHaveBeenCalledTimes(3);
    for (const [options] of harness.createRuntime.mock.calls) {
      expect(options.toolDependencies).toBe(toolDependencies);
    }
    expect(harness.execute).toHaveBeenCalledTimes(3);
    expect(harness.execute).toHaveBeenNthCalledWith(1, {
      brief: request.brief,
    });
  });

  it("uses only the single override candidate returned by the registry", async () => {
    const candidate = {
      ...makeCandidate("xai"),
      selectionSource: "model_override" as const,
    };
    const harness = makeHarness({
      candidates: [candidate],
      results: [failed("attempt-1", "AGENT_EXECUTION_FAILED")],
    });

    const result = await harness.runner({
      ...request,
      providerOverride: "xai",
      modelOverride: "custom-model",
    });

    expect(requireFailure(result).error.code).toBe("ALL_MODELS_FAILED");
    expect(harness.createRuntime).toHaveBeenCalledOnce();
    expect(harness.execute).toHaveBeenCalledOnce();
  });

  it("returns registry errors unchanged and starts no runtime attempts", async () => {
    const harness = makeHarness({
      resolveError: new ModelRegistryError("NO_AVAILABLE_MODELS"),
    });

    const result = await harness.runner(request);

    expect(requireFailure(result).error).toEqual({
      code: "NO_AVAILABLE_MODELS",
      message: "No configured models are available.",
    });
    expect(harness.createRuntime).not.toHaveBeenCalled();
    expect(harness.execute).not.toHaveBeenCalled();
    expect(result.trace.map(({ type }) => type)).toEqual([
      "run.started",
      "run.failed",
    ]);
    expectValidOuterResult(result);
  });
});

describe("fallback policy and terminal results", () => {
  it("falls back from an agent execution failure and preserves only the successful output under the outer ID", async () => {
    const harness = makeHarness({
      candidates: [makeCandidate("openai"), makeCandidate("anthropic")],
      results: [
        failed("attempt-1", "AGENT_EXECUTION_FAILED", usage(1, 2, 3)),
        completed("attempt-2", usage(4, 5, 9)),
      ],
      times: [100, 142],
    });

    const result = await harness.runner(request);

    expect(result).toMatchObject({
      id: "outer-run",
      status: "completed",
      output,
      usage: {
        inputTokens: 5,
        outputTokens: 7,
        totalTokens: 12,
        durationMs: 42,
      },
    });
    expect(result).not.toHaveProperty("error");
    expect(result).not.toHaveProperty("proposedActions");
    expectValidOuterResult(result);
  });

  it("returns approval-required output and proposed actions under the outer ID", async () => {
    const harness = makeHarness({
      results: [approvalRequired("nested-approval")],
    });

    const result = await harness.runner(request);

    expect(result).toMatchObject({
      id: "outer-run",
      status: "approval_required",
      proposedActions: [proposedAction],
    });
    expect(result.status === "approval_required" && result.output).toEqual({
      ...output,
      humanApprovalPoints: [proposedAction.description],
    });
    expectValidOuterResult(result);
  });

  it("aggregates every failed attempt and returns the fixed all-models failure", async () => {
    const harness = makeHarness({
      candidates: [
        makeCandidate("openai"),
        makeCandidate("anthropic"),
        makeCandidate("google"),
      ],
      results: [
        failed("attempt-1", "AGENT_EXECUTION_FAILED", usage(1, 2, 3)),
        failed("attempt-2", "AGENT_EXECUTION_FAILED", usage(4, 5, 9)),
        failed("attempt-3", "AGENT_EXECUTION_FAILED", usage(6, 7, 13)),
      ],
      times: [1_000, 1_080],
    });

    const result = await harness.runner(request);
    const failure = requireFailure(result);

    expect(failure.error).toEqual({
      code: "ALL_MODELS_FAILED",
      message: "No configured model completed the solution architect run.",
    });
    expect(failure.usage).toEqual({
      inputTokens: 11,
      outputTokens: 14,
      totalTokens: 25,
      durationMs: 80,
    });
    expect(
      result.trace.filter(({ type }) => type === "model.error"),
    ).toHaveLength(3);
    expect(
      result.trace.filter(({ type }) => type === "model.fallback"),
    ).toHaveLength(2);
    expectValidOuterResult(result);
  });

  it.each([
    "INVALID_INPUT",
    "WORKFLOW_EXECUTION_FAILED",
    "UNEXPECTED_WORKFLOW_STATUS",
  ] as const)("does not retry terminal runtime failure %s", async (code) => {
    const harness = makeHarness({
      candidates: [makeCandidate("openai"), makeCandidate("anthropic")],
      results: [failed("attempt-1", code), completed("attempt-2")],
    });

    const result = await harness.runner(request);

    expect(requireFailure(result).error).toEqual({
      code,
      message: failureMessages[code],
    });
    expect(harness.execute).toHaveBeenCalledOnce();
    expect(result.trace.some(({ type }) => type === "model.error")).toBe(false);
    expect(result.trace.some(({ type }) => type === "model.fallback")).toBe(
      false,
    );
  });

  it("records invalid structured output as a model error but does not fall back", async () => {
    const harness = makeHarness({
      candidates: [makeCandidate("openai"), makeCandidate("anthropic")],
      results: [
        failed("attempt-1", "INVALID_AGENT_OUTPUT", usage(4, 6, 10, 500)),
        completed("attempt-2"),
      ],
      times: [1_000, 1_040],
    });

    const result = await harness.runner(request);

    expect(requireFailure(result).error).toEqual({
      code: "INVALID_AGENT_OUTPUT",
      message: failureMessages.INVALID_AGENT_OUTPUT,
    });
    expect(harness.execute).toHaveBeenCalledOnce();
    expect(
      result.trace.filter(({ type }) => type === "model.error"),
    ).toHaveLength(1);
    expect(result.trace.some(({ type }) => type === "model.fallback")).toBe(
      false,
    );
    expect(result.usage).toEqual({
      inputTokens: 4,
      outputTokens: 6,
      totalTokens: 10,
      durationMs: 40,
    });
  });
});

describe("trace aggregation and safe failures", () => {
  it("emits exact ordered model metadata and strips every nested terminal event", async () => {
    const first = makeCandidate("openai");
    const second = makeCandidate("anthropic");
    const harness = makeHarness({
      candidates: [first, second],
      results: [
        failed("attempt-1", "AGENT_EXECUTION_FAILED"),
        completed("attempt-2"),
      ],
    });

    const result = await harness.runner(request);

    expect(result.trace.map(({ type }) => type)).toEqual([
      "run.started",
      "model.request",
      "workflow.started",
      "agent.started",
      "model.error",
      "model.fallback",
      "model.request",
      "workflow.started",
      "agent.started",
      "model.response",
      "run.completed",
    ]);
    expect(
      result.trace
        .filter(({ type }) => type.startsWith("model."))
        .map(({ type, data }) => ({ type, data })),
    ).toEqual([
      {
        type: "model.request",
        data: {
          attempt: 1,
          providerId: "openai",
          modelId: modelIds.openai,
          selectionSource: "strategy",
        },
      },
      {
        type: "model.error",
        data: {
          attempt: 1,
          providerId: "openai",
          modelId: modelIds.openai,
          selectionSource: "strategy",
          errorCode: "AGENT_EXECUTION_FAILED",
        },
      },
      {
        type: "model.fallback",
        data: {
          attempt: 1,
          providerId: "openai",
          modelId: modelIds.openai,
          selectionSource: "strategy",
          errorCode: "AGENT_EXECUTION_FAILED",
          nextProviderId: "anthropic",
          nextModelId: modelIds.anthropic,
        },
      },
      {
        type: "model.request",
        data: {
          attempt: 2,
          providerId: "anthropic",
          modelId: modelIds.anthropic,
          selectionSource: "strategy",
        },
      },
      {
        type: "model.response",
        data: {
          attempt: 2,
          providerId: "anthropic",
          modelId: modelIds.anthropic,
          selectionSource: "strategy",
        },
      },
    ]);
    expect(result.trace.some(({ id }) => id.endsWith("run-started"))).toBe(
      false,
    );
    expect(result.trace.some(({ id }) => id.endsWith("run-failed"))).toBe(
      false,
    );
    expect(result.trace.some(({ id }) => id.endsWith("run-completed"))).toBe(
      false,
    );
    expect(new Set(result.trace.map(({ id }) => id)).size).toBe(
      result.trace.length,
    );
    expect(
      result.trace.find(({ node }) => node === "attempt-1-agent"),
    ).toMatchObject({
      timestamp: "2026-08-12T12:00:00.002Z",
      type: "agent.started",
      node: "attempt-1-agent",
      label: "Nested agent started.",
      durationMs: 7,
      data: { source: "attempt-1", evidenceCount: 2 },
    });
    expectValidOuterResult(result);
  });

  it.each(["resolve", "construct", "execute"] as const)(
    "turns unexpected %s exceptions into a safe workflow failure without logging",
    async (failurePoint) => {
      const secret = `secret-${failurePoint}-sentinel`;
      const consoleSpies = [
        vi.spyOn(console, "error").mockImplementation(() => undefined),
        vi.spyOn(console, "warn").mockImplementation(() => undefined),
        vi.spyOn(console, "log").mockImplementation(() => undefined),
        vi.spyOn(console, "info").mockImplementation(() => undefined),
        vi.spyOn(console, "debug").mockImplementation(() => undefined),
      ];
      const harness = makeHarness(
        failurePoint === "resolve"
          ? { resolveError: new Error(secret) }
          : failurePoint === "construct"
            ? { constructError: new Error(secret) }
            : { results: [new Error(secret)] },
      );

      const result = await harness.runner({
        ...request,
        credentials: { openai: `credential-${secret}` },
      });

      expect(requireFailure(result).error).toEqual({
        code: "WORKFLOW_EXECUTION_FAILED",
        message: "The solution architect workflow failed.",
      });
      expect(JSON.stringify(result)).not.toContain(secret);
      expect(JSON.stringify(result)).not.toContain("credential-");
      for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
      expect(harness.createRuntime).toHaveBeenCalledTimes(
        failurePoint === "resolve" ? 0 : 1,
      );
      expect(harness.execute).toHaveBeenCalledTimes(
        failurePoint === "execute" ? 1 : 0,
      );
      expectValidOuterResult(result);
    },
  );

  it("keeps overlapping runs isolated when they complete out of order", async () => {
    let resolveFirst!: (value: AgentRunResult) => void;
    let resolveSecond!: (value: AgentRunResult) => void;
    const firstResult = new Promise<AgentRunResult>((resolve) => {
      resolveFirst = resolve;
    });
    const secondResult = new Promise<AgentRunResult>((resolve) => {
      resolveSecond = resolve;
    });
    let execution = 0;
    const candidate = makeCandidate("openai");
    const dependencies: SolutionArchitectRunnerDependencies = {
      resolveModels: vi.fn(() => makeResolvedModels([candidate])),
      createRuntime: vi.fn(() => ({
        execute: vi.fn(() => (execution++ === 0 ? firstResult : secondResult)),
      })),
      createId: vi
        .fn<() => string>()
        .mockReturnValueOnce("outer-first")
        .mockReturnValueOnce("outer-second"),
      now: vi.fn(() => 1_000),
    };
    const runner = createSolutionArchitectRunner({ dependencies });

    const firstRun = runner({ ...request, brief: "First brief" });
    const secondRun = runner({ ...request, brief: "Second brief" });
    resolveSecond(
      completed("nested-second", usage(2, 2, 4), nestedTrace("second")),
    );
    const second = await secondRun;
    resolveFirst(
      completed("nested-first", usage(1, 1, 2), nestedTrace("first")),
    );
    const first = await firstRun;

    expect(first).toMatchObject({
      id: "outer-first",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    });
    expect(second).toMatchObject({
      id: "outer-second",
      usage: { inputTokens: 2, outputTokens: 2, totalTokens: 4 },
    });
    expect(first.trace.some(({ node }) => node?.includes("second"))).toBe(
      false,
    );
    expect(second.trace.some(({ node }) => node?.includes("first"))).toBe(
      false,
    );
    expectValidOuterResult(first, "outer-first");
    expectValidOuterResult(second, "outer-second");
  });
});
