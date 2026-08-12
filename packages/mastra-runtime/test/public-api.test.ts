import { describe, expect, expectTypeOf, it } from "vitest";
import type { Mastra } from "@mastra/core/mastra";
import type { LanguageModel } from "ai";
import {
  AgentRoleSchema,
  AgentRunRequestSchema,
  AgentRunResultSchema,
  type AgentRunResult,
} from "@repo/contracts";
import * as runtimeApi from "@repo/mastra-runtime";

import {
  AiArchitectureReportSchema,
  AutomationArchitectureReportSchema,
  IntakeAnalysisSchema,
  IntegrationArchitectureReportSchema,
  MastraRuntimeError,
  SOLUTION_ARCHITECT_AGENT_IDS,
  SOLUTION_ARCHITECT_TOOL_IDS,
  SOLUTION_ARCHITECT_WORKFLOW_ID,
  SolutionArchitectWorkflowInputSchema,
  createSolutionArchitectRuntime,
  isMastraRuntimeError,
  type AiArchitectureReport,
  type AutomationArchitectureReport,
  type CapabilityRecord,
  type CapabilityResearchService,
  type CapabilitySupport,
  type CreateSolutionArchitectRuntimeOptions,
  type IntakeAnalysis,
  type IntegrationArchitectureReport,
  type MastraRuntimeErrorCode,
  type SerializedMastraRuntimeError,
  type SolutionArchitectAgentId,
  type SolutionArchitectRuntime,
  type SolutionArchitectToolDependencies,
  type SolutionArchitectToolId,
  type SolutionArchitectWorkflowInput,
} from "@repo/mastra-runtime";

type RemovedWorkflowExecution =
  // @ts-expect-error Removed internal workflow envelope is not a root export.
  import("@repo/mastra-runtime").SolutionArchitectWorkflowExecution;

type ContractResultIsNotReexported =
  // @ts-expect-error Frozen contract result type is imported from @repo/contracts.
  import("@repo/mastra-runtime").AgentRunResult;

type ExpectedRuntimeOptions = {
  readonly model: LanguageModel;
  readonly modelOverrides?: Readonly<
    Partial<Record<SolutionArchitectAgentId, LanguageModel>>
  >;
  readonly toolDependencies?: SolutionArchitectToolDependencies;
};

type ExpectedCapabilityRecord = {
  readonly capability: string;
  readonly support: CapabilitySupport;
  readonly summary: string;
  readonly evidence: readonly string[];
  readonly limitations: readonly string[];
};

type ExpectedCapabilityResearchService = {
  readonly searchCapabilities: (input: {
    readonly platform: string;
    readonly query: string;
  }) => Promise<readonly CapabilityRecord[]>;
  readonly lookupCapability: (input: {
    readonly platform: string;
    readonly capability: string;
  }) => Promise<CapabilityRecord | undefined>;
};

type ExpectedRuntime = {
  readonly mastra: Mastra;
  readonly execute: (
    input: SolutionArchitectWorkflowInput,
  ) => Promise<AgentRunResult>;
};

describe("public runtime contract", () => {
  it("exports the exact agent and workflow IDs", () => {
    expect(SOLUTION_ARCHITECT_AGENT_IDS).toEqual([
      "intake-agent",
      "ai-architect",
      "automation-architect",
      "integration-architect",
      "solution-architect",
    ]);
    expect(SOLUTION_ARCHITECT_WORKFLOW_ID).toBe("solution-architect-workflow");
    expectTypeOf<SolutionArchitectAgentId>().toEqualTypeOf<
      (typeof SOLUTION_ARCHITECT_AGENT_IDS)[number]
    >();
  });

  it("exports the exact safe tool vocabulary and dependency types", () => {
    expect(SOLUTION_ARCHITECT_TOOL_IDS).toEqual([
      "search_crm_capabilities",
      "lookup_platform_capability",
      "inspect_integration_requirements",
      "estimate_automation_complexity",
    ]);
    expectTypeOf<SolutionArchitectToolId>().toEqualTypeOf<
      (typeof SOLUTION_ARCHITECT_TOOL_IDS)[number]
    >();
    expectTypeOf<CapabilitySupport>().toEqualTypeOf<
      "supported" | "partial" | "unsupported" | "unknown"
    >();
    expectTypeOf<CapabilityRecord>().toEqualTypeOf<ExpectedCapabilityRecord>();
    expectTypeOf<CapabilityResearchService>().toEqualTypeOf<ExpectedCapabilityResearchService>();
    expectTypeOf<SolutionArchitectToolDependencies>().toEqualTypeOf<{
      readonly capabilityResearch: CapabilityResearchService;
    }>();
  });

  it("exports representative schemas, types, and the runtime factory", () => {
    expectTypeOf<RemovedWorkflowExecution>().toBeAny();
    expectTypeOf<ContractResultIsNotReexported>().toBeAny();
    expect(SolutionArchitectWorkflowInputSchema).toBeDefined();
    expect(IntakeAnalysisSchema).toBeDefined();
    expect(AiArchitectureReportSchema).toBeDefined();
    expect(AutomationArchitectureReportSchema).toBeDefined();
    expect(IntegrationArchitectureReportSchema).toBeDefined();
    expect(createSolutionArchitectRuntime).toBeTypeOf("function");
    expect(runtimeApi).not.toHaveProperty(
      "SolutionArchitectWorkflowExecutionSchema",
    );
    expect(runtimeApi).not.toHaveProperty("AgentRunResultSchema");
    expect(runtimeApi).not.toHaveProperty("ArchitectureDecisionSchema");
    expect(runtimeApi).not.toHaveProperty("ProposedActionDraftSchema");
    expect(runtimeApi).not.toHaveProperty("normalizeArchitectureDecision");
    expectTypeOf<
      Extract<
        keyof typeof runtimeApi,
        "SolutionArchitectWorkflowExecutionSchema" | "AgentRunResultSchema"
      >
    >().toEqualTypeOf<never>();

    expectTypeOf(
      SolutionArchitectWorkflowInputSchema.parse,
    ).returns.toEqualTypeOf<SolutionArchitectWorkflowInput>();
    expectTypeOf(
      IntakeAnalysisSchema.parse,
    ).returns.toEqualTypeOf<IntakeAnalysis>();
    expectTypeOf(
      AiArchitectureReportSchema.parse,
    ).returns.toEqualTypeOf<AiArchitectureReport>();
    expectTypeOf(
      AutomationArchitectureReportSchema.parse,
    ).returns.toEqualTypeOf<AutomationArchitectureReport>();
    expectTypeOf(
      IntegrationArchitectureReportSchema.parse,
    ).returns.toEqualTypeOf<IntegrationArchitectureReport>();
    expectTypeOf(createSolutionArchitectRuntime)
      .parameter(0)
      .toEqualTypeOf<CreateSolutionArchitectRuntimeOptions>();
    expectTypeOf(
      createSolutionArchitectRuntime,
    ).returns.toEqualTypeOf<SolutionArchitectRuntime>();
    expectTypeOf<CreateSolutionArchitectRuntimeOptions>().toEqualTypeOf<ExpectedRuntimeOptions>();
    expectTypeOf<SolutionArchitectRuntime>().toEqualTypeOf<ExpectedRuntime>();
  });
});

describe("public schemas", () => {
  it("composes workflow input from the frozen request brief schema", () => {
    expect(SolutionArchitectWorkflowInputSchema.shape.brief).toBe(
      AgentRunRequestSchema.shape.brief,
    );
    expect(
      SolutionArchitectWorkflowInputSchema.parse({ brief: "  Valid brief  " }),
    ).toEqual({ brief: "Valid brief" });
    expect(
      SolutionArchitectWorkflowInputSchema.safeParse({ brief: "   " }).success,
    ).toBe(false);
  });

  it("composes recommended agent roles from the frozen agent role schema", () => {
    expect(AiArchitectureReportSchema.shape.recommendedAgents.element).toBe(
      AgentRoleSchema,
    );
    expect(
      AiArchitectureReportSchema.safeParse({
        opportunities: [
          {
            name: "Drafting",
            purpose: "Draft a message",
            inputs: [],
            outputs: [],
            humanOversight: [],
          },
        ],
        recommendedAgents: [
          { name: "  Drafting Agent  ", responsibility: "  Draft messages  " },
        ],
        guardrails: [],
        risks: [],
        assumptions: [],
      }).success,
    ).toBe(true);
  });

  it("validates and trims the workflow input inherited from the frozen request brief", () => {
    expect(
      SolutionArchitectWorkflowInputSchema.parse({
        brief: "  Design a controlled lead follow-up system.  ",
      }),
    ).toEqual({ brief: "Design a controlled lead follow-up system." });

    expect(
      SolutionArchitectWorkflowInputSchema.safeParse({ brief: "   " }).success,
    ).toBe(false);
    expect(
      SolutionArchitectWorkflowInputSchema.safeParse({
        brief: "x".repeat(20_001),
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectWorkflowInputSchema.safeParse({
        brief: "Valid brief",
        strategy: "balanced",
      }).success,
    ).toBe(false);
  });

  it("validates a complete intake analysis", () => {
    const intake = IntakeAnalysisSchema.parse({
      businessSummary: "  Roofing company with inconsistent follow-up.  ",
      goals: [" Improve estimate follow-up "],
      painPoints: [" Follow-up is inconsistent "],
      currentSystems: [" GoHighLevel "],
      leadSources: [" Facebook ", " Google "],
      stakeholders: [" Five salespeople "],
      constraints: [],
      humanControlRequirements: [" Approve customer messages "],
      assumptions: [],
      openQuestions: [" Existing webhook availability "],
    });

    expect(intake.businessSummary).toBe(
      "Roofing company with inconsistent follow-up.",
    );
    expect(intake.goals).toEqual(["Improve estimate follow-up"]);
    expectTypeOf(intake).toEqualTypeOf<IntakeAnalysis>();
  });

  it("validates complete specialist reports", () => {
    const ai = AiArchitectureReportSchema.parse({
      opportunities: [
        {
          name: "Draft follow-up",
          purpose: "Prepare a contextual draft",
          inputs: ["Lead context"],
          outputs: ["Message draft"],
          humanOversight: ["Salesperson approval"],
        },
      ],
      recommendedAgents: [
        { name: "Drafting Agent", responsibility: "Draft messages" },
      ],
      guardrails: ["Never send directly"],
      risks: ["Unsupported assumptions"],
      assumptions: [],
    });
    const automation = AutomationArchitectureReportSchema.parse({
      automations: [
        {
          name: "Estimate reminder",
          trigger: "Estimate remains open",
          actions: ["Create a draft task"],
          externalSideEffects: [],
          humanControlPoints: ["Approve the message"],
        },
      ],
      complexity: "medium",
      risks: ["Duplicate triggers"],
      assumptions: [],
    });
    const integration = IntegrationArchitectureReportSchema.parse({
      integrations: [
        {
          system: "GoHighLevel",
          purpose: "Read lead state",
          reads: ["Opportunity status"],
          writes: [],
          requirements: ["Verify API access"],
          unknowns: ["Webhook support"],
        },
      ],
      dataFlows: ["Lead state to drafting workflow"],
      risks: ["Stale data"],
      assumptions: [],
    });

    expectTypeOf(ai).toEqualTypeOf<AiArchitectureReport>();
    expectTypeOf(automation).toEqualTypeOf<AutomationArchitectureReport>();
    expectTypeOf(integration).toEqualTypeOf<IntegrationArchitectureReport>();
  });

  it.each([
    {
      schema: IntakeAnalysisSchema,
      value: {
        businessSummary: "Summary",
        goals: [],
        painPoints: ["Pain"],
        currentSystems: [],
        leadSources: [],
        stakeholders: [],
        constraints: [],
        humanControlRequirements: [],
        assumptions: [],
        openQuestions: [],
      },
    },
    {
      schema: AiArchitectureReportSchema,
      value: {
        opportunities: [],
        recommendedAgents: [],
        guardrails: [],
        risks: [],
        assumptions: [],
      },
    },
    {
      schema: AutomationArchitectureReportSchema,
      value: {
        automations: [
          {
            name: "Automation",
            trigger: "Trigger",
            actions: [],
            externalSideEffects: [],
            humanControlPoints: [],
          },
        ],
        complexity: "medium",
        risks: [],
        assumptions: [],
      },
    },
  ])("rejects required empty collections: %#", ({ schema, value }) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it("rejects empty text, invalid enums, and unknown keys at nested boundaries", () => {
    expect(
      IntakeAnalysisSchema.safeParse({
        businessSummary: "Summary",
        goals: ["Goal"],
        painPoints: ["Pain"],
        currentSystems: [],
        leadSources: [],
        stakeholders: [],
        constraints: [],
        humanControlRequirements: [],
        assumptions: [],
        openQuestions: [],
        architecture: "not part of intake",
      }).success,
    ).toBe(false);

    expect(
      AiArchitectureReportSchema.safeParse({
        opportunities: [
          {
            name: "Drafting",
            purpose: "Draft a message",
            inputs: [],
            outputs: [],
            humanOversight: [],
            model: "not public metadata",
          },
        ],
        recommendedAgents: [],
        guardrails: [],
        risks: [],
        assumptions: [],
      }).success,
    ).toBe(false);

    expect(
      AutomationArchitectureReportSchema.safeParse({
        automations: [
          {
            name: "Automation",
            trigger: "Trigger",
            actions: ["   "],
            externalSideEffects: [],
            humanControlPoints: [],
            executablePayload: {},
          },
        ],
        complexity: "extreme",
        risks: [],
        assumptions: [],
      }).success,
    ).toBe(false);

    expect(
      IntegrationArchitectureReportSchema.safeParse({
        integrations: [
          {
            system: "CRM",
            purpose: "Read lead state",
            reads: [],
            writes: [],
            requirements: [],
            unknowns: [],
            credentials: "not allowed",
          },
        ],
        dataFlows: [],
        risks: [],
        assumptions: [],
      }).success,
    ).toBe(false);

    expect(
      IntegrationArchitectureReportSchema.safeParse({
        integrations: [],
        dataFlows: [],
        risks: [],
        assumptions: [],
        executionPlan: [],
      }).success,
    ).toBe(false);
  });

  it("uses the frozen contract schema for public execution results", () => {
    const output = {
      executiveSummary: "Controlled lead follow-up architecture.",
      businessRequirements: [],
      architecture: {},
      agents: [],
      automations: [],
      integrations: [],
      humanApprovalPoints: [],
      risks: [],
      implementationPlan: [],
    };

    expect(
      AgentRunResultSchema.parse({
        id: " run-1 ",
        status: "completed",
        output,
        usage: {
          inputTokens: 5,
          outputTokens: 5,
          totalTokens: 10,
          durationMs: 1,
        },
        trace: [],
      }),
    ).toMatchObject({ id: "run-1", status: "completed", output });
  });
});

const expectedMessages = {
  INVALID_INPUT: "Solution architect input is invalid.",
  AGENT_EXECUTION_FAILED: "An agent could not complete its step.",
  INVALID_AGENT_OUTPUT: "An agent returned invalid structured output.",
  WORKFLOW_EXECUTION_FAILED: "The solution architect workflow failed.",
  UNEXPECTED_WORKFLOW_STATUS:
    "The solution architect workflow did not complete.",
} as const satisfies Record<MastraRuntimeErrorCode, string>;

describe("MastraRuntimeError", () => {
  it.each(
    Object.entries(expectedMessages) as [MastraRuntimeErrorCode, string][],
  )("uses a fixed safe message for %s", (code, message) => {
    const error = new MastraRuntimeError(code);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("MastraRuntimeError");
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
    expect(error.agentId).toBeUndefined();
    expect(error.workflowId).toBeUndefined();
    expect(error.runId).toBeUndefined();
    expect(error).not.toHaveProperty("cause");
    expect(error.toJSON()).toEqual({
      name: "MastraRuntimeError",
      code,
      message,
    });
    expect(isMastraRuntimeError(error)).toBe(true);
    expectTypeOf(error.toJSON()).toEqualTypeOf<SerializedMastraRuntimeError>();
  });

  it("serializes defined context fields in the public order", () => {
    const error = new MastraRuntimeError("WORKFLOW_EXECUTION_FAILED", {
      agentId: "solution-architect",
      workflowId: SOLUTION_ARCHITECT_WORKFLOW_ID,
      runId: "run-1",
    });

    expect(error.toJSON()).toEqual({
      name: "MastraRuntimeError",
      code: "WORKFLOW_EXECUTION_FAILED",
      message: "The solution architect workflow failed.",
      agentId: "solution-architect",
      workflowId: "solution-architect-workflow",
      runId: "run-1",
    });
    expect(Object.keys(error.toJSON())).toEqual([
      "name",
      "code",
      "message",
      "agentId",
      "workflowId",
      "runId",
    ]);
  });

  it("uses instanceof rather than accepting a lookalike", () => {
    expect(
      isMastraRuntimeError({
        name: "MastraRuntimeError",
        code: "INVALID_INPUT",
        message: expectedMessages.INVALID_INPUT,
      }),
    ).toBe(false);
  });
});
