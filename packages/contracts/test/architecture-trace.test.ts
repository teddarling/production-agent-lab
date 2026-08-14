import { describe, expect, expectTypeOf, it } from "vitest";

import {
  JsonValueSchema,
  SolutionArchitectureSchema,
  TRACE_EVENT_TYPES,
  TraceEventTypeSchema,
  TraceEventSchema,
  UsageSummarySchema,
  type JsonValue,
  type SolutionArchitecture,
  type TraceEvent,
  type UsageSummary,
} from "../src/index.js";

const completeArchitecture = {
  executiveSummary: "Coordinate lead follow-up while preserving human control.",
  businessRequirements: [
    "Respond promptly to new leads",
    "Require approval before customer contact",
  ],
  architecture: {
    frontend: ["Next.js workbench"],
    backend: ["Deterministic agent workflow"],
    data: ["GoHighLevel CRM"],
    infrastructure: ["Cloud-hosted TypeScript services"],
  },
  agents: [
    {
      name: "Intake Analyzer",
      responsibility: "Extract structured business requirements",
    },
    {
      name: "Solution Architect",
      responsibility: "Synthesize specialist recommendations",
    },
  ],
  automations: ["Draft a follow-up message after a lead arrives"],
  integrations: ["GoHighLevel", "Facebook Lead Ads", "Google Ads"],
  humanApprovalPoints: ["Approve an outbound customer message"],
  risks: ["A stale lead status could cause inappropriate outreach"],
  implementationPlan: [
    {
      phase: "Foundation",
      deliverables: ["Typed integration boundary", "Approval policy"],
    },
    {
      phase: "Pilot",
      deliverables: ["Recorded workflow run"],
    },
  ],
};

describe("SolutionArchitectureSchema", () => {
  it("accepts a complete solution architecture and infers its public type", () => {
    const architecture = SolutionArchitectureSchema.parse(completeArchitecture);

    expect(architecture).toEqual(completeArchitecture);
    expectTypeOf(architecture).toEqualTypeOf<SolutionArchitecture>();
  });

  it("permits required top-level collections to be empty", () => {
    const architecture = SolutionArchitectureSchema.parse({
      executiveSummary: "No-op architecture for an empty discovery result.",
      businessRequirements: [],
      architecture: {},
      agents: [],
      automations: [],
      integrations: [],
      humanApprovalPoints: [],
      risks: [],
      implementationPlan: [],
    });

    expect(architecture.architecture).toEqual({});
  });

  it("requires every documented top-level collection", () => {
    const withoutRisks = { ...completeArchitecture, risks: undefined };

    expect(SolutionArchitectureSchema.safeParse(withoutRisks).success).toBe(
      false,
    );
  });

  it.each([
    { ...completeArchitecture, executiveSummary: "   " },
    { ...completeArchitecture, businessRequirements: ["valid", "   "] },
    {
      ...completeArchitecture,
      agents: [{ name: "   ", responsibility: "Analyze intake" }],
    },
    {
      ...completeArchitecture,
      implementationPlan: [{ phase: "Pilot", deliverables: [""] }],
    },
  ])("rejects empty textual content: %#", (architecture) => {
    expect(SolutionArchitectureSchema.safeParse(architecture).success).toBe(
      false,
    );
  });

  it("rejects unknown fields at representative nested boundaries", () => {
    expect(
      SolutionArchitectureSchema.safeParse({
        ...completeArchitecture,
        architecture: {
          ...completeArchitecture.architecture,
          observability: ["Trace collector"],
        },
      }).success,
    ).toBe(false);

    expect(
      SolutionArchitectureSchema.safeParse({
        ...completeArchitecture,
        agents: [
          {
            ...completeArchitecture.agents[0],
            model: "test-model",
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      SolutionArchitectureSchema.safeParse({
        ...completeArchitecture,
        notes: "not part of the contract",
      }).success,
    ).toBe(false);
  });
});

describe("trace vocabulary and JSON-safe data", () => {
  it("exposes every trace event, including model errors", () => {
    expect(TRACE_EVENT_TYPES).toEqual([
      "run.started",
      "workflow.started",
      "agent.started",
      "agent.completed",
      "tool.started",
      "tool.completed",
      "model.request",
      "model.response",
      "model.error",
      "model.fallback",
      "approval.required",
      "run.completed",
      "run.failed",
    ]);

    for (const eventType of TRACE_EVENT_TYPES) {
      expect(TraceEventTypeSchema.safeParse(eventType).success).toBe(true);
    }

    expect(TraceEventTypeSchema.safeParse("model.retry").success).toBe(false);
    expectTypeOf<TraceEvent["type"]>().toEqualTypeOf<
      (typeof TRACE_EVENT_TYPES)[number]
    >();
  });

  it("accepts recursively JSON-safe trace data and round-trips through JSON", () => {
    const event = TraceEventSchema.parse({
      id: " trace-1 ",
      timestamp: "2026-08-12T15:30:00.000Z",
      type: "model.error",
      node: " intake-agent ",
      label: " Provider request failed ",
      durationMs: 42.5,
      data: {
        retryable: true,
        status: 429,
        detail: null,
        fallbacks: ["openai", { provider: "google", rank: 2 }],
      },
    });
    const roundTripped = TraceEventSchema.parse(
      JSON.parse(JSON.stringify(event)),
    );

    expect(roundTripped).toEqual(event);
    expect(event.id).toBe("trace-1");
    expect(event.node).toBe("intake-agent");
    expect(event.label).toBe("Provider request failed");
    expectTypeOf(event).toEqualTypeOf<TraceEvent>();
    expectTypeOf(event.data).toEqualTypeOf<JsonValue | undefined>();
  });

  it.each(["2026-08-12T17:30:00+02:00", "2026-08-12T10:30:00-05:00"])(
    "accepts an RFC3339 timestamp with an offset: %s",
    (timestamp) => {
      expect(
        TraceEventSchema.safeParse({
          id: "trace-offset",
          timestamp,
          type: "run.started",
          label: "Run started",
        }).success,
      ).toBe(true);
    },
  );

  it.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    undefined,
    new Date("2026-08-12T15:30:00.000Z"),
    { nested: undefined },
    { nested: Number.NEGATIVE_INFINITY },
  ])("rejects non-JSON data: %#", (data) => {
    expect(JsonValueSchema.safeParse(data).success).toBe(false);
  });

  it("infers the recursive JSON value type", () => {
    const value = JsonValueSchema.parse({ list: [null, true, 1, "value"] });

    expectTypeOf(value).toEqualTypeOf<JsonValue>();
  });

  it.each([
    {
      id: "",
      timestamp: "2026-08-12T15:30:00.000Z",
      type: "run.started",
      label: "Started",
    },
    {
      id: "trace-1",
      timestamp: "2026-08-12T15:30:00",
      type: "run.started",
      label: "Started",
    },
    {
      id: "trace-1",
      timestamp: "2026-08-12T15:30:00.000Z",
      type: "model.retry",
      label: "Retrying",
    },
    {
      id: "trace-1",
      timestamp: "2026-08-12T15:30:00.000Z",
      type: "run.started",
      label: "Started",
      durationMs: -1,
    },
  ])("rejects invalid trace events: %#", (event) => {
    expect(TraceEventSchema.safeParse(event).success).toBe(false);
  });

  it("rejects unknown trace fields", () => {
    expect(
      TraceEventSchema.safeParse({
        id: "trace-1",
        timestamp: "2026-08-12T15:30:00.000Z",
        type: "run.started",
        label: "Started",
        credential: "test-credential",
      }).success,
    ).toBe(false);
  });
});

describe("UsageSummarySchema", () => {
  it("accepts non-negative usage without imposing a token sum", () => {
    const usage = UsageSummarySchema.parse({
      inputTokens: 10,
      outputTokens: 20,
      totalTokens: 99,
      durationMs: 125.5,
      estimatedCost: 0.001,
    });

    expect(usage.totalTokens).toBe(99);
    expectTypeOf(usage).toEqualTypeOf<UsageSummary>();
  });

  it.each([
    { inputTokens: -1, outputTokens: 0, totalTokens: 0, durationMs: 0 },
    { inputTokens: 1.5, outputTokens: 0, totalTokens: 0, durationMs: 0 },
    { inputTokens: 0, outputTokens: 0, totalTokens: 0, durationMs: -1 },
    {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: Number.POSITIVE_INFINITY,
    },
    {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: 0,
      estimatedCost: -0.01,
    },
  ])("rejects invalid usage: %#", (usage) => {
    expect(UsageSummarySchema.safeParse(usage).success).toBe(false);
  });

  it("rejects unknown usage fields", () => {
    expect(
      UsageSummarySchema.safeParse({
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        durationMs: 0,
        cachedTokens: 0,
      }).success,
    ).toBe(false);
  });
});
