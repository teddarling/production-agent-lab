import type { TraceEvent } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import { deriveNodeStates, workflowStages } from "@/lib/workflow-graph";

/**
 * Milestone F — AC1–AC8: the static topology and the pure derivation of
 * per-node state from `TraceEvent[]`.
 *
 * The recorded trace index table lives in `docs/specs/milestone-f.md` §3.6;
 * the prefixes used here are the ones named there.
 */

const trace: ReadonlyArray<TraceEvent> = roofingDemoRun.result.trace;

const ALL_NODE_IDS = [
  "intake",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "synthesis",
  "approval",
] as const;

const event = (
  type: TraceEvent["type"],
  node?: string,
  durationMs?: number,
): TraceEvent => ({
  id: `synthetic-${type}-${node ?? "none"}`,
  timestamp: "2026-08-05T14:03:12.000Z",
  type,
  label: `${type} ${node ?? ""}`.trim(),
  ...(node === undefined ? {} : { node }),
  ...(durationMs === undefined ? {} : { durationMs }),
});

describe("AC1: workflowStages topology", () => {
  it("AC1: has exactly four stages in pipeline order", () => {
    expect(workflowStages).toHaveLength(4);
    expect(
      workflowStages.map((stage) => stage.nodes.map((node) => node.id)),
    ).toEqual([
      ["intake"],
      ["ai-architect", "automation-architect", "integration-architect"],
      ["synthesis"],
      ["approval"],
    ]);
  });

  it("AC1: only the architect stage is parallel", () => {
    expect(workflowStages.map((stage) => stage.parallel)).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });

  it("AC1: node display names are exact", () => {
    expect(
      workflowStages.flatMap((stage) =>
        stage.nodes.map((node) => [node.id, node.name]),
      ),
    ).toEqual([
      ["intake", "Intake"],
      ["ai-architect", "AI Architect"],
      ["automation-architect", "Automation Architect"],
      ["integration-architect", "Integration Architect"],
      ["synthesis", "Synthesis"],
      ["approval", "Approval Gate"],
    ]);
  });
});

describe("AC2: derivation from an empty trace", () => {
  it("AC2: every node id starts waiting with no duration and no fallbacks", () => {
    const states = deriveNodeStates([]);

    expect(Object.keys(states).sort()).toEqual([...ALL_NODE_IDS].sort());

    for (const id of ALL_NODE_IDS) {
      expect(states[id].status).toBe("waiting");
      expect(states[id].fallbackCount).toBe(0);
      expect(states[id].durationMs).toBeUndefined();
    }
  });
});

describe("AC3: the three architects running in parallel", () => {
  it("AC3: intake is completed with its duration while the architects run", () => {
    const states = deriveNodeStates(trace.slice(0, 12));

    expect(states["intake"].status).toBe("completed");
    expect(states["intake"].durationMs).toBe(2668);

    expect(states["ai-architect"].status).toBe("running");
    expect(states["automation-architect"].status).toBe("running");
    expect(states["integration-architect"].status).toBe("running");

    expect(states["synthesis"].status).toBe("waiting");
    expect(states["approval"].status).toBe("waiting");

    for (const id of ALL_NODE_IDS) {
      expect(states[id].fallbackCount).toBe(0);
    }
  });
});

describe("AC4: the recorded model.fallback", () => {
  it("AC4: only the automation architect counts a fallback, and stays running", () => {
    const states = deriveNodeStates(trace.slice(0, 13));

    expect(states["automation-architect"].status).toBe("running");
    expect(states["automation-architect"].fallbackCount).toBe(1);

    for (const id of ALL_NODE_IDS) {
      if (id !== "automation-architect") {
        expect(states[id].fallbackCount).toBe(0);
      }
    }
  });
});

describe("AC5: the pending approval gate", () => {
  it("AC5: approval is in the approval state and synthesis is completed", () => {
    const states = deriveNodeStates(trace.slice(0, 25));

    expect(states["approval"].status).toBe("approval");
    expect(states["synthesis"].status).toBe("completed");
    expect(states["synthesis"].durationMs).toBe(5267);
  });
});

describe("AC6: the full recorded trace", () => {
  it("AC6: run.completed clears the approval gate and every node is completed", () => {
    const states = deriveNodeStates(trace);

    for (const id of ALL_NODE_IDS) {
      expect(states[id].status).toBe("completed");
    }

    expect(states["automation-architect"].durationMs).toBe(8884);
    expect(states["automation-architect"].fallbackCount).toBe(1);
    expect(states["approval"].durationMs).toBeUndefined();
  });
});

describe("AC7: run.failed", () => {
  it("AC7: run.failed with a known node fails that node only", () => {
    const states = deriveNodeStates([
      event("agent.started", "intake"),
      event("run.failed", "intake"),
    ]);

    expect(states["intake"].status).toBe("failed");

    for (const id of ALL_NODE_IDS) {
      if (id !== "intake") {
        expect(states[id].status).toBe("waiting");
      }
    }
  });

  it("AC7: run.failed without a node changes no node's status", () => {
    const states = deriveNodeStates([
      event("agent.started", "intake"),
      event("run.failed"),
    ]);

    expect(states["intake"].status).toBe("running");

    for (const id of ALL_NODE_IDS) {
      if (id !== "intake") {
        expect(states[id].status).toBe("waiting");
      }
    }
  });
});

describe("AC8: unknown and missing nodes", () => {
  // `approval.required` is deliberately absent: since Milestone J it always
  // patches the single approval gate, whatever node the event carries.
  const noise: ReadonlyArray<TraceEvent> = [
    event("agent.started", "mystery"),
    event("agent.completed", "mystery", 1234),
    event("model.fallback", "mystery"),
    event("agent.started"),
    event("agent.completed", undefined, 4321),
    event("model.fallback"),
  ];

  it("AC8: appending them to an empty trace neither throws nor changes state", () => {
    expect(() => deriveNodeStates(noise)).not.toThrow();
    expect(deriveNodeStates(noise)).toEqual(deriveNodeStates([]));
  });

  it("AC8: appending them to a recorded prefix leaves the derivation unchanged", () => {
    const prefix = trace.slice(0, 13);

    expect(deriveNodeStates([...prefix, ...noise])).toEqual(
      deriveNodeStates(prefix),
    );
  });
});

// ---------------------------------------------------------------------------
// Milestone J — AC8: live traces from the Mastra runner
// ---------------------------------------------------------------------------

describe("J-AC8: derivation over live-runner traces", () => {
  it("J-AC8(a): model.error never changes a running node's status", () => {
    const withNode = deriveNodeStates([
      event("agent.started", "ai-architect"),
      event("model.error", "ai-architect"),
    ]);
    const withoutNode = deriveNodeStates([
      event("agent.started", "ai-architect"),
      event("model.error"),
    ]);

    expect(withNode["ai-architect"].status).toBe("running");
    expect(withoutNode["ai-architect"].status).toBe("running");
  });

  it("J-AC8(b): the runner's node ids resolve through the alias map", () => {
    const states = deriveNodeStates([
      event("agent.started", "intake-agent"),
      event("agent.completed", "solution-architect", 5267),
    ]);

    expect(states["intake"].status).toBe("running");
    expect(states["synthesis"].status).toBe("completed");
    expect(states["synthesis"].durationMs).toBe(5267);
  });

  it("J-AC8(c): approval.required on the workflow node marks the approval gate", () => {
    const states = deriveNodeStates([
      event("approval.required", "solution-architect-workflow"),
    ]);

    expect(states["approval"].status).toBe("approval");
  });
});
