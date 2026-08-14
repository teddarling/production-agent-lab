import type { JsonValue, TraceEvent, TraceEventType } from "@repo/contracts";
import { TRACE_EVENT_TYPES } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import { eventTone, toTraceRows, traceSummary } from "@/lib/trace-view";

/**
 * Milestone G — AC4–AC9: the pure trace view derivation.
 *
 * Fixtures are hand-built minimal `TraceEvent`s so each rule is asserted in
 * isolation; the recorded demo run is used only where an AC pins its values.
 */

const BASE_ISO = "2026-08-05T14:03:12.000Z";

const event = (overrides: Partial<TraceEvent> = {}): TraceEvent => ({
  id: "evt-001",
  timestamp: BASE_ISO,
  type: "run.started",
  label: "Run accepted",
  ...overrides,
});

const rowOf = (input: TraceEvent) => {
  const [row] = toTraceRows([input]);
  if (row === undefined) {
    throw new Error("toTraceRows returned no row for a single event");
  }
  return row;
};

const ANTHROPIC_OPUS: JsonValue = {
  provider: "anthropic",
  model: "claude-opus-4-5",
};
const OPENAI_GPT: JsonValue = { provider: "openai", model: "gpt-5.1" };

// ---------------------------------------------------------------------------
// AC4 — tone mapping
// ---------------------------------------------------------------------------

const TONE_CASES: ReadonlyArray<readonly [TraceEventType, string]> = [
  ["run.started", "neutral"],
  ["workflow.started", "neutral"],
  ["agent.started", "neutral"],
  ["tool.started", "neutral"],
  ["model.request", "neutral"],
  ["agent.completed", "success"],
  ["tool.completed", "success"],
  ["model.response", "success"],
  ["run.completed", "success"],
  ["model.fallback", "fallback"],
  ["approval.required", "approval"],
  ["model.error", "failure"],
  ["run.failed", "failure"],
];

const TONES = [
  "neutral",
  "success",
  "fallback",
  "approval",
  "failure",
] as const;

describe("G-AC4: eventTone", () => {
  it.each(TONE_CASES)("G-AC4: maps %p to %p", (type, tone) => {
    expect(eventTone(type)).toBe(tone);
  });

  it("G-AC4: covers every trace event type in the contract", () => {
    expect(TONE_CASES.map(([type]) => type).sort()).toEqual(
      [...TRACE_EVENT_TYPES].sort(),
    );
  });
});

describe("J-AC5: the tone map is total over the evolved event set", () => {
  it.each([...TRACE_EVENT_TYPES])(
    "J-AC5: %p maps to a known tone",
    (type) => {
      expect(TONES).toContain(eventTone(type));
    },
  );

  it("J-AC5: model.error is a failure tone", () => {
    expect(eventTone("model.error")).toBe("failure");
  });
});

// ---------------------------------------------------------------------------
// AC5 — row derivation basics
// ---------------------------------------------------------------------------

describe("G-AC5: toTraceRows basics", () => {
  it("G-AC5: returns one view per event, in input order", () => {
    const trace = [
      event({ id: "evt-001", label: "Run accepted" }),
      event({
        id: "evt-002",
        type: "workflow.started",
        label: "Solution architect workflow started",
      }),
      event({ id: "evt-003", type: "run.completed", label: "Run completed" }),
    ];

    const rows = toTraceRows(trace);

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.id)).toEqual([
      "evt-001",
      "evt-002",
      "evt-003",
    ]);
    expect(rows.map((row) => row.label)).toEqual([
      "Run accepted",
      "Solution architect workflow started",
      "Run completed",
    ]);
  });

  it("G-AC5: copies the timestamp verbatim into dateTime and formats it for display", () => {
    const row = rowOf(event({ timestamp: "2026-08-05T14:03:16.104Z" }));

    expect(row.dateTime).toBe("2026-08-05T14:03:16.104Z");
    expect(row.timestamp).toBe("14:03:16.104");
  });

  it("G-AC5: copies node when present and leaves it undefined when absent", () => {
    expect(rowOf(event({ node: "automation-architect" })).node).toBe(
      "automation-architect",
    );
    expect(rowOf(event()).node).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// AC6 — model chip rules
// ---------------------------------------------------------------------------

describe("G-AC6: model chip rules", () => {
  it.each(["model.request", "model.response"] as const)(
    "G-AC6: formats provider and model on a %p event",
    (type) => {
      const row = rowOf(
        event({
          type,
          data: { provider: "anthropic", model: "claude-sonnet-4-5" },
        }),
      );

      expect(row.model).toBe("anthropic · claude-sonnet-4-5");
    },
  );

  it("G-AC6: leaves model undefined when the payload is absent or invalid", () => {
    expect(rowOf(event({ type: "model.request" })).model).toBeUndefined();
    expect(
      rowOf(event({ type: "model.request", data: { provider: 42 } })).model,
    ).toBeUndefined();
  });

  it("G-AC6: ignores model payloads on event types that are not model events", () => {
    const row = rowOf(
      event({
        type: "agent.started",
        data: { provider: "anthropic", model: "claude-sonnet-4-5" },
      }),
    );

    expect(row.model).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// AC7 — durations
// ---------------------------------------------------------------------------

describe("G-AC7: durations", () => {
  it("G-AC7: formats durationMs when present", () => {
    expect(rowOf(event({ durationMs: 2668 })).duration).toBe("2.7 s");
  });

  it("G-AC7: leaves duration undefined when durationMs is absent", () => {
    expect(rowOf(event()).duration).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// AC8 — fallback derivation
// ---------------------------------------------------------------------------

describe("G-AC8: fallback derivation", () => {
  const fallback = (data: JsonValue): TraceEvent =>
    event({
      type: "model.fallback",
      node: "automation-architect",
      label: "Anthropic rate limited (429) — falling back to OpenAI gpt-5.1",
      data,
    });

  it("G-AC8: builds the badge and the full detail line from the demo payload", () => {
    const row = rowOf(
      fallback({
        from: ANTHROPIC_OPUS,
        to: OPENAI_GPT,
        reason: "rate_limit",
        status: 429,
      }),
    );

    expect(row.badge).toBe("Fallback");
    expect(row.detail).toBe(
      "429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1",
    );
  });

  it("G-AC8: drops the status from the reason segment when it is omitted", () => {
    const row = rowOf(
      fallback({ from: ANTHROPIC_OPUS, to: OPENAI_GPT, reason: "rate_limit" }),
    );

    expect(row.detail).toBe(
      "rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1",
    );
  });

  it("G-AC8: renders only the route segment when reason and status are omitted", () => {
    const row = rowOf(fallback({ from: ANTHROPIC_OPUS, to: OPENAI_GPT }));

    expect(row.detail).toBe("anthropic claude-opus-4-5 → openai gpt-5.1");
  });

  it("G-AC8: still badges the row when the payload is invalid or absent", () => {
    const invalid = rowOf(fallback({ from: ANTHROPIC_OPUS }));
    const absent = rowOf(event({ type: "model.fallback" }));

    expect(invalid.badge).toBe("Fallback");
    expect(invalid.detail).toBeUndefined();
    expect(absent.badge).toBe("Fallback");
    expect(absent.detail).toBeUndefined();
  });

  it("G-AC8: leaves badge and detail undefined on non-fallback events", () => {
    const row = rowOf(
      event({
        type: "model.request",
        data: {
          from: ANTHROPIC_OPUS,
          to: OPENAI_GPT,
          reason: "rate_limit",
          status: 429,
        },
      }),
    );

    expect(row.badge).toBeUndefined();
    expect(row.detail).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Milestone J — AC6, AC7: the live runner's payload shapes
// ---------------------------------------------------------------------------

describe("J-AC6: the model chip reads both payload shapes", () => {
  it("J-AC6(a): a model.request with the recorded shape formats provider · model", () => {
    const row = rowOf(
      event({
        type: "model.request",
        data: { provider: "anthropic", model: "claude-opus-4-5" },
      }),
    );

    expect(row.model).toBe("anthropic · claude-opus-4-5");
  });

  it("J-AC6(b): a model.error with the runner shape formats the same chip and reads as a failure", () => {
    const row = rowOf(
      event({
        type: "model.error",
        data: {
          attempt: 1,
          providerId: "anthropic",
          modelId: "claude-opus-4-5",
          selectionSource: "strategy",
          errorCode: "AGENT_EXECUTION_FAILED",
        },
      }),
    );

    expect(row.model).toBe("anthropic · claude-opus-4-5");
    expect(row.tone).toBe("failure");
  });

  it("J-AC6(c): a model.error with non-object data yields no chip and does not throw", () => {
    const build = () => rowOf(event({ type: "model.error", data: "boom" }));

    expect(build).not.toThrow();
    expect(build().model).toBeUndefined();
  });
});

describe("J-AC7: fallback rows for both payload shapes", () => {
  it("J-AC7(a): the recorded shape still renders the badge and detail line", () => {
    const row = rowOf(
      event({
        type: "model.fallback",
        label: "Anthropic rate limited (429) — falling back to OpenAI gpt-5.1",
        data: {
          from: ANTHROPIC_OPUS,
          to: OPENAI_GPT,
          reason: "rate_limit",
          status: 429,
        },
      }),
    );

    expect(row.badge).toBe("Fallback");
    expect(row.detail).toBe(
      "429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1",
    );
  });

  it("J-AC7(b): the runner shape renders the error code and the provider hop", () => {
    const row = rowOf(
      event({
        type: "model.fallback",
        label: "Falling back to the next configured model.",
        data: {
          attempt: 1,
          providerId: "anthropic",
          modelId: "claude-opus-4-5",
          selectionSource: "strategy",
          errorCode: "AGENT_EXECUTION_FAILED",
          nextProviderId: "openai",
          nextModelId: "gpt-5.1",
        },
      }),
    );

    expect(row.badge).toBe("Fallback");
    expect(row.detail).toBe(
      "AGENT_EXECUTION_FAILED · anthropic claude-opus-4-5 → openai gpt-5.1",
    );
  });
});

// ---------------------------------------------------------------------------
// AC9 — summary line
// ---------------------------------------------------------------------------

describe("G-AC9: traceSummary", () => {
  it("G-AC9: summarizes an empty trace", () => {
    expect(traceSummary([])).toBe("0 events · 0 ms");
  });

  it("G-AC9: uses the singular noun and a zero span for a single event", () => {
    expect(traceSummary([event()])).toBe("1 event · 0 ms");
  });

  it("G-AC9: summarizes the recorded roofing trace", () => {
    const trace = roofingDemoRun.result.trace;

    expect(traceSummary(trace)).toBe(`${String(trace.length)} events · 17.1 s`);
  });
});
