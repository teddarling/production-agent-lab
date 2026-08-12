import type {
  LanguageModelV2,
  LanguageModelV2CallOptions,
  LanguageModelV3CallOptions,
} from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SOLUTION_ARCHITECT_AGENT_IDS,
  SOLUTION_ARCHITECT_TOOL_IDS,
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  createSolutionArchitectRuntime,
  isMastraRuntimeError,
  type MastraRuntimeError,
  type MastraRuntimeErrorCode,
  type SolutionArchitectAgentId,
} from "@repo/mastra-runtime";

const instructions: Record<SolutionArchitectAgentId, string> = {
  "intake-agent":
    "You are the Intake Analyzer for an agency solution-architecture workflow. Extract only business requirements from the client brief. Separate explicit facts from assumptions and open questions. Capture goals, pain points, current systems, lead sources, stakeholders, constraints, and requirements to preserve human control. Do not propose architecture, automations, integrations, or vendor capabilities. Do not invent facts. Return only the requested structured output.",
  "ai-architect":
    "You are the AI Architect for an agency solution-architecture workflow. Use only the client brief and validated intake analysis. Identify tasks where model reasoning adds value, the narrowly scoped agent roles needed, their inputs and outputs, human oversight, guardrails, and risks. Do not assign deterministic trigger/action work to AI. Do not invent business facts or vendor capabilities. Use `lookup_platform_capability` when a recommendation depends on a named platform capability. Do not call it for general reasoning or repeat the same lookup. Treat unknown or unavailable results as open questions. The tool is read-only; never propose that its execution changed an external system. Return only the requested structured output.",
  "automation-architect":
    "You are the Automation Architect for an agency solution-architecture workflow. Use only the client brief and validated intake analysis. Design deterministic trigger/action workflows, identify their external side effects and descriptive human-control points, and assess implementation complexity and risks. Keep analysis, research, and drafting distinct from actions affecting people or external systems. Use `estimate_automation_complexity` once after identifying the candidate automation steps, and reflect its complexity and action classification in your report. Research, analysis, and drafting are autonomous. Approval candidates are descriptive only and must never be executed. Return only the requested structured output.",
  "integration-architect":
    "You are the Integration Architect for an agency solution-architecture workflow. Use only the client brief and validated intake analysis. Map named system boundaries, required reads and writes, data flows, integration requirements, risks, and capabilities that still need verification. Do not assert that an API, webhook, field, or permission exists unless the input establishes it; record uncertainty instead. For a named CRM, use `search_crm_capabilities` once. Use `lookup_platform_capability` only for a specific capability not answered by that search. Use `inspect_integration_requirements` once after defining the proposed data flow. Treat demo, unknown, partial, or unavailable findings as requiring verification. These tools do not authorize or execute external actions. Return only the requested structured output.",
  "solution-architect":
    "You are the Solution Architect for an agency solution-architecture workflow. Synthesize the validated intake, AI, automation, and integration reports into the exact requested solution-architecture schema. Resolve conflicts conservatively, preserve explicit human-control requirements, and distinguish facts from assumptions. Include only justified architecture layers, agents, automations, integrations, risks, human approval points, and implementation phases. Do not invent vendor capabilities or execute actions. Return only the requested structured output.",
};

const names: Record<SolutionArchitectAgentId, string> = {
  "intake-agent": "Intake Analyzer",
  "ai-architect": "AI Architect",
  "automation-architect": "Automation Architect",
  "integration-architect": "Integration Architect",
  "solution-architect": "Solution Architect",
};

const toolAllowlists: Record<SolutionArchitectAgentId, readonly string[]> = {
  "intake-agent": [],
  "ai-architect": ["lookup_platform_capability"],
  "automation-architect": ["estimate_automation_complexity"],
  "integration-architect": [
    "search_crm_capabilities",
    "lookup_platform_capability",
    "inspect_integration_requirements",
  ],
  "solution-architect": [],
};

const brief =
  "A roofing company uses GoHighLevel and requires approval before customer communication.";

const intake = {
  businessSummary: "INTAKE_REPORT roofing sales workflow",
  goals: ["Improve follow-up consistency"],
  painPoints: ["Estimate follow-up is inconsistent"],
  currentSystems: ["GoHighLevel"],
  leadSources: ["Facebook", "Google"],
  stakeholders: ["Five salespeople"],
  constraints: [],
  humanControlRequirements: ["Approve customer communication"],
  assumptions: [],
  openQuestions: ["Available integration capabilities"],
};

const aiReport = {
  opportunities: [
    {
      name: "AI_REPORT drafting",
      purpose: "Draft contextual follow-up",
      inputs: ["Lead and estimate context"],
      outputs: ["Draft message"],
      humanOversight: ["Salesperson approves the draft"],
    },
  ],
  recommendedAgents: [
    { name: "Drafting Agent", responsibility: "Draft follow-up messages" },
  ],
  guardrails: ["Never send directly"],
  risks: ["Unsupported assumptions"],
  assumptions: [],
};

const automationReport = {
  automations: [
    {
      name: "AUTOMATION_REPORT estimate reminder",
      trigger: "An estimate remains open",
      actions: ["Create a draft follow-up task"],
      externalSideEffects: [],
      humanControlPoints: ["Approve the draft before sending"],
    },
  ],
  complexity: "medium" as const,
  risks: ["Duplicate reminders"],
  assumptions: [],
};

const integrationReport = {
  integrations: [
    {
      system: "INTEGRATION_REPORT GoHighLevel",
      purpose: "Read opportunity state",
      reads: ["Opportunity status"],
      writes: [],
      requirements: ["Verify supported API access"],
      unknowns: ["Webhook availability"],
    },
  ],
  dataFlows: ["Opportunity state into the drafting workflow"],
  risks: ["Stale lead state"],
  assumptions: [],
};

const solutionArchitecture = {
  executiveSummary: "SOLUTION_REPORT controlled lead follow-up.",
  businessRequirements: ["Improve estimate follow-up consistency"],
  architecture: {
    frontend: ["Approval workbench"],
    backend: ["Deterministic workflow"],
    data: ["CRM opportunity state"],
    infrastructure: ["Hosted TypeScript runtime"],
  },
  agents: [
    { name: "Drafting Agent", responsibility: "Prepare message drafts" },
  ],
  automations: ["Create a follow-up draft task"],
  integrations: ["GoHighLevel, pending capability verification"],
  humanApprovalPoints: ["Approve customer communication"],
  risks: ["Stale opportunity data"],
  implementationPlan: [{ phase: "Pilot", deliverables: ["Approval workflow"] }],
};

const modelResult = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
  finishReason: { unified: "stop" as const, raw: undefined },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 1, reasoning: 0 },
  },
  warnings: [],
});

const toolCallResult = (
  toolCallId: string,
  toolName: string,
  input: unknown,
) => ({
  content: [
    {
      type: "tool-call" as const,
      toolCallId,
      toolName,
      input: JSON.stringify(input),
    },
  ],
  finishReason: { unified: "tool-calls" as const, raw: undefined },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 0, reasoning: 0 },
  },
  warnings: [],
});

const modelV2Result = (
  value: unknown,
): Awaited<ReturnType<LanguageModelV2["doGenerate"]>> => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
  finishReason: "stop",
  usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
  warnings: [],
});

class MockLanguageModelV2 implements LanguageModelV2 {
  readonly specificationVersion = "v2";
  readonly provider = "test-v2-provider";
  readonly modelId = "test-v2-model";
  readonly supportedUrls = {};
  readonly doGenerateCalls: LanguageModelV2CallOptions[] = [];

  constructor(
    private readonly generate: (
      options: LanguageModelV2CallOptions,
    ) => Awaited<ReturnType<LanguageModelV2["doGenerate"]>>,
  ) {}

  async doGenerate(options: LanguageModelV2CallOptions) {
    this.doGenerateCalls.push(options);
    return this.generate(options);
  }

  doStream(): ReturnType<LanguageModelV2["doStream"]> {
    throw new Error("Streaming is not used by this test");
  }
}

const successResults = [
  modelResult(intake),
  modelResult(aiReport),
  modelResult(automationReport),
  modelResult(integrationReport),
  modelResult(solutionArchitecture),
];

const outputByAgentId = {
  "intake-agent": intake,
  "ai-architect": aiReport,
  "automation-architect": automationReport,
  "integration-architect": integrationReport,
  "solution-architect": solutionArchitecture,
} as const;

const makeModel = (results: readonly ReturnType<typeof modelResult>[]) => {
  let index = 0;

  return new MockLanguageModelV3({
    doGenerate: async () => {
      const result = results[index++];

      if (result === undefined) {
        throw new Error("Mock model result fixture exhausted");
      }

      return result;
    },
  });
};

const agentIdForPrompt = (prompt: string): SolutionArchitectAgentId => {
  const entry = Object.entries(instructions).find(([, value]) =>
    prompt.includes(value),
  );

  if (entry === undefined) {
    throw new Error("Mock model received an unrecognized agent prompt");
  }

  return entry[0] as SolutionArchitectAgentId;
};

const makePromptRoutingModel = () =>
  new MockLanguageModelV3({
    doGenerate: async (options) =>
      modelResult(outputByAgentId[agentIdForPrompt(serializedCall(options))]),
  });

const deferred = <T = void>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
};

const serializedCall = (call: LanguageModelV3CallOptions) =>
  JSON.stringify(call.prompt);

const captureFetch = () =>
  vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Network access is forbidden in this test"));

const expectRuntimeError = async (
  operation: () => unknown,
  code: MastraRuntimeErrorCode,
  agentId?: SolutionArchitectAgentId,
): Promise<MastraRuntimeError> => {
  const error = await Promise.resolve()
    .then(operation)
    .catch((caught: unknown) => caught);

  expect(isMastraRuntimeError(error)).toBe(true);
  if (!isMastraRuntimeError(error)) {
    throw new Error("Expected a MastraRuntimeError");
  }
  expect(error).toMatchObject({ code, ...(agentId ? { agentId } : {}) });

  return error;
};

const requireNativeSpecialistParallel = (
  runtime: ReturnType<typeof createSolutionArchitectRuntime>,
) => {
  const graph = runtime.mastra.getWorkflow(
    SOLUTION_ARCHITECT_WORKFLOW_ID,
  ).serializedStepGraph;

  expect(graph[1]).toMatchObject({ type: "parallel" });
  if (graph[1]?.type !== "parallel") {
    throw new Error("Expected native parallel specialist graph entry");
  }

  return graph[1];
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Mastra registration", () => {
  it("registers exactly the five named agents and the committed workflow", () => {
    const model = makeModel(successResults);
    const runtime = createSolutionArchitectRuntime({ model });

    for (const id of SOLUTION_ARCHITECT_AGENT_IDS) {
      const agent = runtime.mastra.getAgent(id);
      expect(agent).toBeDefined();
      expect(agent.name).toBe(names[id]);
    }
    expect(() => runtime.mastra.getAgent("unknown-agent")).toThrow();

    const workflow = runtime.mastra.getWorkflow(SOLUTION_ARCHITECT_WORKFLOW_ID);
    expect(workflow).toBeDefined();
    expect(workflow.id).toBe(SOLUTION_ARCHITECT_WORKFLOW_ID);
    expect(() => runtime.mastra.getWorkflow("unknown-workflow")).toThrow();
    const tools = runtime.mastra.listTools();
    expect(Object.keys(tools ?? {})).toEqual(SOLUTION_ARCHITECT_TOOL_IDS);
    expect(
      Object.fromEntries(
        Object.entries(tools ?? {}).map(([key, tool]) => [key, tool.id]),
      ),
    ).toEqual(
      Object.fromEntries(
        SOLUTION_ARCHITECT_TOOL_IDS.map(
          (id: (typeof SOLUTION_ARCHITECT_TOOL_IDS)[number]) => [id, id],
        ),
      ),
    );
  });

  it("uses the native intake, parallel specialists, synthesis graph and joins all branches", async () => {
    const callEvents: SolutionArchitectAgentId[] = [];
    const intakeStarted = deferred();
    const releaseIntake = deferred();
    const intakeModel = new MockLanguageModelV3({
      doGenerate: async () => {
        callEvents.push("intake-agent");
        intakeStarted.resolve();
        await releaseIntake.promise;
        return modelResult(intake);
      },
    });
    const synthesisModel = new MockLanguageModelV3({
      doGenerate: async () => {
        callEvents.push("solution-architect");
        return modelResult(solutionArchitecture);
      },
    });
    const allSpecialistsStarted = deferred();
    const started = new Set<SolutionArchitectAgentId>();
    const releases = {
      "ai-architect": deferred(),
      "automation-architect": deferred(),
      "integration-architect": deferred(),
    };
    const completions = {
      "ai-architect": deferred(),
      "automation-architect": deferred(),
      "integration-architect": deferred(),
    };
    const specialistIds = [
      "ai-architect",
      "automation-architect",
      "integration-architect",
    ] as const;
    const specialistModels = Object.fromEntries(
      specialistIds.map((agentId) => [
        agentId,
        new MockLanguageModelV3({
          doGenerate: async () => {
            callEvents.push(agentId);
            started.add(agentId);
            if (started.size === specialistIds.length) {
              allSpecialistsStarted.resolve();
            }
            await releases[agentId].promise;
            completions[agentId].resolve();
            return modelResult(outputByAgentId[agentId]);
          },
        }),
      ]),
    ) as Record<(typeof specialistIds)[number], MockLanguageModelV3>;
    const runtime = createSolutionArchitectRuntime({
      model: intakeModel,
      modelOverrides: {
        ...specialistModels,
        "solution-architect": synthesisModel,
      },
    });
    const workflow = runtime.mastra.getWorkflow(SOLUTION_ARCHITECT_WORKFLOW_ID);
    const graph = workflow.serializedStepGraph;

    expect(graph).toHaveLength(3);
    expect(graph[0]).toMatchObject({
      type: "step",
      step: { id: "analyze-intake" },
    });
    const parallelEntry = requireNativeSpecialistParallel(runtime);
    expect(
      parallelEntry.steps.map((entry) =>
        entry.type === "step" ? entry.step.id : entry.id,
      ),
    ).toEqual([
      "design-ai-architecture",
      "design-automation-architecture",
      "design-integration-architecture",
    ]);
    expect(graph[2]).toMatchObject({
      type: "step",
      step: { id: "synthesize-solution-architecture" },
    });

    const fetchSpy = captureFetch();
    const execution = runtime.execute({ brief });
    await intakeStarted.promise;
    for (const model of Object.values(specialistModels)) {
      expect(model.doGenerateCalls).toHaveLength(0);
    }
    releaseIntake.resolve();
    await allSpecialistsStarted.promise;
    expect(started).toEqual(new Set(specialistIds));
    expect(intakeModel.doGenerateCalls).toHaveLength(1);
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);

    releases["automation-architect"].resolve();
    await completions["automation-architect"].promise;
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
    releases["integration-architect"].resolve();
    await completions["integration-architect"].promise;
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
    releases["ai-architect"].resolve();
    await completions["ai-architect"].promise;

    const result = await execution;
    expect(synthesisModel.doGenerateCalls).toHaveLength(1);
    expect(result).toEqual({
      runId: result.runId,
      status: "success",
      output: solutionArchitecture,
    });
    expect(callEvents[0]).toBe("intake-agent");
    expect(callEvents.at(-1)).toBe("solution-architect");
    expect(new Set(callEvents.slice(1, -1))).toEqual(new Set(specialistIds));

    const synthesisPrompt = serializedCall(synthesisModel.doGenerateCalls[0]!);
    expect(synthesisPrompt).toContain(brief);
    expect(synthesisPrompt).toContain("INTAKE_REPORT");
    expect(synthesisPrompt).toContain("AI_REPORT");
    expect(synthesisPrompt).toContain("AUTOMATION_REPORT");
    expect(synthesisPrompt).toContain("INTEGRATION_REPORT");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("configures zero retries on every registered agent", async () => {
    const failingModels = Object.fromEntries(
      SOLUTION_ARCHITECT_AGENT_IDS.map((id) => [
        id,
        new MockLanguageModelV3({
          doGenerate: async () => {
            throw new Error(`Fake ${id} provider failure`);
          },
        }),
      ]),
    ) as Record<SolutionArchitectAgentId, MockLanguageModelV3>;
    const runtime = createSolutionArchitectRuntime({
      model: failingModels["intake-agent"],
      modelOverrides: failingModels,
    });

    for (const id of SOLUTION_ARCHITECT_AGENT_IDS) {
      await expect(
        runtime.mastra.getAgent(id).generate("Fail once"),
      ).rejects.toThrow();
      expect(failingModels[id].doGenerateCalls).toHaveLength(1);
    }
  });
});

describe("deterministic workflow execution", () => {
  it("runs native bounded tool loops across exactly the allowed specialist tools", async () => {
    const fetchSpy = captureFetch();
    const searchCapabilities = vi.fn(async () => [
      {
        capability: "Webhooks",
        support: "partial" as const,
        summary: "Demo evidence is incomplete.",
        evidence: ["Demo catalog"],
        limitations: ["Verify availability"],
      },
    ]);
    const lookupCapability = vi.fn(async () => ({
      capability: "Custom fields",
      support: "unknown" as const,
      summary: "No verified evidence.",
      evidence: [],
      limitations: ["Verify availability"],
    }));
    const intakeModel = makeModel([modelResult(intake)]);
    const synthesisModel = makeModel([modelResult(solutionArchitecture)]);
    let aiCall = 0;
    const aiModel = new MockLanguageModelV3({
      doGenerate: async (options) => {
        if (aiCall++ === 0) {
          return toolCallResult("ai-lookup-1", "lookup_platform_capability", {
            platform: "GoHighLevel",
            capability: "AI lead scoring",
          });
        }
        const prompt = serializedCall(options);
        expect(prompt).toContain("ai-lookup-1");
        expect(prompt).toContain("lookup_platform_capability");
        expect(prompt).toContain("unknown");
        return modelResult(aiReport);
      },
    });
    let automationCall = 0;
    const automationModel = new MockLanguageModelV3({
      doGenerate: async (options) => {
        if (automationCall++ === 0) {
          return toolCallResult(
            "automation-estimate-1",
            "estimate_automation_complexity",
            {
              trigger: "Estimate remains open",
              integrationCount: 1,
              steps: [
                {
                  class: "autonomous",
                  type: "draft",
                  description: "Draft a reminder",
                },
                {
                  class: "consequential",
                  type: "send_sms",
                  description: "Send an approved reminder",
                },
              ],
            },
          );
        }
        const prompt = serializedCall(options);
        expect(prompt).toContain("automation-estimate-1");
        expect(prompt).toContain("estimate_automation_complexity");
        expect(prompt).toContain("approvalCandidates");
        return modelResult(automationReport);
      },
    });
    let integrationCall = 0;
    const integrationModel = new MockLanguageModelV3({
      doGenerate: async (options) => {
        const call = integrationCall++;
        if (call === 0) {
          return toolCallResult(
            "integration-search-1",
            "search_crm_capabilities",
            { crm: "GoHighLevel", query: "webhooks" },
          );
        }
        if (call === 1) {
          expect(serializedCall(options)).toContain("integration-search-1");
          return toolCallResult(
            "integration-lookup-1",
            "lookup_platform_capability",
            { platform: "GoHighLevel", capability: "Custom fields" },
          );
        }
        if (call === 2) {
          expect(serializedCall(options)).toContain("integration-lookup-1");
          return toolCallResult(
            "integration-inspect-1",
            "inspect_integration_requirements",
            {
              sourceSystem: "GoHighLevel",
              targetSystem: "Follow-up workflow",
              dataObjects: ["Lead", "Opportunity"],
              interaction: "bidirectional",
              candidateActions: [
                {
                  class: "autonomous",
                  type: "analyze",
                  description: "Map fields",
                },
                {
                  class: "consequential",
                  type: "modify_customer_record",
                  description: "Update the approved lead record",
                },
              ],
            },
          );
        }
        const prompt = serializedCall(options);
        expect(prompt).toContain("integration-inspect-1");
        expect(prompt).toContain("approvalCandidates");
        return modelResult(integrationReport);
      },
    });
    const runtime = createSolutionArchitectRuntime({
      model: intakeModel,
      modelOverrides: {
        "ai-architect": aiModel,
        "automation-architect": automationModel,
        "integration-architect": integrationModel,
        "solution-architect": synthesisModel,
      },
      toolDependencies: {
        capabilityResearch: { searchCapabilities, lookupCapability },
      },
    });

    const result = await runtime.execute({ brief });

    expect(result).toEqual({
      runId: result.runId,
      status: "success",
      output: solutionArchitecture,
    });
    expect(aiModel.doGenerateCalls).toHaveLength(2);
    expect(automationModel.doGenerateCalls).toHaveLength(2);
    expect(integrationModel.doGenerateCalls).toHaveLength(4);
    expect(searchCapabilities).toHaveBeenCalledTimes(1);
    expect(lookupCapability).toHaveBeenCalledTimes(2);
    for (const call of aiModel.doGenerateCalls) {
      expect(call.toolChoice).toEqual({ type: "auto" });
      expect(call.tools?.map(({ name }) => name)).toEqual(
        toolAllowlists["ai-architect"],
      );
    }
    for (const call of automationModel.doGenerateCalls) {
      expect(call.toolChoice).toEqual({ type: "auto" });
      expect(call.tools?.map(({ name }) => name)).toEqual(
        toolAllowlists["automation-architect"],
      );
    }
    for (const call of integrationModel.doGenerateCalls) {
      expect(call.toolChoice).toEqual({ type: "auto" });
      expect(call.tools?.map(({ name }) => name)).toEqual(
        toolAllowlists["integration-architect"],
      );
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("continues conservatively after a capability source is unavailable", async () => {
    const sentinel = "fake-unavailable-secret-never-expose";
    const intakeModel = makeModel([modelResult(intake)]);
    const synthesisModel = makeModel([modelResult(solutionArchitecture)]);
    const aiModel = makeModel([modelResult(aiReport)]);
    const automationModel = makeModel([modelResult(automationReport)]);
    let integrationCall = 0;
    const integrationModel = new MockLanguageModelV3({
      doGenerate: async (options) => {
        if (integrationCall++ === 0) {
          return toolCallResult(
            "unavailable-search-1",
            "search_crm_capabilities",
            { crm: "GoHighLevel", query: "webhooks" },
          );
        }
        const prompt = serializedCall(options);
        expect(prompt).toContain("CAPABILITY_SOURCE_UNAVAILABLE");
        expect(prompt).toContain("Capability research is unavailable.");
        expect(prompt).not.toContain(sentinel);
        return modelResult(integrationReport);
      },
    });
    const runtime = createSolutionArchitectRuntime({
      model: intakeModel,
      modelOverrides: {
        "ai-architect": aiModel,
        "automation-architect": automationModel,
        "integration-architect": integrationModel,
        "solution-architect": synthesisModel,
      },
      toolDependencies: {
        capabilityResearch: {
          searchCapabilities: vi.fn(async () => {
            throw new Error(`Provider failed with ${sentinel}`);
          }),
          lookupCapability: vi.fn(),
        },
      },
    });
    const fetchSpy = captureFetch();
    const consoleSpies = [
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
    ];

    const result = await runtime.execute({ brief });

    expect(result.status).toBe("success");
    expect(integrationModel.doGenerateCalls).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain(sentinel);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("accepts an AI SDK v2 language model and executes the workflow", async () => {
    const fetchSpy = captureFetch();
    const model = new MockLanguageModelV2((options) =>
      modelV2Result(
        outputByAgentId[agentIdForPrompt(JSON.stringify(options.prompt))],
      ),
    );

    const runtime = createSolutionArchitectRuntime({ model });
    expect(runtime.mastra.getAgent("intake-agent")).toBeDefined();

    const result = await runtime.execute({ brief });

    expect(result).toMatchObject({
      status: "success",
      output: solutionArchitecture,
    });
    expect(model.doGenerateCalls).toHaveLength(5);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("executes five structured agent calls and returns only the public result", async () => {
    const fetchSpy = captureFetch();
    const model = makePromptRoutingModel();
    const runtime = createSolutionArchitectRuntime({ model });

    const result = await runtime.execute({ brief });

    expect(model.doGenerateCalls).toHaveLength(5);
    expect(result.status).toBe("success");
    expect(result.runId.trim().length).toBeGreaterThan(0);
    expect(result.output).toEqual(solutionArchitecture);
    expect(Object.keys(result).sort()).toEqual(["output", "runId", "status"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("applies each agent's exact instructions to its model call", async () => {
    const model = makePromptRoutingModel();
    const runtime = createSolutionArchitectRuntime({ model });

    await runtime.execute({ brief });

    SOLUTION_ARCHITECT_AGENT_IDS.forEach((agentId) => {
      const call = model.doGenerateCalls.find((candidate) =>
        serializedCall(candidate).includes(instructions[agentId]),
      );
      expect(call).toBeDefined();
      if (toolAllowlists[agentId].length === 0) {
        expect(call?.toolChoice).toBeUndefined();
        expect(call?.tools).toBeUndefined();
      } else {
        expect(call?.toolChoice).toEqual({ type: "auto" });
        expect(call?.tools?.map(({ name }) => name)).toEqual(
          toolAllowlists[agentId],
        );
      }
    });
  });

  it("keeps specialist prompts independent and gives synthesis every report", async () => {
    const model = makePromptRoutingModel();
    const runtime = createSolutionArchitectRuntime({ model });

    await runtime.execute({ brief });

    const promptFor = (agentId: SolutionArchitectAgentId) => {
      const call = model.doGenerateCalls.find((candidate) =>
        serializedCall(candidate).includes(instructions[agentId]),
      );
      if (call === undefined) throw new Error(`Missing ${agentId} model call`);
      return serializedCall(call);
    };
    const aiPrompt = promptFor("ai-architect");
    const automationPrompt = promptFor("automation-architect");
    const integrationPrompt = promptFor("integration-architect");
    const synthesisPrompt = promptFor("solution-architect");

    for (const specialistPrompt of [
      aiPrompt,
      automationPrompt,
      integrationPrompt,
    ]) {
      expect(specialistPrompt).toContain(brief);
      expect(specialistPrompt).toContain("INTAKE_REPORT");
    }
    expect(aiPrompt).not.toContain("AUTOMATION_REPORT");
    expect(aiPrompt).not.toContain("INTEGRATION_REPORT");
    expect(automationPrompt).not.toContain("AI_REPORT");
    expect(automationPrompt).not.toContain("INTEGRATION_REPORT");
    expect(integrationPrompt).not.toContain("AI_REPORT");
    expect(integrationPrompt).not.toContain("AUTOMATION_REPORT");

    expect(synthesisPrompt).toContain(brief);
    expect(synthesisPrompt).toContain("INTAKE_REPORT");
    expect(synthesisPrompt).toContain("AI_REPORT");
    expect(synthesisPrompt).toContain("AUTOMATION_REPORT");
    expect(synthesisPrompt).toContain("INTEGRATION_REPORT");
  });

  it("uses role model overrides while retaining the default for other roles", async () => {
    const defaultModel = makePromptRoutingModel();
    const aiModel = makeModel([modelResult(aiReport)]);
    const synthesisModel = makeModel([modelResult(solutionArchitecture)]);
    const runtime = createSolutionArchitectRuntime({
      model: defaultModel,
      modelOverrides: {
        "ai-architect": aiModel,
        "solution-architect": synthesisModel,
      },
    });

    const result = await runtime.execute({ brief });

    expect(result.status).toBe("success");
    expect(defaultModel.doGenerateCalls).toHaveLength(3);
    expect(aiModel.doGenerateCalls).toHaveLength(1);
    expect(synthesisModel.doGenerateCalls).toHaveLength(1);
    expect(serializedCall(aiModel.doGenerateCalls[0]!)).toContain(
      instructions["ai-architect"],
    );
    expect(serializedCall(synthesisModel.doGenerateCalls[0]!)).toContain(
      instructions["solution-architect"],
    );
  });
});

describe("safe failure behavior", () => {
  it("bounds a repeated tool loop at four model calls without provider retries", async () => {
    const intakeModel = makeModel([modelResult(intake)]);
    const aiModel = makeModel([modelResult(aiReport)]);
    const automationModel = makeModel([modelResult(automationReport)]);
    const synthesisModel = makeModel([modelResult(solutionArchitecture)]);
    let callId = 0;
    const integrationModel = new MockLanguageModelV3({
      doGenerate: async () =>
        toolCallResult(
          `bounded-lookup-${++callId}`,
          "lookup_platform_capability",
          { platform: "GoHighLevel", capability: "Custom fields" },
        ),
    });
    const lookupCapability = vi.fn(async () => ({
      capability: "Custom fields",
      support: "unknown" as const,
      summary: "No verified evidence.",
      evidence: [],
      limitations: ["Verify availability"],
    }));
    const runtime = createSolutionArchitectRuntime({
      model: intakeModel,
      modelOverrides: {
        "ai-architect": aiModel,
        "automation-architect": automationModel,
        "integration-architect": integrationModel,
        "solution-architect": synthesisModel,
      },
      toolDependencies: {
        capabilityResearch: {
          searchCapabilities: vi.fn(),
          lookupCapability,
        },
      },
    });

    await expectRuntimeError(
      () => runtime.execute({ brief }),
      "INVALID_AGENT_OUTPUT",
      "integration-architect",
    );

    expect(integrationModel.doGenerateCalls).toHaveLength(4);
    expect(lookupCapability).toHaveBeenCalledTimes(4);
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
  });

  it("rejects invalid input before any model call", async () => {
    const model = makeModel(successResults);
    const runtime = createSolutionArchitectRuntime({ model });

    await expectRuntimeError(
      () => runtime.execute({ brief: "   " }),
      "INVALID_INPUT",
    );
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("stops after invalid structured output without calling downstream agents", async () => {
    const model = makeModel([modelResult({ businessSummary: "incomplete" })]);
    const runtime = createSolutionArchitectRuntime({ model });

    await expectRuntimeError(
      () => runtime.execute({ brief }),
      "INVALID_AGENT_OUTPUT",
      "intake-agent",
    );
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it("lets all specialists start but never synthesizes when one provider fails", async () => {
    const sentinel = "fake-specialist-provider-secret-never-expose";
    const intakeModel = makeModel([modelResult(intake)]);
    const synthesisModel = makeModel([modelResult(solutionArchitecture)]);
    const allSpecialistsStarted = deferred();
    const releaseSpecialists = deferred();
    const started = new Set<SolutionArchitectAgentId>();
    const specialistIds = [
      "ai-architect",
      "automation-architect",
      "integration-architect",
    ] as const;
    const specialistModels = Object.fromEntries(
      specialistIds.map((agentId) => [
        agentId,
        new MockLanguageModelV3({
          doGenerate: async () => {
            started.add(agentId);
            if (started.size === specialistIds.length) {
              allSpecialistsStarted.resolve();
            }
            await releaseSpecialists.promise;
            if (agentId === "ai-architect") {
              throw new Error(`Provider rejected ${sentinel}`);
            }
            return modelResult(outputByAgentId[agentId]);
          },
        }),
      ]),
    ) as Record<(typeof specialistIds)[number], MockLanguageModelV3>;
    const runtime = createSolutionArchitectRuntime({
      model: intakeModel,
      modelOverrides: {
        ...specialistModels,
        "solution-architect": synthesisModel,
      },
    });
    requireNativeSpecialistParallel(runtime);
    const fetchSpy = captureFetch();
    const consoleSpies = [
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
    ];

    const execution = runtime.execute({ brief });
    await allSpecialistsStarted.promise;
    releaseSpecialists.resolve();
    const error = await expectRuntimeError(
      () => execution,
      "AGENT_EXECUTION_FAILED",
      "ai-architect",
    );

    expect(started).toEqual(new Set(specialistIds));
    for (const model of Object.values(specialistModels)) {
      expect(model.doGenerateCalls).toHaveLength(1);
    }
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
    expect(JSON.stringify(error)).not.toContain(sentinel);
    expect(JSON.stringify(error.toJSON())).not.toContain(sentinel);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("lets all specialists start but never synthesizes after invalid specialist output", async () => {
    const intakeModel = makeModel([modelResult(intake)]);
    const synthesisModel = makeModel([modelResult(solutionArchitecture)]);
    const allSpecialistsStarted = deferred();
    const releaseSpecialists = deferred();
    const started = new Set<SolutionArchitectAgentId>();
    const specialistIds = [
      "ai-architect",
      "automation-architect",
      "integration-architect",
    ] as const;
    const specialistModels = Object.fromEntries(
      specialistIds.map((agentId) => [
        agentId,
        new MockLanguageModelV3({
          doGenerate: async () => {
            started.add(agentId);
            if (started.size === specialistIds.length) {
              allSpecialistsStarted.resolve();
            }
            await releaseSpecialists.promise;
            return modelResult(
              agentId === "ai-architect"
                ? { opportunities: [] }
                : outputByAgentId[agentId],
            );
          },
        }),
      ]),
    ) as Record<(typeof specialistIds)[number], MockLanguageModelV3>;
    const runtime = createSolutionArchitectRuntime({
      model: intakeModel,
      modelOverrides: {
        ...specialistModels,
        "solution-architect": synthesisModel,
      },
    });
    requireNativeSpecialistParallel(runtime);
    const fetchSpy = captureFetch();

    const execution = runtime.execute({ brief });
    await allSpecialistsStarted.promise;
    releaseSpecialists.resolve();
    await expectRuntimeError(
      () => execution,
      "INVALID_AGENT_OUTPUT",
      "ai-architect",
    );

    expect(started).toEqual(new Set(specialistIds));
    for (const model of Object.values(specialistModels)) {
      expect(model.doGenerateCalls).toHaveLength(1);
    }
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not retry and redacts a provider sentinel from the public error", async () => {
    const sentinel = "fake-provider-secret-never-expose";
    const model = new MockLanguageModelV3({
      doGenerate: async () => {
        throw new Error(`Provider rejected ${sentinel}`);
      },
    });
    const runtime = createSolutionArchitectRuntime({ model });
    const fetchSpy = captureFetch();
    const consoleSpies = [
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
    ];

    const error = await expectRuntimeError(
      () => runtime.execute({ brief }),
      "AGENT_EXECUTION_FAILED",
      "intake-agent",
    );

    expect(model.doGenerateCalls).toHaveLength(1);
    expect(error).not.toHaveProperty("cause");
    expect(error.message).not.toContain(sentinel);
    expect(String(error)).not.toContain(sentinel);
    expect(JSON.stringify(error)).not.toContain(sentinel);
    expect(JSON.stringify(error.toJSON())).not.toContain(sentinel);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
