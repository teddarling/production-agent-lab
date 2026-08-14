import type {
  AgentRunRequest,
  AgentRunResult,
  ApprovalRequiredAgentRunResult,
  ProposedAction,
} from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { afterEach, describe, expect, it, vi } from "vitest";

import { executeRun } from "@/lib/run-client";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone B — AC14: the client boundary. `executeRun` never throws; it
 * always resolves to a RunCompletion action.
 *
 * Milestone J — AC3: the 200 body is parsed with `AgentRunResultSchema` from
 * `@repo/contracts`, so the strict discriminated union decides the outcome.
 */

const request: AgentRunRequest = {
  brief: "A brief.",
  strategy: "balanced",
};

const resultFixture: AgentRunResult = {
  id: "run_ac14",
  status: "failed",
  usage: {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    durationMs: 0,
  },
  trace: [],
  error: {
    code: "ALL_MODELS_FAILED",
    message: "No configured model completed the run.",
  },
};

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

const approvalFixture: ApprovalRequiredAgentRunResult = {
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

const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AC14: executeRun", () => {
  it("AC14: the fixture is contract-valid", () => {
    expect(AgentRunResultSchema.safeParse(resultFixture).success).toBe(true);
  });

  it("AC14(a): a 200 with a schema-valid AgentRunResult resolves RUN_RESOLVED with the parsed result", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(resultFixture, 200)),
    );

    const completion = await executeRun(request);

    expect(completion).toEqual({
      type: "RUN_RESOLVED",
      result: resultFixture,
    });
  });

  it("AC14(b): a 400 error envelope resolves RUN_ERRORED echoing its code and message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          {
            error: {
              code: "invalid_request",
              message: "Request body is not a valid AgentRunRequest.",
              details: ["brief: Invalid input"],
            },
          },
          400,
        ),
      ),
    );

    const completion = await executeRun(request);

    expect(completion).toEqual({
      type: "RUN_ERRORED",
      error: {
        code: "invalid_request",
        message: "Request body is not a valid AgentRunRequest.",
      },
    });
  });

  it("AC14(c): a 200 with a schema-invalid body resolves RUN_ERRORED with invalid_response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ nope: true }, 200)),
    );

    const completion = await executeRun(request);

    expect(completion).toEqual({
      type: "RUN_ERRORED",
      error: workbenchContent.errors.invalidResponse,
    });
    expect(workbenchContent.errors.invalidResponse.code).toBe(
      "invalid_response",
    );
  });

  it("AC14(c): a non-ok response whose body is not a valid envelope resolves RUN_ERRORED with invalid_response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ oops: "nope" }, 400)),
    );

    const completion = await executeRun(request);

    expect(completion).toEqual({
      type: "RUN_ERRORED",
      error: workbenchContent.errors.invalidResponse,
    });
  });

  it("AC14(d): a rejecting fetch resolves RUN_ERRORED with network_error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    const completion = await executeRun(request);

    expect(completion).toEqual({
      type: "RUN_ERRORED",
      error: workbenchContent.errors.network,
    });
    expect(workbenchContent.errors.network.code).toBe("network_error");
  });

  it("AC14: posts the request as JSON to /api/agent/run", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(resultFixture, 200));
    vi.stubGlobal("fetch", fetchMock);

    await executeRun(request);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/agent/run");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe(
      "application/json",
    );
    expect(JSON.parse(String(init.body))).toEqual(request);
  });
});

describe("J-AC3: the 200 body is parsed with the contract schema", () => {
  it("J-AC3(a): a completed result without output is rejected as invalid_response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          {
            id: "run-missing-output",
            status: "completed",
            usage: {
              inputTokens: 10,
              outputTokens: 5,
              totalTokens: 15,
              durationMs: 100,
            },
            trace: [],
          },
          200,
        ),
      ),
    );

    const completion = await executeRun(request);

    expect(completion).toEqual({
      type: "RUN_ERRORED",
      error: workbenchContent.errors.invalidResponse,
    });
  });

  it("J-AC3(b): a strict-valid approval_required result resolves with its proposedActions", async () => {
    expect(AgentRunResultSchema.safeParse(approvalFixture).success).toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(approvalFixture, 200)),
    );

    const completion = await executeRun(request);

    expect(completion.type).toBe("RUN_RESOLVED");
    if (completion.type !== "RUN_RESOLVED") return;

    expect(completion.result.status).toBe("approval_required");
    if (completion.result.status !== "approval_required") return;

    expect(completion.result.proposedActions).toEqual(proposedActions);
  });
});
