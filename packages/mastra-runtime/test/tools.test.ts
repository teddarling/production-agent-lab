import { isValidationError } from "@mastra/core/tools";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { PROPOSED_ACTION_TYPES } from "@repo/contracts";

import {
  SOLUTION_ARCHITECT_TOOL_IDS,
  type CapabilityRecord,
  type CapabilityResearchService,
  type SolutionArchitectToolId,
} from "@repo/mastra-runtime";
import { createSolutionArchitectTools } from "../src/tools/create-tools.js";

const descriptions: Record<SolutionArchitectToolId, string> = {
  search_crm_capabilities:
    "Search an injected read-only CRM capability catalog. It returns evidence and unknowns; it does not call, configure, or mutate the CRM.",
  lookup_platform_capability:
    "Look up one platform capability through an injected read-only catalog. Unknown results require verification; the tool does not call or change the platform.",
  inspect_integration_requirements:
    "Analyze integration prerequisites and classify proposed actions. It performs no external calls or writes.",
  estimate_automation_complexity:
    "Deterministically estimate automation complexity and separate autonomous analysis or drafting from consequential approval candidates. It executes no proposed action.",
};

type StandardSchema = {
  readonly "~standard": {
    readonly validate: (
      value: unknown,
    ) =>
      | { readonly value: unknown; readonly issues?: undefined }
      | { readonly issues: readonly unknown[] }
      | Promise<
          | { readonly value: unknown; readonly issues?: undefined }
          | { readonly issues: readonly unknown[] }
        >;
  };
};

const validate = async (schema: unknown, value: unknown) =>
  (schema as StandardSchema)["~standard"].validate(value);

const parse = async <T>(schema: unknown, value: unknown): Promise<T> => {
  const result = await validate(schema, value);
  if ("issues" in result && result.issues !== undefined) {
    throw new Error("Test fixture did not satisfy tool schema");
  }
  return result.value as T;
};

const execute = async <T>(
  tool: ReturnType<
    typeof createSolutionArchitectTools
  >[SolutionArchitectToolId],
  input: unknown,
) => {
  const callable = tool as unknown as {
    inputSchema: unknown;
    outputSchema: unknown;
    execute: (input: unknown, context: never) => Promise<unknown>;
  };
  const parsedInput = await parse(callable.inputSchema, input);
  const output = await callable.execute(parsedInput, {} as never);
  return parse<T>(callable.outputSchema, output);
};

const capability = (
  support: CapabilityRecord["support"] = "supported",
): CapabilityRecord => ({
  capability: "Webhooks",
  support,
  summary: "Catalog summary",
  evidence: ["Catalog evidence"],
  limitations: ["Catalog limitation"],
});

const validComplexityOutput = {
  executionClass: "analysis",
  score: 4,
  level: "medium",
  factors: [
    { factor: "base", points: 1, rationale: "Base complexity" },
    { factor: "steps", points: 1, rationale: "One workflow step" },
    { factor: "integrations", points: 2, rationale: "Two integrations" },
  ],
  autonomousSteps: [{ type: "analyze", description: "Analyze input" }],
  approvalCandidates: [],
} as const;

const valuesForJsonSchemaKeyword = (
  value: unknown,
  keyword: string,
): unknown[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => valuesForJsonSchemaKeyword(item, keyword));
  }
  if (typeof value !== "object" || value === null) return [];

  return Object.entries(value).flatMap(([key, child]) => [
    ...(key === keyword ? [child] : []),
    ...valuesForJsonSchemaKeyword(child, keyword),
  ]);
};

describe("solution architect tools", () => {
  it("creates exactly four strict, non-approval Mastra tools", () => {
    const tools = createSolutionArchitectTools();

    expect(Object.keys(tools)).toEqual(SOLUTION_ARCHITECT_TOOL_IDS);
    for (const id of SOLUTION_ARCHITECT_TOOL_IDS) {
      expect(tools[id].id).toBe(id);
      expect(tools[id].description).toBe(descriptions[id]);
      expect(tools[id].strict).toBe(true);
      expect(tools[id].requireApproval).toBe(false);
      expect(tools[id].inputSchema).toBeDefined();
      expect(tools[id].outputSchema).toBeDefined();
    }
    expectTypeOf(Object.keys(tools)).toMatchTypeOf<string[]>();
  });

  it.each([
    ["search_crm_capabilities", { crm: "", query: "query" }],
    ["search_crm_capabilities", { crm: "x".repeat(101), query: "query" }],
    ["search_crm_capabilities", { crm: "CRM", query: "x".repeat(201) }],
    [
      "lookup_platform_capability",
      { platform: "Platform", capability: "", extra: true },
    ],
    [
      "inspect_integration_requirements",
      {
        sourceSystem: "CRM",
        targetSystem: "Worker",
        dataObjects: [],
        interaction: "write",
        candidateActions: [],
      },
    ],
    [
      "inspect_integration_requirements",
      {
        sourceSystem: "CRM",
        targetSystem: "Worker",
        dataObjects: ["Lead"],
        interaction: "delete",
        candidateActions: [],
      },
    ],
    [
      "estimate_automation_complexity",
      { trigger: "Trigger", steps: [], integrationCount: 0 },
    ],
    [
      "estimate_automation_complexity",
      {
        trigger: "Trigger",
        steps: [
          { class: "consequential", type: "delete_database", description: "x" },
        ],
        integrationCount: 0,
      },
    ],
  ] as const)("rejects invalid strict input for %s", async (id, input) => {
    const tool = createSolutionArchitectTools()[id];
    const result = await validate(tool.inputSchema, input);

    expect("issues" in result && result.issues !== undefined).toBe(true);
  });

  it("returns a validation error and never calls a dependency for invalid input", async () => {
    const searchCapabilities =
      vi.fn<CapabilityResearchService["searchCapabilities"]>();
    const lookupCapability =
      vi.fn<CapabilityResearchService["lookupCapability"]>();
    const tool = createSolutionArchitectTools({
      capabilityResearch: { searchCapabilities, lookupCapability },
    }).search_crm_capabilities;

    const result = await tool.execute!(
      { crm: "", query: "query" },
      {} as never,
    );

    expect(isValidationError(result)).toBe(true);
    expect(searchCapabilities).not.toHaveBeenCalled();
    expect(lookupCapability).not.toHaveBeenCalled();
  });

  it("enforces bounded strict output schemas, including nested capability records", async () => {
    const tools = createSolutionArchitectTools();
    const invalidOutputs = [
      [
        tools.search_crm_capabilities.outputSchema,
        {
          status: "success",
          executionClass: "research",
          crm: "CRM",
          matches: Array.from({ length: 11 }, () => capability()),
          requiresVerification: false,
        },
      ],
      [
        tools.lookup_platform_capability.outputSchema,
        {
          status: "success",
          executionClass: "research",
          platform: "CRM",
          result: { ...capability(), summary: "x".repeat(1_001) },
          requiresVerification: false,
        },
      ],
      [
        tools.inspect_integration_requirements.outputSchema,
        {
          executionClass: "analysis",
          requirements: [],
          autonomousActions: [],
          approvalCandidates: [
            { type: "delete_database", description: "Not allowed" },
          ],
          unknowns: [],
        },
      ],
      [
        tools.estimate_automation_complexity.outputSchema,
        {
          executionClass: "analysis",
          score: 11,
          level: "high",
          factors: [],
          autonomousSteps: [],
          approvalCandidates: [],
          internalState: true,
        },
      ],
    ] as const;

    for (const [schema, output] of invalidOutputs) {
      const result = await validate(schema, output);
      expect("issues" in result && result.issues !== undefined).toBe(true);
    }
  });

  it("uses the complete frozen proposed-action vocabulary for consequential candidates", async () => {
    const tool = createSolutionArchitectTools().estimate_automation_complexity;
    const result = await validate(tool.inputSchema, {
      trigger: "Trigger",
      integrationCount: 0,
      steps: PROPOSED_ACTION_TYPES.map((type) => ({
        class: "consequential",
        type,
        description: `Describe ${type}`,
      })),
    });

    expect("issues" in result && result.issues !== undefined).toBe(false);
  });

  it.each([
    ["inspect_integration_requirements", "candidateActions"],
    ["estimate_automation_complexity", "steps"],
  ] as const)(
    "serializes the registered strict %s action union for provider compatibility",
    async (toolId, actionField) => {
      const tool = createSolutionArchitectTools()[toolId];
      expect(tool.strict).toBe(true);

      const providerSchema = (
        tool.inputSchema as unknown as { toJSONSchema: () => unknown }
      ).toJSONSchema();
      expect(valuesForJsonSchemaKeyword(providerSchema, "oneOf")).toEqual([]);
      const actionUnions = valuesForJsonSchemaKeyword(providerSchema, "anyOf");
      expect(actionUnions).toHaveLength(1);
      expect(actionUnions[0]).toEqual([
        expect.objectContaining({
          type: "object",
          properties: expect.objectContaining({
            class: expect.objectContaining({ const: "autonomous" }),
            type: expect.objectContaining({
              enum: ["research", "analyze", "draft"],
            }),
          }),
          required: ["class", "type", "description"],
          additionalProperties: false,
        }),
        expect.objectContaining({
          type: "object",
          properties: expect.objectContaining({
            class: expect.objectContaining({ const: "consequential" }),
            type: expect.objectContaining({ enum: PROPOSED_ACTION_TYPES }),
          }),
          required: ["class", "type", "description"],
          additionalProperties: false,
        }),
      ]);

      const wrapAction = (action: unknown): unknown =>
        actionField === "candidateActions"
          ? {
              sourceSystem: "CRM",
              targetSystem: "Runtime",
              dataObjects: ["Lead"],
              interaction: "write",
              candidateActions: [action],
            }
          : {
              trigger: "Lead changes state",
              steps: [action],
              integrationCount: 1,
            };
      for (const validAction of [
        {
          class: "autonomous",
          type: "draft",
          description: "Draft a message",
        },
        {
          class: "consequential",
          type: "send_sms",
          description: "Send an approved message",
        },
      ]) {
        const result = await validate(
          tool.inputSchema,
          wrapAction(validAction),
        );
        expect("issues" in result && result.issues !== undefined).toBe(false);
      }
      for (const invalidAction of [
        {
          class: "autonomous",
          type: "send_sms",
          description: "Wrong branch type",
        },
        {
          class: "consequential",
          type: "draft",
          description: "Wrong branch type",
        },
        {
          class: "autonomous",
          type: "draft",
          description: "Valid",
          extra: true,
        },
        { type: "draft", description: "Missing discriminator" },
      ]) {
        const result = await validate(
          tool.inputSchema,
          wrapAction(invalidAction),
        );
        expect("issues" in result && result.issues !== undefined).toBe(true);
      }
    },
  );
});

describe("capability research tools", () => {
  it("normalizes dependency input, caps search results, and marks partials for verification", async () => {
    const records = Array.from({ length: 12 }, (_, index) => ({
      ...capability(index === 0 ? "partial" : "supported"),
      capability: `Capability ${index}`,
    }));
    const searchCapabilities = vi.fn(async () => records);
    const tools = createSolutionArchitectTools({
      capabilityResearch: {
        searchCapabilities,
        lookupCapability: vi.fn(),
      },
    });

    const result = await execute<{
      status: string;
      executionClass: string;
      crm: string;
      matches: CapabilityRecord[];
      requiresVerification: boolean;
    }>(tools.search_crm_capabilities, {
      crm: "  GoHighLevel  ",
      query: "  inbound webhooks  ",
    });

    expect(searchCapabilities).toHaveBeenCalledWith({
      platform: "GoHighLevel",
      query: "inbound webhooks",
    });
    expect(result).toMatchObject({
      status: "success",
      executionClass: "research",
      crm: "GoHighLevel",
      requiresVerification: true,
    });
    expect(result.matches).toHaveLength(10);
  });

  it("marks an empty search as requiring verification", async () => {
    const tools = createSolutionArchitectTools({
      capabilityResearch: {
        searchCapabilities: vi.fn(async () => []),
        lookupCapability: vi.fn(),
      },
    });

    const result = await execute<{ requiresVerification: boolean }>(
      tools.search_crm_capabilities,
      { crm: "CRM", query: "webhooks" },
    );

    expect(result.requiresVerification).toBe(true);
  });

  it("returns a synthetic unknown lookup miss without fabricating evidence", async () => {
    const lookupCapability = vi.fn(async () => undefined);
    const tools = createSolutionArchitectTools({
      capabilityResearch: {
        searchCapabilities: vi.fn(),
        lookupCapability,
      },
    });

    const result = await execute<{
      status: string;
      platform: string;
      result: CapabilityRecord;
      requiresVerification: boolean;
    }>(tools.lookup_platform_capability, {
      platform: "  GoHighLevel ",
      capability: "  custom webhook  ",
    });

    expect(lookupCapability).toHaveBeenCalledWith({
      platform: "GoHighLevel",
      capability: "custom webhook",
    });
    expect(result.status).toBe("success");
    expect(result.platform).toBe("GoHighLevel");
    expect(result.result.capability).toBe("custom webhook");
    expect(result.result.support).toBe("unknown");
    expect(result.result.summary.trim().length).toBeGreaterThan(0);
    expect(result.result.evidence).toEqual([]);
    expect(result.result.limitations.join(" ")).toMatch(/verify/i);
    expect(result.requiresVerification).toBe(true);
  });

  it("returns the fixed lookup unavailable result without leaking the provider error", async () => {
    const sentinel = "fake-lookup-provider-secret-never-expose";
    const tools = createSolutionArchitectTools({
      capabilityResearch: {
        searchCapabilities: vi.fn(),
        lookupCapability: vi.fn(async () => {
          throw new Error(`Provider failed with ${sentinel}`);
        }),
      },
    });

    const result = await execute(tools.lookup_platform_capability, {
      platform: " Platform ",
      capability: " Webhooks ",
    });

    expect(result).toEqual({
      status: "unavailable",
      executionClass: "research",
      platform: "Platform",
      code: "CAPABILITY_SOURCE_UNAVAILABLE",
      message: "Capability research is unavailable.",
      requiresVerification: true,
    });
    expect(JSON.stringify(result)).not.toContain(sentinel);
  });

  it.each(["throws", "malformed"] as const)(
    "returns one fixed unavailable result when the service %s without logging or leaking",
    async (failure) => {
      const sentinel = "fake-capability-provider-secret-never-expose";
      const searchCapabilities =
        failure === "throws"
          ? vi.fn(async () => {
              throw new Error(`Provider failed with ${sentinel}`);
            })
          : (vi.fn(async () => [
              { support: "fabricated", secret: sentinel },
            ]) as never);
      const tools = createSolutionArchitectTools({
        capabilityResearch: {
          searchCapabilities,
          lookupCapability: vi.fn(),
        },
      });
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(new Error("Network is forbidden in this test"));
      const consoleSpies = [
        vi.spyOn(console, "error").mockImplementation(() => undefined),
        vi.spyOn(console, "warn").mockImplementation(() => undefined),
        vi.spyOn(console, "log").mockImplementation(() => undefined),
        vi.spyOn(console, "info").mockImplementation(() => undefined),
        vi.spyOn(console, "debug").mockImplementation(() => undefined),
      ];

      const result = await execute(tools.search_crm_capabilities, {
        crm: "CRM",
        query: "webhooks",
      });

      expect(result).toEqual({
        status: "unavailable",
        executionClass: "research",
        crm: "CRM",
        code: "CAPABILITY_SOURCE_UNAVAILABLE",
        message: "Capability research is unavailable.",
        requiresVerification: true,
      });
      expect(JSON.stringify(result)).not.toContain(sentinel);
      for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    },
  );

  it("uses a conservative built-in demo catalog without environment or network", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network is forbidden in this test"));
    const envSentinel = "fake-env-credential-never-use";
    vi.stubEnv("OPENAI_API_KEY", envSentinel);
    const tools = createSolutionArchitectTools();

    const search = await execute<{
      matches: CapabilityRecord[];
      requiresVerification: boolean;
    }>(tools.search_crm_capabilities, {
      crm: "GoHighLevel",
      query: "webhooks",
    });

    expect(search.matches.length).toBeGreaterThan(0);
    expect(JSON.stringify(search)).toMatch(/demo/i);
    expect(search.matches.some(({ support }) => support !== "supported")).toBe(
      true,
    );
    expect(search.requiresVerification).toBe(true);
    expect(JSON.stringify(search)).not.toContain(envSentinel);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("deterministic analysis tools", () => {
  it("accepts a complexity output whose factor sum and level are consistent", async () => {
    const schema =
      createSolutionArchitectTools().estimate_automation_complexity
        .outputSchema;
    const valid = await validate(schema, validComplexityOutput);
    expect("issues" in valid && valid.issues !== undefined).toBe(false);
  });

  it.each([
    ["factor sum", { ...validComplexityOutput, score: 5 }],
    ["score level", { ...validComplexityOutput, level: "high" }],
  ] as const)(
    "rejects an inconsistent complexity %s",
    async (_case, output) => {
      const schema =
        createSolutionArchitectTools().estimate_automation_complexity
          .outputSchema;
      const result = await validate(schema, output);

      expect("issues" in result && result.issues !== undefined).toBe(true);
    },
  );

  it("keeps native integration analysis output valid at every maximum input bound", async () => {
    const tool =
      createSolutionArchitectTools().inspect_integration_requirements;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network is forbidden in this test"));
    const consoleSpies = [
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
    ];

    const result = await tool.execute!(
      {
        sourceSystem: "s".repeat(100),
        targetSystem: "t".repeat(100),
        dataObjects: Array.from({ length: 20 }, (_, index) =>
          `${index}`.padEnd(100, "d"),
        ),
        interaction: "bidirectional",
        candidateActions: [
          {
            class: "autonomous",
            type: "analyze",
            description: "a".repeat(1_000),
          },
          {
            class: "consequential",
            type: "modify_customer_record",
            description: "c".repeat(1_000),
          },
        ],
      },
      {} as never,
    );

    expect(isValidationError(result)).toBe(false);
    expect(result).toBeDefined();
    if (result === undefined || isValidationError(result)) {
      throw new Error("Expected a valid integration analysis output");
    }
    expect(result.executionClass).toBe("analysis");
    expect(result.unknowns.length).toBeGreaterThan(0);
    expect(result.unknowns.every((unknown) => unknown.length <= 1_000)).toBe(
      true,
    );
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    [
      "read_only",
      ["authentication", "authorization", "data_mapping", "rate_limits"],
    ],
    [
      "event_driven",
      [
        "authentication",
        "authorization",
        "data_mapping",
        "rate_limits",
        "event_delivery",
        "idempotency",
      ],
    ],
    [
      "write",
      [
        "authentication",
        "authorization",
        "data_mapping",
        "rate_limits",
        "idempotency",
        "auditability",
      ],
    ],
    [
      "bidirectional",
      [
        "authentication",
        "authorization",
        "data_mapping",
        "rate_limits",
        "event_delivery",
        "idempotency",
        "auditability",
      ],
    ],
  ] as const)(
    "returns ordered %s requirements and partitions explicit actions",
    async (interaction, categories) => {
      const tools = createSolutionArchitectTools();
      const result = await execute<{
        executionClass: string;
        requirements: { category: string; description: string }[];
        autonomousActions: { type: string; description: string }[];
        approvalCandidates: { type: string; description: string }[];
        unknowns: string[];
      }>(tools.inspect_integration_requirements, {
        sourceSystem: "CRM",
        targetSystem: "Workflow",
        dataObjects: ["Lead"],
        interaction,
        candidateActions: [
          { class: "autonomous", type: "analyze", description: "Map fields" },
          {
            class: "consequential",
            type: "modify_customer_record",
            description: "Update lead",
          },
        ],
      });

      expect(result.executionClass).toBe("analysis");
      expect(result.requirements.map(({ category }) => category)).toEqual(
        categories,
      );
      expect(result.autonomousActions).toEqual([
        { type: "analyze", description: "Map fields" },
      ]);
      expect(result.approvalCandidates).toEqual([
        { type: "modify_customer_record", description: "Update lead" },
      ]);
      expect(result.unknowns.length).toBeGreaterThan(0);
      expect(result.unknowns.join(" ")).toMatch(/verif/i);
    },
  );

  it("uses the exact bounded complexity formula and factor order", async () => {
    const tools = createSolutionArchitectTools();
    const result = await execute<{
      score: number;
      level: string;
      factors: { factor: string; points: number; rationale: string }[];
      autonomousSteps: { type: string; description: string }[];
      approvalCandidates: { type: string; description: string }[];
    }>(tools.estimate_automation_complexity, {
      trigger: "Estimate remains open",
      integrationCount: 4,
      steps: [
        { class: "autonomous", type: "research", description: "Research" },
        { class: "autonomous", type: "analyze", description: "Analyze" },
        { class: "autonomous", type: "draft", description: "Draft" },
        { class: "consequential", type: "send_sms", description: "Send SMS" },
        {
          class: "consequential",
          type: "send_email",
          description: "Send email",
        },
      ],
    });

    expect(result.score).toBe(10);
    expect(result.level).toBe("high");
    expect(result.factors.map(({ points }) => points)).toEqual([1, 3, 3, 2, 1]);
    expect(
      result.factors.every(({ factor, rationale }) => factor && rationale),
    ).toBe(true);
    expect(result.autonomousSteps.map(({ type }) => type)).toEqual([
      "research",
      "analyze",
      "draft",
    ]);
    expect(result.approvalCandidates.map(({ type }) => type)).toEqual([
      "send_sms",
      "send_email",
    ]);
  });

  it.each([
    [2, "low"],
    [4, "medium"],
    [7, "high"],
  ] as const)(
    "maps score %s to %s at level boundaries",
    async (score, level) => {
      const tools = createSolutionArchitectTools();
      const stepCount = score === 2 ? 1 : 3;
      const integrationCount = score === 7 ? 3 : 0;
      const steps = Array.from(
        { length: Math.max(stepCount, 1) },
        (_, index) => ({
          class: "autonomous" as const,
          type: "analyze" as const,
          description: `Step ${index}`,
        }),
      );
      const result = await execute<{ score: number; level: string }>(
        tools.estimate_automation_complexity,
        { trigger: "Trigger", steps, integrationCount },
      );

      const expectedScore =
        1 + Math.min(steps.length, 3) + Math.min(integrationCount, 3);
      expect(expectedScore).toBe(score);
      expect(result.score).toBe(expectedScore);
      expect(result.level).toBe(level);
    },
  );
});
