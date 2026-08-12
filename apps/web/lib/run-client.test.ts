import type { AgentRunRequest, AgentRunResult } from "@repo/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { executeRun } from "@/lib/run-client";
import { agentRunResultSchema } from "@/lib/schemas";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone B — AC14: the client boundary. `executeRun` never throws; it
 * always resolves to a RunCompletion action.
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
    code: "runtime_not_integrated",
    message: "Stubbed adapter.",
  },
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
    expect(agentRunResultSchema.safeParse(resultFixture).success).toBe(true);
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
