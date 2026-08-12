import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/agent/run/route";
import { apiErrorEnvelopeSchema } from "@/lib/api-error";
import { agentRunResultSchema } from "@/lib/schemas";

/**
 * Milestone B — AC17–AC19: POST /api/agent/run.
 *
 * The handler is called directly: no server, no network.
 */

const ENDPOINT = "http://localhost/api/agent/run";

const postJson = (payload: unknown): Promise<Response> =>
  POST(
    new Request(ENDPOINT, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "content-type": "application/json" },
    }),
  );

const postRaw = (body: string): Promise<Response> =>
  POST(
    new Request(ENDPOINT, {
      method: "POST",
      body,
      headers: { "content-type": "application/json" },
    }),
  );

describe("AC17: a valid request yields the stub run result", () => {
  it("AC17: responds 200 with a contract-valid AgentRunResult", async () => {
    const response = await postJson({
      brief: "Peak Ridge Roofing needs an intake workflow.",
      strategy: "balanced",
    });

    expect(response.status).toBe(200);

    const body: unknown = await response.json();
    const parsed = agentRunResultSchema.safeParse(body);
    expect(parsed.success).toBe(true);
  });

  it("AC17: the result has the stub shape — failed with runtime_not_integrated", async () => {
    const response = await postJson({
      brief: "Peak Ridge Roofing needs an intake workflow.",
      strategy: "balanced",
    });

    const parsed = agentRunResultSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const result = parsed.data;
    expect(result.status).toBe("failed");
    expect(result.output).toBeUndefined();
    expect(result.id.startsWith("run_")).toBe(true);
    expect(result.usage).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: 0,
    });
    expect(result.trace).toHaveLength(2);
    expect(result.trace[0]?.type).toBe("run.started");
    expect(result.trace[0]?.label).toBe("Run accepted");
    expect(result.trace[1]?.type).toBe("run.failed");
    expect(result.trace[1]?.label).toBe(
      "Run failed: agent runtime not integrated",
    );
    expect(result.error?.code).toBe("runtime_not_integrated");
  });
});

describe("AC18: invalid requests yield a typed error envelope", () => {
  it("AC18: a non-JSON body responds 400 with invalid_request", async () => {
    const response = await postRaw("not json");

    expect(response.status).toBe(400);

    const body: unknown = await response.json();
    expect(apiErrorEnvelopeSchema.safeParse(body).success).toBe(true);
    expect(body).toEqual({
      error: {
        code: "invalid_request",
        message: "Request body is not valid JSON.",
      },
    });
  });

  it("AC18: an empty object responds 400 with schema details", async () => {
    const response = await postJson({});

    expect(response.status).toBe(400);

    const body: unknown = await response.json();
    const parsed = apiErrorEnvelopeSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data.error.code).toBe("invalid_request");
    expect(parsed.data.error.message).toBe(
      "Request body is not a valid AgentRunRequest.",
    );
    expect(parsed.data.error.details ?? []).not.toHaveLength(0);
    for (const detail of parsed.data.error.details ?? []) {
      expect(typeof detail).toBe("string");
    }
  });

  it("AC18: a wrongly typed body responds 400 with schema details", async () => {
    const response = await postJson({ brief: 1, strategy: "warp" });

    expect(response.status).toBe(400);

    const body: unknown = await response.json();
    const parsed = apiErrorEnvelopeSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data.error.code).toBe("invalid_request");
    expect(parsed.data.error.message).toBe(
      "Request body is not a valid AgentRunRequest.",
    );
    expect(parsed.data.error.details ?? []).not.toHaveLength(0);
  });
});

describe("AC19: credentials never leak into the response", () => {
  it("AC19: a request carrying credentials responds 200 without echoing them", async () => {
    const response = await postJson({
      brief: "Peak Ridge Roofing needs an intake workflow.",
      strategy: "balanced",
      credentials: {
        openai: "sk-test-secret-123",
        anthropic: "sk-ant-secret-456",
      },
    });

    expect(response.status).toBe(200);

    const text = await response.text();
    expect(text).not.toContain("sk-test-secret-123");
    expect(text).not.toContain("sk-ant-secret-456");
  });
});
