import { createHash } from "node:crypto";

import type {
  LanguageModelV2,
  LanguageModelV2CallOptions,
  LanguageModelV3CallOptions,
} from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AgentRunResultSchema,
  type AgentRunResult,
  type FailedAgentRunResult,
} from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_AGENT_IDS,
  SOLUTION_ARCHITECT_TOOL_IDS,
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  createSolutionArchitectRuntime,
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
    "You are the Solution Architect for an agency solution-architecture workflow. Synthesize the validated intake, AI, automation, and integration reports into the exact requested architecture-decision schema. Resolve conflicts conservatively, preserve explicit human-control requirements, and distinguish facts from assumptions. Include only justified architecture layers, agents, automations, integrations, risks, human approval points, and implementation phases. Return one proposed action draft for every customer communication, external write, paid trigger, or other consequential effect. Use only these action types: `send_sms`, `send_email`, `change_crm_opportunity`, `modify_customer_record`, `trigger_paid_workflow`, and `other_external_side_effect`. Do not create action IDs. Research, analysis, capability lookup, and drafting are autonomous and must not be proposed actions. Put only consequential actions in `humanApprovalPoints`, keep every proposed action reflected there, and never claim that an action was authorized or executed. Do not invent vendor capabilities. Return only the requested structured output.",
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
  humanApprovalPoints: [],
  risks: ["Stale opportunity data"],
  implementationPlan: [{ phase: "Pilot", deliverables: ["Approval workflow"] }],
};

const architectureDecision = {
  output: solutionArchitecture,
  proposedActions: [],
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
  modelResult(architectureDecision),
];

const outputByAgentId = {
  "intake-agent": intake,
  "ai-architect": aiReport,
  "automation-architect": automationReport,
  "integration-architect": integrationReport,
  "solution-architect": architectureDecision,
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

type DeferredSignal = ReturnType<typeof deferred<void>>;

const serializedCall = (call: LanguageModelV3CallOptions) =>
  JSON.stringify(call.prompt);

const captureFetch = () =>
  vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Network access is forbidden in this test"));

const expectedTraceId = (
  runId: string,
  type: string,
  node: string | undefined,
  occurrence: number,
) =>
  `trace_${createHash("sha256")
    .update(JSON.stringify([runId, type, node ?? "", occurrence]), "utf8")
    .digest("hex")}`;

const failureMessages: Record<MastraRuntimeErrorCode, string> = {
  INVALID_INPUT: "Solution architect input is invalid.",
  AGENT_EXECUTION_FAILED: "An agent could not complete its step.",
  INVALID_AGENT_OUTPUT: "An agent returned invalid structured output.",
  WORKFLOW_EXECUTION_FAILED: "The solution architect workflow failed.",
  UNEXPECTED_WORKFLOW_STATUS:
    "The solution architect workflow did not complete.",
};

const expectFailedResult = async (
  operation: () => Promise<AgentRunResult>,
  code: MastraRuntimeErrorCode,
): Promise<FailedAgentRunResult> => {
  const result = await operation();

  expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
  expect(result.status).toBe("failed");
  if (result.status !== "failed") {
    throw new Error("Expected a failed agent run result");
  }
  expect(result.error).toEqual({ code, message: failureMessages[code] });

  return result;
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
        return modelResult(architectureDecision);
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
    expect(result.status).toBe("completed");
    if (result.status !== "completed") {
      throw new Error("Expected a completed result");
    }
    expect(result.output).toEqual(solutionArchitecture);
    expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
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
    const credentialSentinel = "fake-tool-trace-credential-never-expose";
    vi.stubEnv("OPENAI_API_KEY", credentialSentinel);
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
    const synthesisModel = makeModel([modelResult(architectureDecision)]);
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

    expect(result.status).toBe("completed");
    if (result.status !== "completed") {
      throw new Error("Expected a completed result");
    }
    expect(result.output).toEqual(solutionArchitecture);
    expect(result.usage).toMatchObject({
      inputTokens: 10,
      outputTokens: 10,
      totalTokens: 20,
    });
    expect(aiModel.doGenerateCalls).toHaveLength(2);
    expect(automationModel.doGenerateCalls).toHaveLength(2);
    expect(integrationModel.doGenerateCalls).toHaveLength(4);
    expect(searchCapabilities).toHaveBeenCalledTimes(1);
    expect(lookupCapability).toHaveBeenCalledTimes(2);
    const toolEvents = result.trace.filter(({ type }) =>
      type.startsWith("tool."),
    );
    const expectedToolCalls = {
      search_crm_capabilities: 1,
      lookup_platform_capability: 2,
      inspect_integration_requirements: 1,
      estimate_automation_complexity: 1,
    } as const;
    expect(toolEvents).toHaveLength(10);
    for (const [toolId, count] of Object.entries(expectedToolCalls)) {
      const events = toolEvents.filter(({ node }) => node === toolId);
      expect(events.filter(({ type }) => type === "tool.started")).toHaveLength(
        count,
      );
      expect(
        events.filter(({ type }) => type === "tool.completed"),
      ).toHaveLength(count);
      for (const event of events) {
        expect(event.label).toBe(
          `Tool ${toolId} ${event.type === "tool.started" ? "started" : "completed"}.`,
        );
        expect(event).not.toHaveProperty("data");
        if (event.type === "tool.started") {
          expect(event).not.toHaveProperty("durationMs");
        } else {
          expect(event.durationMs).toEqual(expect.any(Number));
          expect(event.durationMs).toBeGreaterThanOrEqual(0);
        }
      }
    }
    for (let index = 1; index < result.trace.length; index += 1) {
      expect(Date.parse(result.trace[index]!.timestamp)).toBeGreaterThanOrEqual(
        Date.parse(result.trace[index - 1]!.timestamp),
      );
    }
    const serializedTrace = JSON.stringify(result.trace);
    for (const sentinel of [
      credentialSentinel,
      "ai-lookup-1",
      "automation-estimate-1",
      "integration-search-1",
      "integration-lookup-1",
      "integration-inspect-1",
      "AI lead scoring",
      "Estimate remains open",
      "Lead",
      "Opportunity",
      "Custom fields",
    ]) {
      expect(serializedTrace).not.toContain(sentinel);
    }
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
    const synthesisModel = makeModel([modelResult(architectureDecision)]);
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

    expect(result.status).toBe("completed");
    expect(integrationModel.doGenerateCalls).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain(sentinel);
    expect(result.trace.filter(({ type }) => type === "tool.started")).toEqual([
      expect.objectContaining({
        node: "search_crm_capabilities",
        label: "Tool search_crm_capabilities started.",
      }),
    ]);
    expect(
      result.trace.filter(({ type }) => type === "tool.completed"),
    ).toEqual([
      expect.objectContaining({
        node: "search_crm_capabilities",
        label: "Tool search_crm_capabilities completed.",
        durationMs: expect.any(Number),
      }),
    ]);
    for (const event of result.trace.filter(({ type }) =>
      type.startsWith("tool."),
    )) {
      expect(event).not.toHaveProperty("data");
    }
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
      status: "completed",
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
    expect(result.status).toBe("completed");
    if (result.status !== "completed") {
      throw new Error("Expected a completed result");
    }
    expect(result.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu,
    );
    expect(result.output).toEqual(solutionArchitecture);
    expect(result.usage).toEqual({
      inputTokens: 5,
      outputTokens: 5,
      totalTokens: 10,
      durationMs: expect.any(Number),
    });
    expect(result.usage.durationMs).toBeGreaterThanOrEqual(0);
    expect(Object.keys(result).sort()).toEqual([
      "id",
      "output",
      "status",
      "trace",
      "usage",
    ]);
    expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
    expect(result.trace).toHaveLength(13);
    expect(result.trace[0]).toEqual({
      id: result.trace[0]?.id,
      timestamp: result.trace[0]?.timestamp,
      type: "run.started",
      label: "Run started.",
    });
    expect(result.trace[1]).toEqual({
      id: result.trace[1]?.id,
      timestamp: result.trace[1]?.timestamp,
      type: "workflow.started",
      node: SOLUTION_ARCHITECT_WORKFLOW_ID,
      label: "Solution architect workflow started.",
    });

    const expectedAgentLabels: Record<SolutionArchitectAgentId, string> = {
      "intake-agent": "Intake Analyzer",
      "ai-architect": "AI Architect",
      "automation-architect": "Automation Architect",
      "integration-architect": "Integration Architect",
      "solution-architect": "Solution Architect",
    };
    for (const agentId of SOLUTION_ARCHITECT_AGENT_IDS) {
      const started = result.trace.find(
        (event) => event.type === "agent.started" && event.node === agentId,
      );
      const completed = result.trace.find(
        (event) => event.type === "agent.completed" && event.node === agentId,
      );
      expect(started).toMatchObject({
        label: `${expectedAgentLabels[agentId]} started.`,
      });
      expect(started).not.toHaveProperty("data");
      expect(started).not.toHaveProperty("durationMs");
      expect(completed).toMatchObject({
        label: `${expectedAgentLabels[agentId]} completed.`,
        durationMs: expect.any(Number),
      });
      expect(completed?.durationMs).toBeGreaterThanOrEqual(0);
      expect(completed).not.toHaveProperty("data");
      if (started !== undefined && completed !== undefined) {
        const elapsedFromTimestamps = Math.max(
          0,
          Date.parse(completed.timestamp) - Date.parse(started.timestamp),
        );
        expect(
          Math.abs((completed.durationMs ?? 0) - elapsedFromTimestamps),
        ).toBeLessThanOrEqual(1);
      }
    }
    expect(result.trace.at(-1)).toEqual({
      id: result.trace.at(-1)?.id,
      timestamp: result.trace.at(-1)?.timestamp,
      type: "run.completed",
      label: "Run completed.",
      data: { status: "completed", usageComplete: true },
    });

    const occurrences = new Map<string, number>();
    for (const event of result.trace) {
      expect(Number.isNaN(Date.parse(event.timestamp))).toBe(false);
      const key = `${event.type}\u0000${event.node ?? ""}`;
      const occurrence = occurrences.get(key) ?? 0;
      expect(event.id).toBe(
        expectedTraceId(result.id, event.type, event.node, occurrence),
      );
      occurrences.set(key, occurrence + 1);
    }
    expect(new Set(result.trace.map(({ id }) => id)).size).toBe(
      result.trace.length,
    );
    const topologyRank = new Map(
      SOLUTION_ARCHITECT_AGENT_IDS.map((agentId, rank) => [agentId, rank]),
    );
    const agentEvents = result.trace.slice(2, -1);
    for (let index = 1; index < agentEvents.length; index += 1) {
      const previous = agentEvents[index - 1]!;
      const current = agentEvents[index]!;
      const previousTime = Date.parse(previous.timestamp);
      const currentTime = Date.parse(current.timestamp);
      expect(currentTime).toBeGreaterThanOrEqual(previousTime);
      if (currentTime === previousTime) {
        const previousRank = topologyRank.get(
          previous.node as SolutionArchitectAgentId,
        )!;
        const currentRank = topologyRank.get(
          current.node as SolutionArchitectAgentId,
        )!;
        expect(currentRank).toBeGreaterThanOrEqual(previousRank);
        if (currentRank === previousRank) {
          expect(previous.type).toBe("agent.started");
          expect(current.type).toBe("agent.completed");
        }
      }
    }
    expect(JSON.stringify(result.trace)).not.toContain(brief);
    expect(JSON.stringify(result.trace)).not.toContain("INTAKE_REPORT");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns approval_required with normalized actions and an approval trace", async () => {
    const approvalDecision = {
      output: {
        ...solutionArchitecture,
        humanApprovalPoints: ["  Approve\u00a0customer   SMS  "],
      },
      proposedActions: [
        {
          type: "send_sms" as const,
          description: "Approve customer SMS",
          integration: "GoHighLevel",
        },
      ],
    };
    const defaultModel = makePromptRoutingModel();
    const synthesisModel = makeModel([modelResult(approvalDecision)]);
    const runtime = createSolutionArchitectRuntime({
      model: defaultModel,
      modelOverrides: { "solution-architect": synthesisModel },
    });

    const result = await runtime.execute({ brief });

    expect(result.status).toBe("approval_required");
    if (result.status !== "approval_required") {
      throw new Error("Expected an approval-required result");
    }
    expect(Object.keys(result).sort()).toEqual([
      "id",
      "output",
      "proposedActions",
      "status",
      "trace",
      "usage",
    ]);
    expect(result.proposedActions).toEqual([
      {
        id: `action_${createHash("sha256")
          .update(
            JSON.stringify({
              type: "send_sms",
              description: "approve customer sms",
              integration: "gohighlevel",
            }),
            "utf8",
          )
          .digest("hex")}`,
        type: "send_sms",
        description: "Approve customer SMS",
        integration: "GoHighLevel",
      },
    ]);
    expect(result.proposedActions[0]?.id).toMatch(/^action_[0-9a-f]{64}$/u);
    expect(result.output.humanApprovalPoints).toEqual(["Approve customer SMS"]);
    expect(result.usage).toMatchObject({
      inputTokens: 5,
      outputTokens: 5,
      totalTokens: 10,
    });
    expect(result.trace.at(-2)).toMatchObject({
      type: "approval.required",
      node: SOLUTION_ARCHITECT_WORKFLOW_ID,
      label: "Approval required.",
      data: { proposedActionCount: 1 },
    });
    expect(result.trace.at(-1)).toMatchObject({
      type: "run.completed",
      label: "Run completed.",
      data: { status: "approval_required", usageComplete: true },
    });
    expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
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
    const synthesisModel = makeModel([modelResult(architectureDecision)]);
    const runtime = createSolutionArchitectRuntime({
      model: defaultModel,
      modelOverrides: {
        "ai-architect": aiModel,
        "solution-architect": synthesisModel,
      },
    });

    const result = await runtime.execute({ brief });

    expect(result.status).toBe("completed");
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

  it("isolates usage and trace collection across concurrent runs", async () => {
    const model = makePromptRoutingModel();
    const runtime = createSolutionArchitectRuntime({ model });

    const [first, second] = await Promise.all([
      runtime.execute({ brief: `${brief} First run.` }),
      runtime.execute({ brief: `${brief} Second run.` }),
    ]);

    for (const result of [first, second]) {
      expect(result.status).toBe("completed");
      expect(result.usage).toMatchObject({
        inputTokens: 5,
        outputTokens: 5,
        totalTokens: 10,
      });
      expect(result.trace).toHaveLength(13);
      expect(result.trace.at(-1)?.data).toEqual({
        status: "completed",
        usageComplete: true,
      });
    }
    expect(first.id).not.toBe(second.id);
    const secondTraceIds = new Set(second.trace.map(({ id }) => id));
    expect(first.trace.filter(({ id }) => secondTraceIds.has(id))).toHaveLength(
      0,
    );
    expect(model.doGenerateCalls).toHaveLength(10);
  });

  it("isolates tool traces when concurrent runs complete out of order", async () => {
    const makeToolRuntime = (
      canary: string,
      toolCallId: string,
      started: DeferredSignal,
      release: DeferredSignal,
    ) => {
      let aiCall = 0;
      const aiModel = new MockLanguageModelV3({
        doGenerate: async (options) => {
          if (aiCall++ === 0) {
            return toolCallResult(toolCallId, "lookup_platform_capability", {
              platform: canary,
              capability: "Custom fields",
            });
          }
          expect(serializedCall(options)).toContain(`evidence-${canary}`);
          return modelResult(aiReport);
        },
      });
      const lookupCapability = vi.fn(async () => {
        started.resolve();
        await release.promise;
        return {
          capability: "Custom fields",
          support: "supported" as const,
          summary: `evidence-${canary}`,
          evidence: [`catalog-${canary}`],
          limitations: [],
        };
      });
      const runtime = createSolutionArchitectRuntime({
        model: makeModel([modelResult(intake)]),
        modelOverrides: {
          "ai-architect": aiModel,
          "automation-architect": makeModel([modelResult(automationReport)]),
          "integration-architect": makeModel([modelResult(integrationReport)]),
          "solution-architect": makeModel([modelResult(architectureDecision)]),
        },
        toolDependencies: {
          capabilityResearch: {
            searchCapabilities: vi.fn(),
            lookupCapability,
          },
        },
      });
      return { runtime, lookupCapability };
    };
    const firstStarted = deferred<void>();
    const firstRelease = deferred<void>();
    const secondStarted = deferred<void>();
    const secondRelease = deferred<void>();
    const first = makeToolRuntime(
      "first-run-canary",
      "first-run-tool-call-id",
      firstStarted,
      firstRelease,
    );
    const second = makeToolRuntime(
      "second-run-canary",
      "second-run-tool-call-id",
      secondStarted,
      secondRelease,
    );

    let firstSettled = false;
    const firstExecution = first.runtime.execute({ brief }).then((result) => {
      firstSettled = true;
      return result;
    });
    const secondExecution = second.runtime.execute({ brief });
    await Promise.all([firstStarted.promise, secondStarted.promise]);
    secondRelease.resolve();
    const secondResult = await secondExecution;
    expect(firstSettled).toBe(false);
    firstRelease.resolve();
    const firstResult = await firstExecution;

    for (const [result, ownCanary, ownCallId, otherCanary, otherCallId] of [
      [
        firstResult,
        "first-run-canary",
        "first-run-tool-call-id",
        "second-run-canary",
        "second-run-tool-call-id",
      ],
      [
        secondResult,
        "second-run-canary",
        "second-run-tool-call-id",
        "first-run-canary",
        "first-run-tool-call-id",
      ],
    ] as const) {
      expect(result.status).toBe("completed");
      expect(
        result.trace
          .filter(({ type }) => type.startsWith("tool."))
          .map(({ type, node }) => ({ type, node })),
      ).toEqual([
        { type: "tool.started", node: "lookup_platform_capability" },
        { type: "tool.completed", node: "lookup_platform_capability" },
      ]);
      const serializedTrace = JSON.stringify(result.trace);
      for (const sentinel of [ownCanary, ownCallId, otherCanary, otherCallId]) {
        expect(serializedTrace).not.toContain(sentinel);
      }
    }
    expect(first.lookupCapability).toHaveBeenCalledTimes(1);
    expect(second.lookupCapability).toHaveBeenCalledTimes(1);
    expect(first.lookupCapability).toHaveBeenCalledWith({
      platform: "first-run-canary",
      capability: "Custom fields",
    });
    expect(second.lookupCapability).toHaveBeenCalledWith({
      platform: "second-run-canary",
      capability: "Custom fields",
    });
    const secondTraceIds = new Set(secondResult.trace.map(({ id }) => id));
    expect(
      firstResult.trace.filter(({ id }) => secondTraceIds.has(id)),
    ).toHaveLength(0);
  });

  it("uses safe lower bounds, preserves present provider totals, and marks incomplete usage", async () => {
    const usageByAgentId = {
      "intake-agent": {
        inputTokens: 1,
        outputTokens: undefined,
        totalTokens: undefined,
      },
      "ai-architect": {
        inputTokens: undefined,
        outputTokens: 1,
        totalTokens: undefined,
      },
      "automation-architect": {
        inputTokens: 1,
        outputTokens: 1,
        totalTokens: undefined,
      },
      "integration-architect": {
        inputTokens: -1,
        outputTokens: 0.5,
        totalTokens: Number.NaN,
      },
      "solution-architect": {
        inputTokens: 1,
        outputTokens: 1,
        totalTokens: 1,
      },
    } as const;
    const model = new MockLanguageModelV2((options) => {
      const agentId = agentIdForPrompt(JSON.stringify(options.prompt));

      return {
        ...modelV2Result(outputByAgentId[agentId]),
        usage: usageByAgentId[agentId],
      } as Awaited<ReturnType<LanguageModelV2["doGenerate"]>>;
    });
    const runtime = createSolutionArchitectRuntime({ model });

    const result = await runtime.execute({ brief });

    expect(result.status).toBe("completed");
    expect(result.usage).toEqual({
      inputTokens: 3,
      outputTokens: 3,
      totalTokens: 5,
      durationMs: expect.any(Number),
    });
    expect(result.trace.at(-1)?.data).toEqual({
      status: "completed",
      usageComplete: false,
    });
  });
});

describe("safe failure behavior", () => {
  it("bounds a repeated tool loop at four model calls without provider retries", async () => {
    const intakeModel = makeModel([modelResult(intake)]);
    const aiModel = makeModel([modelResult(aiReport)]);
    const automationModel = makeModel([modelResult(automationReport)]);
    const synthesisModel = makeModel([modelResult(architectureDecision)]);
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

    const result = await expectFailedResult(
      () => runtime.execute({ brief }),
      "INVALID_AGENT_OUTPUT",
    );

    expect(integrationModel.doGenerateCalls).toHaveLength(4);
    expect(lookupCapability).toHaveBeenCalledTimes(4);
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
    const repeatedToolEvents = result.trace.filter(({ type }) =>
      type.startsWith("tool."),
    );
    expect(repeatedToolEvents).toHaveLength(8);
    expect(
      repeatedToolEvents.filter(({ type }) => type === "tool.started"),
    ).toHaveLength(4);
    expect(
      repeatedToolEvents.filter(({ type }) => type === "tool.completed"),
    ).toHaveLength(4);
    for (const event of repeatedToolEvents) {
      expect(event.node).toBe("lookup_platform_capability");
      expect(event.label).toBe(
        `Tool lookup_platform_capability ${event.type === "tool.started" ? "started" : "completed"}.`,
      );
      expect(event).not.toHaveProperty("data");
      if (event.type === "tool.started") {
        expect(event).not.toHaveProperty("durationMs");
      } else {
        expect(event.durationMs).toEqual(expect.any(Number));
        expect(event.durationMs).toBeGreaterThanOrEqual(0);
      }
    }
    for (let index = 1; index < repeatedToolEvents.length; index += 1) {
      expect(
        Date.parse(repeatedToolEvents[index]!.timestamp),
      ).toBeGreaterThanOrEqual(
        Date.parse(repeatedToolEvents[index - 1]!.timestamp),
      );
    }
    expect(JSON.stringify(result.trace)).not.toContain("bounded-lookup-");
  });

  it("resolves invalid input as a failed result before any model call", async () => {
    const model = makeModel(successResults);
    const runtime = createSolutionArchitectRuntime({ model });

    const result = await expectFailedResult(
      () => runtime.execute({ brief: "   " }),
      "INVALID_INPUT",
    );
    expect(result.usage).toMatchObject({
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    });
    expect(result.trace.map(({ type }) => type)).toEqual([
      "run.started",
      "run.failed",
    ]);
    expect(result.trace[1]?.data).toEqual({
      status: "failed",
      errorCode: "INVALID_INPUT",
      usageComplete: true,
    });
    expect(result.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu,
    );
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it("stops after invalid structured output without calling downstream agents", async () => {
    const model = makeModel([modelResult({ businessSummary: "incomplete" })]);
    const runtime = createSolutionArchitectRuntime({ model });

    await expectFailedResult(
      () => runtime.execute({ brief }),
      "INVALID_AGENT_OUTPUT",
    );
    expect(model.doGenerateCalls).toHaveLength(1);
  });

  it("lets all specialists start but never synthesizes when one provider fails", async () => {
    const sentinel = "fake-specialist-provider-secret-never-expose";
    const intakeModel = makeModel([modelResult(intake)]);
    const synthesisModel = makeModel([modelResult(architectureDecision)]);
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
    const result = await expectFailedResult(
      () => execution,
      "AGENT_EXECUTION_FAILED",
    );

    expect(started).toEqual(new Set(specialistIds));
    for (const model of Object.values(specialistModels)) {
      expect(model.doGenerateCalls).toHaveLength(1);
    }
    expect(synthesisModel.doGenerateCalls).toHaveLength(0);
    expect(JSON.stringify(result)).not.toContain(sentinel);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("lets all specialists start but never synthesizes after invalid specialist output", async () => {
    const intakeModel = makeModel([modelResult(intake)]);
    const synthesisModel = makeModel([modelResult(architectureDecision)]);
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
    await expectFailedResult(() => execution, "INVALID_AGENT_OUTPUT");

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

    const result = await expectFailedResult(
      () => runtime.execute({ brief }),
      "AGENT_EXECUTION_FAILED",
    );

    expect(model.doGenerateCalls).toHaveLength(1);
    expect(result.error).not.toHaveProperty("cause");
    expect(result.error.message).not.toContain(sentinel);
    expect(JSON.stringify(result)).not.toContain(sentinel);
    expect(Object.keys(result).sort()).toEqual([
      "error",
      "id",
      "status",
      "trace",
      "usage",
    ]);
    expect(result.usage).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: expect.any(Number),
    });
    expect(result.trace.map(({ type }) => type)).toEqual([
      "run.started",
      "workflow.started",
      "agent.started",
      "run.failed",
    ]);
    expect(result.trace[2]).toMatchObject({
      node: "intake-agent",
      label: "Intake Analyzer started.",
    });
    expect(result.trace.at(-1)?.data).toEqual({
      status: "failed",
      errorCode: "AGENT_EXECUTION_FAILED",
      usageComplete: false,
    });
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
