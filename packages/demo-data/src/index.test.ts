import type {
  SolutionArchitecture,
  TraceEvent,
  TraceEventType,
} from "@repo/contracts";
import { AgentRunResultSchema, EvalSummarySchema } from "@repo/contracts";
import { describe, expect, it } from "vitest";

import { recordedRuns, roofingDemoRun } from "./index";

/**
 * Milestone E — AC1 and AC4–AC10: the recorded roofing run shipped by
 * `@repo/demo-data`.
 *
 * Pure data invariants only: no Zod (that lives in the web app, AC3) and no
 * DOM. The §3.1.1 trace table is encoded below as a literal fixture because
 * the criteria are order-sensitive.
 */

const at = <T,>(items: ReadonlyArray<T>, index: number): T => {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Expected an element at index ${index}`);
  }
  return item;
};

const requireOutput = (): SolutionArchitecture => {
  const result = roofingDemoRun.result;
  if (result.status !== "completed") {
    throw new Error("roofingDemoRun.result must be a completed run");
  }
  return result.output;
};

const trace: ReadonlyArray<TraceEvent> = roofingDemoRun.result.trace;

const BASE_TIMESTAMP = "2026-08-05T14:03:12.000Z";
const RUN_DURATION_MS = 17052;

const ARCHITECT_NODES = [
  "ai-architect",
  "automation-architect",
  "integration-architect",
] as const;

const FALLBACK_LABEL =
  "Anthropic rate limited (429) — falling back to OpenAI gpt-5.1";
const RUN_COMPLETED_LABEL = "Run completed after human approval";

/** §3.1.1, normative columns `type` and `node`, in order. */
const EXPECTED_TYPE_NODE: ReadonlyArray<
  readonly [TraceEventType, string | undefined]
> = [
  ["run.started", undefined],
  ["workflow.started", undefined],
  ["agent.started", "intake"],
  ["model.request", "intake"],
  ["model.response", "intake"],
  ["agent.completed", "intake"],
  ["agent.started", "ai-architect"],
  ["model.request", "ai-architect"],
  ["agent.started", "automation-architect"],
  ["model.request", "automation-architect"],
  ["agent.started", "integration-architect"],
  ["model.request", "integration-architect"],
  ["model.fallback", "automation-architect"],
  ["model.request", "automation-architect"],
  ["model.response", "ai-architect"],
  ["agent.completed", "ai-architect"],
  ["model.response", "integration-architect"],
  ["agent.completed", "integration-architect"],
  ["model.response", "automation-architect"],
  ["agent.completed", "automation-architect"],
  ["agent.started", "synthesis"],
  ["model.request", "synthesis"],
  ["model.response", "synthesis"],
  ["agent.completed", "synthesis"],
  ["approval.required", "approval"],
  ["run.completed", undefined],
];

describe("AC1: the recorded run is exported and registered", () => {
  it("AC1: roofingDemoRun carries the pinned id and title", () => {
    expect(roofingDemoRun.id).toBe("roofing-intake-quoting");
    expect(roofingDemoRun.title).toBe(
      "Agency Solution Architect — Peak Ridge Roofing",
    );
  });

  it("AC1: recordedRuns holds exactly that run, by reference", () => {
    expect(recordedRuns).toHaveLength(1);
    expect(at(recordedRuns, 0)).toBe(roofingDemoRun);
  });
});

describe("AC4: the recorded AgentRunResult envelope", () => {
  it("AC4: is a completed run with output and no error", () => {
    const result = roofingDemoRun.result;

    expect(result.id).toBe("run-demo-roofing-001");
    expect(result.status).toBe("completed");
    if (result.status !== "completed") return;

    expect(result.output).toBeDefined();
    expect("error" in result).toBe(false);
  });
});

describe("AC5: trace shape and ordering", () => {
  it("AC5: has exactly 26 events", () => {
    expect(trace).toHaveLength(26);
  });

  it("AC5: event ids are evt-001 … evt-026 in order", () => {
    expect(trace.map((event) => event.id)).toEqual(
      trace.map((_event, index) => `evt-${String(index + 1).padStart(3, "0")}`),
    );
  });

  it("AC5: the ordered (type, node) pairs match the §3.1.1 table", () => {
    expect(trace.map((event) => [event.type, event.node])).toEqual(
      EXPECTED_TYPE_NODE.map(([type, node]) => [type, node]),
    );
  });

  it("AC5: every timestamp is ISO 8601 with millisecond precision", () => {
    for (const event of trace) {
      expect(Number.isNaN(Date.parse(event.timestamp))).toBe(false);
      expect(new Date(event.timestamp).toISOString()).toBe(event.timestamp);
    }
  });

  it("AC5: timestamps are non-decreasing in array order", () => {
    const times = trace.map((event) => Date.parse(event.timestamp));
    for (let index = 1; index < times.length; index += 1) {
      expect(at(times, index)).toBeGreaterThanOrEqual(at(times, index - 1));
    }
  });

  it("AC5: starts at the base timestamp and ends 17052 ms later", () => {
    expect(at(trace, 0).timestamp).toBe(BASE_TIMESTAMP);
    expect(
      Date.parse(at(trace, trace.length - 1).timestamp) -
        Date.parse(at(trace, 0).timestamp),
    ).toBe(RUN_DURATION_MS);
  });

  it("AC5: every label is a non-empty string", () => {
    for (const event of trace) {
      expect(typeof event.label).toBe("string");
      expect(event.label.length).toBeGreaterThan(0);
    }
  });
});

describe("AC6: the architect fan-out overlaps", () => {
  it("AC6: every architect start precedes every architect completion", () => {
    const isArchitect = (event: TraceEvent): boolean =>
      ARCHITECT_NODES.some((node) => node === event.node);

    const starts = trace
      .filter((event) => event.type === "agent.started" && isArchitect(event))
      .map((event) => Date.parse(event.timestamp));
    const completions = trace
      .filter((event) => event.type === "agent.completed" && isArchitect(event))
      .map((event) => Date.parse(event.timestamp));

    expect(starts).toHaveLength(3);
    expect(completions).toHaveLength(3);

    for (const start of starts) {
      for (const completion of completions) {
        expect(start).toBeLessThan(completion);
      }
    }
  });
});

describe("AC7: the single model.fallback sequence", () => {
  const fallbacks = trace.filter((event) => event.type === "model.fallback");

  it("AC7: exactly one fallback event exists, on the automation architect", () => {
    expect(fallbacks).toHaveLength(1);
    expect(at(fallbacks, 0).node).toBe("automation-architect");
  });

  it("AC7: the fallback label is the pinned string", () => {
    expect(at(fallbacks, 0).label).toBe(FALLBACK_LABEL);
  });

  it("AC7: the fallback data records the 429 anthropic → openai hop", () => {
    expect(at(fallbacks, 0).data).toEqual({
      from: { provider: "anthropic", model: "claude-opus-4-5" },
      to: { provider: "openai", model: "gpt-5.1" },
      reason: "rate_limit",
      status: 429,
    });
  });

  it("AC7: the next automation-architect model.request retries on openai", () => {
    const fallbackIndex = trace.findIndex(
      (event) => event.type === "model.fallback",
    );
    const retry = trace
      .slice(fallbackIndex + 1)
      .find(
        (event) =>
          event.type === "model.request" &&
          event.node === "automation-architect",
      );

    expect(retry).toBeDefined();
    expect(retry?.data).toEqual({ provider: "openai", model: "gpt-5.1" });
  });

  it("AC7: the automation-architect response comes from the same model", () => {
    const response = trace.find(
      (event) =>
        event.type === "model.response" &&
        event.node === "automation-architect",
    );

    expect(response).toBeDefined();
    expect(response?.data).toEqual({ provider: "openai", model: "gpt-5.1" });
  });
});

describe("AC8: durations and usage", () => {
  it("AC8: every agent.completed and model.response carries a positive duration", () => {
    const timed = trace.filter(
      (event) =>
        event.type === "agent.completed" || event.type === "model.response",
    );

    expect(timed.length).toBeGreaterThan(0);
    for (const event of timed) {
      expect(event.durationMs).toBeGreaterThan(0);
    }
  });

  it("AC8: run.completed reports the run duration with the pinned label", () => {
    const completed = trace.find((event) => event.type === "run.completed");

    expect(completed).toBeDefined();
    expect(completed?.durationMs).toBe(RUN_DURATION_MS);
    expect(completed?.label).toBe(RUN_COMPLETED_LABEL);
  });

  it("AC8: usage deep-equals the pinned summary", () => {
    expect(roofingDemoRun.result.usage).toEqual({
      inputTokens: 18420,
      outputTokens: 6180,
      totalTokens: 24600,
      durationMs: RUN_DURATION_MS,
      estimatedCost: 0.42,
    });
  });

  it("AC8: totalTokens is the sum of input and output tokens", () => {
    const usage = roofingDemoRun.result.usage;
    expect(usage.totalTokens).toBe(usage.inputTokens + usage.outputTokens);
  });
});

describe("AC9: the SolutionArchitecture output", () => {
  it("AC9: the executive summary names the client", () => {
    expect(requireOutput().executiveSummary).toContain("Peak Ridge Roofing");
  });

  it("AC9: lists at least five business requirements", () => {
    expect(requireOutput().businessRequirements.length).toBeGreaterThanOrEqual(
      5,
    );
  });

  it("AC9: has all four architecture sections with at least two entries each", () => {
    const { architecture } = requireOutput();

    for (const section of [
      architecture.frontend,
      architecture.backend,
      architecture.data,
      architecture.infrastructure,
    ]) {
      expect(section).toBeDefined();
      expect(section?.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("AC9: defines at least four agents, each fully described", () => {
    const { agents } = requireOutput();

    expect(agents.length).toBeGreaterThanOrEqual(4);
    for (const agent of agents) {
      expect(agent.name.length).toBeGreaterThan(0);
      expect(agent.responsibility.length).toBeGreaterThan(0);
    }
  });

  it("AC9: lists at least three automations", () => {
    expect(requireOutput().automations.length).toBeGreaterThanOrEqual(3);
  });

  it("AC9: keeps QuickBooks and JobNimbus in the integrations", () => {
    const { integrations } = requireOutput();

    expect(
      integrations.some((entry) => entry.includes("QuickBooks")),
    ).toBe(true);
    expect(
      integrations.some((entry) => entry.includes("JobNimbus")),
    ).toBe(true);
  });

  it("AC9: lists at least two human approval points and three risks", () => {
    expect(requireOutput().humanApprovalPoints.length).toBeGreaterThanOrEqual(
      2,
    );
    expect(requireOutput().risks.length).toBeGreaterThanOrEqual(3);
  });

  it("AC9: plans at least three phases with at least two deliverables each", () => {
    const { implementationPlan } = requireOutput();

    expect(implementationPlan.length).toBeGreaterThanOrEqual(3);
    for (const phase of implementationPlan) {
      expect(phase.phase.length).toBeGreaterThan(0);
      expect(phase.deliverables.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("J-AC9: the recorded run satisfies the strict contract schemas", () => {
  it("J-AC9: the result parses with AgentRunResultSchema as a completed run", () => {
    const parsed = AgentRunResultSchema.parse(roofingDemoRun.result);

    expect(parsed.status).toBe("completed");
  });

  it("J-AC9: the eval summary parses with EvalSummarySchema", () => {
    expect(() =>
      EvalSummarySchema.parse(roofingDemoRun.evalSummary),
    ).not.toThrow();
  });
});

describe("AC10: the recorded EvalSummary", () => {
  it("AC10: deep-equals the pinned summary", () => {
    expect(roofingDemoRun.evalSummary).toEqual({
      dataset: "solution-architect-briefs-v1",
      cases: 12,
      scores: {
        completeness: 0.92,
        groundedness: 0.88,
        structure: 0.96,
        actionability: 0.85,
      },
      overallScore: 0.9,
      baselineScore: 0.86,
      failures: [
        {
          caseId: "brief-007",
          reason:
            "Implementation plan omitted a rollout and change-management phase.",
        },
        {
          caseId: "brief-011",
          reason:
            "Integration list missed the client's existing accounting system.",
        },
      ],
    });
  });
});
