import type {
  AgentRunRequest,
  AgentRunResult,
  ApprovalRequiredAgentRunResult,
  ProposedAction,
} from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

import { apiErrorEnvelopeSchema } from "@/lib/api-error";
import { RuntimeError, type RuntimeAdapter } from "@/lib/runtime/adapter";
import {
  INVALID_JSON_MESSAGE,
  handleRunRequest,
} from "@/lib/runtime/handle-run";
import {
  RUNTIME_NOT_INTEGRATED_CODE,
  stubRuntimeAdapter,
} from "@/lib/runtime/stub-adapter";

/**
 * Milestone J — AC12: the extracted route body, driven with fake adapters so
 * the real runtime is never invoked.
 *
 * The Milestone B criteria for a run that executes and fails (AC17/AC19) are
 * folded in here against the stub adapter, which is now a test double.
 */

const ENDPOINT = "http://localhost/api/agent/run";

const recorded = roofingDemoRun.result;
if (recorded.status !== "completed") {
  throw new Error("fixture: the recorded run must be completed");
}
const output = recorded.output;

const proposedActions: ProposedAction[] = [
  {
    id: "act-1",
    type: "send_sms",
    description: "Send the customer a follow-up SMS with the estimate link.",
    integration: "Twilio",
  },
  {
    id: "act-2",
    type: "change_crm_opportunity",
    description: "Move the JobNimbus opportunity to Estimate Sent.",
  },
];

const approvalResult: ApprovalRequiredAgentRunResult = {
  id: "run-appr-1",
  status: "approval_required",
  output,
  usage: {
    inputTokens: 10,
    outputTokens: 5,
    totalTokens: 15,
    durationMs: 100,
  },
  trace: [],
  proposedActions,
};

const succeedingAdapter = (result: AgentRunResult): RuntimeAdapter => ({
  run: () => Effect.succeed(result),
});

const failingAdapter: RuntimeAdapter = {
  run: () => Effect.fail(new RuntimeError({ message: "Adapter malfunction." })),
};

const jsonRequest = (payload: unknown): Request =>
  new Request(ENDPOINT, {
    method: "POST",
    body: JSON.stringify(payload),
    headers: { "content-type": "application/json" },
  });

const rawRequest = (body: string): Request =>
  new Request(ENDPOINT, {
    method: "POST",
    body,
    headers: { "content-type": "application/json" },
  });

const VALID_BODY: AgentRunRequest = {
  brief: "Peak Ridge Roofing needs an intake workflow.",
  strategy: "balanced",
};

describe("J-AC12(a): a valid body against a succeeding adapter", () => {
  it("J-AC12(a): responds 200 with a contract-valid result keeping proposedActions", async () => {
    const response = await handleRunRequest(
      succeedingAdapter(approvalResult),
      jsonRequest(VALID_BODY),
    );

    expect(response.status).toBe(200);

    const parsed = AgentRunResultSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const result = parsed.data;
    expect(result.status).toBe("approval_required");
    if (result.status !== "approval_required") return;

    expect(result.proposedActions).toEqual(proposedActions);
  });
});

describe("J-AC12(b): a non-JSON body", () => {
  it("J-AC12(b): responds 400 with the invalid JSON envelope", async () => {
    const response = await handleRunRequest(
      succeedingAdapter(approvalResult),
      rawRequest("not json"),
    );

    expect(response.status).toBe(400);

    const body: unknown = await response.json();
    expect(apiErrorEnvelopeSchema.safeParse(body).success).toBe(true);
    expect(body).toEqual({
      error: {
        code: "invalid_request",
        message: INVALID_JSON_MESSAGE,
      },
    });
    expect(INVALID_JSON_MESSAGE).toBe("Request body is not valid JSON.");
  });
});

describe("J-AC12(c): a schema-invalid body", () => {
  it("J-AC12(c): responds 400 with invalid_request and non-empty details", async () => {
    const response = await handleRunRequest(
      succeedingAdapter(approvalResult),
      jsonRequest({ brief: 1, strategy: "warp" }),
    );

    expect(response.status).toBe(400);

    const parsed = apiErrorEnvelopeSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data.error.code).toBe("invalid_request");
    expect(parsed.data.error.message).toBe(
      "Request body is not a valid AgentRunRequest.",
    );
    expect(parsed.data.error.details ?? []).not.toHaveLength(0);
  });
});

describe("J-AC12(d): an adapter failure", () => {
  it("J-AC12(d): responds 500 with internal_error", async () => {
    const response = await handleRunRequest(
      failingAdapter,
      jsonRequest(VALID_BODY),
    );

    expect(response.status).toBe(500);

    const parsed = apiErrorEnvelopeSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data.error.code).toBe("internal_error");
  });
});

describe("J-AC12(e): credentials never reach the response", () => {
  it("J-AC12(e): a body carrying credentials responds without echoing any of them", async () => {
    const response = await handleRunRequest(
      succeedingAdapter(approvalResult),
      jsonRequest({
        ...VALID_BODY,
        credentials: {
          openai: "sk-test-secret-123",
          anthropic: "sk-ant-secret-456",
        },
      }),
    );

    expect(response.status).toBe(200);

    const text = await response.text();
    expect(text).not.toContain("sk-test-secret-123");
    expect(text).not.toContain("sk-ant-secret-456");
  });
});

// ---------------------------------------------------------------------------
// Milestone B — AC17/AC19, re-pointed at the extracted route body so no test
// executes the live runtime. The stub adapter is now a test double only.
// ---------------------------------------------------------------------------

describe("B-AC17: a valid request against the stub adapter", () => {
  it("B-AC17: responds 200 with a contract-valid failed AgentRunResult", async () => {
    const response = await handleRunRequest(
      stubRuntimeAdapter,
      jsonRequest(VALID_BODY),
    );

    expect(response.status).toBe(200);

    const parsed = AgentRunResultSchema.safeParse(await response.json());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const result = parsed.data;
    expect(result.status).toBe("failed");
    if (result.status !== "failed") return;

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
    expect(result.error.code).toBe(RUNTIME_NOT_INTEGRATED_CODE);
  });
});

describe("B-AC19: credentials never leak into the stubbed response", () => {
  it("B-AC19: a request carrying credentials responds 200 without echoing them", async () => {
    const response = await handleRunRequest(
      stubRuntimeAdapter,
      jsonRequest({
        ...VALID_BODY,
        credentials: {
          openai: "sk-test-secret-123",
          anthropic: "sk-ant-secret-456",
        },
      }),
    );

    expect(response.status).toBe(200);

    const text = await response.text();
    expect(text).not.toContain("sk-test-secret-123");
    expect(text).not.toContain("sk-ant-secret-456");
  });
});
