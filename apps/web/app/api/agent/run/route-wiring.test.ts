import { describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/agent/run/route";

/**
 * Milestone J — AC13: `POST /api/agent/run` is bound to the live runtime
 * adapter.
 *
 * `@/lib/runtime/live-adapter` is mocked (hoisted above the route import), so
 * the real Mastra runner is never constructed or invoked — an unmocked valid
 * POST would perform live model calls on a machine with provider env keys.
 */

const { CANNED_RUN_ID } = vi.hoisted(() => ({
  CANNED_RUN_ID: "run-live-wiring-1",
}));

vi.mock("@/lib/runtime/live-adapter", async () => {
  const { Effect } = await import("effect");
  const { roofingDemoRun } = await import("@repo/demo-data");

  const recorded = roofingDemoRun.result;
  if (recorded.status !== "completed") {
    throw new Error("fixture: the recorded run must be completed");
  }

  const cannedResult = {
    id: CANNED_RUN_ID,
    status: "completed" as const,
    output: recorded.output,
    usage: {
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
      durationMs: 100,
    },
    trace: [],
  };

  const adapter = { run: () => Effect.succeed(cannedResult) };

  return {
    LIVE_RUNTIME_FAILURE_MESSAGE: "The agent runtime failed unexpectedly.",
    createLiveRuntimeAdapter: () => adapter,
    liveRuntimeAdapter: adapter,
  };
});

const ENDPOINT = "http://localhost/api/agent/run";

const postJson = (payload: unknown): Promise<Response> =>
  POST(
    new Request(ENDPOINT, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "content-type": "application/json" },
    }),
  );

describe("J-AC13: POST is wired to the live adapter", () => {
  it("J-AC13: a valid body responds 200 with the mocked live adapter's result", async () => {
    const response = await postJson({
      brief: "Peak Ridge Roofing needs an intake workflow.",
      strategy: "balanced",
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as { id?: unknown };
    expect(body.id).toBe(CANNED_RUN_ID);
  });

  it("J-AC13: an invalid body still responds 400", async () => {
    const response = await postJson({ brief: 1, strategy: "warp" });

    expect(response.status).toBe(400);
  });
});
