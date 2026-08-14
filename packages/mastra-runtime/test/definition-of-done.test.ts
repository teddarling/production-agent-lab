import type { LanguageModelV3CallOptions } from "@ai-sdk/provider";
import { MockLanguageModelV3 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AgentRunResultSchema, type AgentRunRequest } from "@repo/contracts";
import type {
  ResolvedModelCandidate,
  ResolvedModels,
} from "@repo/model-registry";
import {
  createSolutionArchitectRunner,
  createSolutionArchitectRuntime,
  type SolutionArchitectRunnerDependencies,
} from "@repo/mastra-runtime";

const intake = {
  businessSummary: "A roofing company needs consistent estimate follow-up.",
  goals: ["Improve estimate follow-up"],
  painPoints: ["Follow-up is inconsistent"],
  currentSystems: ["GoHighLevel"],
  leadSources: ["Website"],
  stakeholders: ["Sales team"],
  constraints: [],
  humanControlRequirements: ["Approve customer communication"],
  assumptions: [],
  openQuestions: ["Available CRM API capabilities"],
};

const aiReport = {
  opportunities: [
    {
      name: "Follow-up drafting",
      purpose: "Draft contextual follow-up",
      inputs: ["Estimate context"],
      outputs: ["Draft message"],
      humanOversight: ["Salesperson reviews the draft"],
    },
  ],
  recommendedAgents: [
    { name: "Drafting Agent", responsibility: "Draft follow-up messages" },
  ],
  guardrails: ["Never send messages directly"],
  risks: ["Unsupported assumptions"],
  assumptions: [],
};

const automationReport = {
  automations: [
    {
      name: "Estimate reminder",
      trigger: "An estimate remains open",
      actions: ["Create a draft task"],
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
      system: "GoHighLevel",
      purpose: "Read opportunity state",
      reads: ["Opportunity status"],
      writes: [],
      requirements: ["Verify supported read access"],
      unknowns: ["Webhook availability"],
    },
  ],
  dataFlows: ["Opportunity state to the drafting workflow"],
  risks: ["Stale opportunity state"],
  assumptions: [],
};

const architectureDecision = {
  output: {
    executiveSummary: "A controlled estimate follow-up workflow.",
    businessRequirements: ["Improve estimate follow-up"],
    architecture: {
      frontend: ["Approval workbench"],
      backend: ["Solution architect runtime"],
    },
    agents: [
      { name: "Drafting Agent", responsibility: "Draft follow-up messages" },
    ],
    automations: ["Create follow-up draft tasks"],
    integrations: ["GoHighLevel capability pending verification"],
    humanApprovalPoints: [],
    risks: ["Stale opportunity state"],
    implementationPlan: [
      { phase: "Pilot", deliverables: ["Controlled drafting workflow"] },
    ],
  },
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

const responseForPrompt = (options: LanguageModelV3CallOptions) => {
  const prompt = JSON.stringify(options.prompt);
  if (prompt.includes("Extract only business requirements")) return intake;
  if (prompt.includes("Identify tasks where model reasoning adds value"))
    return aiReport;
  if (prompt.includes("Design deterministic trigger/action workflows"))
    return automationReport;
  if (prompt.includes("Map named system boundaries")) return integrationReport;
  if (prompt.includes("Synthesize the validated intake"))
    return architectureDecision;
  throw new Error("The test model received an unrecognized agent prompt.");
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Section 5 runtime definition of done", () => {
  it("runs the public request-to-result facade through real Mastra without network access", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network access is forbidden in this test"));
    const model = new MockLanguageModelV3({
      provider: "definition-of-done",
      modelId: "injected-model",
      doGenerate: async (options) => modelResult(responseForPrompt(options)),
    });
    const candidate: ResolvedModelCandidate = {
      providerId: "openai",
      modelId: "injected-model",
      model,
      providerMetadata: {
        id: "openai",
        displayName: "OpenAI",
        environmentVariable: "OPENAI_API_KEY",
      },
      modelMetadata: {
        providerId: "openai",
        modelId: "injected-model",
        displayName: "Injected model",
        recommendedStrategies: [],
        source: "override",
      },
      selectionSource: "model_override",
      credentialSource: "request",
    };
    const resolved: ResolvedModels = {
      strategy: "balanced",
      candidates: [candidate],
    };
    let nowCalls = 0;
    const dependencies: SolutionArchitectRunnerDependencies = {
      resolveModels: vi.fn(() => resolved),
      createRuntime: createSolutionArchitectRuntime,
      createId: () => "definition-of-done-run",
      now: vi.fn(() => (nowCalls++ === 0 ? 1_000 : 1_125)),
    };
    const runner = createSolutionArchitectRunner({
      environment: {},
      dependencies,
    });
    const request = {
      brief:
        "A roofing company uses GoHighLevel and requires approval before customer communication.",
      strategy: "balanced",
      providerOverride: "openai",
      modelOverride: "injected-model",
      credentials: { openai: "test-only-credential" },
    } as const satisfies AgentRunRequest;

    const result = await runner(request);

    expect(AgentRunResultSchema.safeParse(result).success).toBe(true);
    expect(result).toMatchObject({
      id: "definition-of-done-run",
      status: "completed",
      output: architectureDecision.output,
      usage: {
        inputTokens: 5,
        outputTokens: 5,
        totalTokens: 10,
        durationMs: 125,
      },
    });
    expect(result.trace.map(({ type }) => type)).toEqual([
      "run.started",
      "model.request",
      "workflow.started",
      "agent.started",
      "agent.completed",
      "agent.started",
      "agent.started",
      "agent.started",
      "agent.completed",
      "agent.completed",
      "agent.completed",
      "agent.started",
      "agent.completed",
      "model.response",
      "run.completed",
    ]);
    expect(result.trace[1]?.data).toEqual({
      attempt: 1,
      providerId: "openai",
      modelId: "injected-model",
      selectionSource: "model_override",
    });
    expect(result.trace.at(-2)?.data).toEqual(result.trace[1]?.data);
    expect(JSON.stringify(result)).not.toContain("test-only-credential");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
