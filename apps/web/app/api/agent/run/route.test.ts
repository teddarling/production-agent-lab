import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/agent/run/route";
import { apiErrorEnvelopeSchema } from "@/lib/api-error";

/**
 * Milestone B — AC18: POST /api/agent/run rejects invalid bodies.
 *
 * The handler is called directly: no server, no network. Only invalid bodies
 * are posted here — since Milestone J the route is bound to the live runtime
 * adapter, so a schema-valid POST is only ever made with that module mocked
 * (see `route-wiring.test.ts`). The Milestone B criteria for a run that
 * executes (AC17/AC19) live in `lib/runtime/handle-run.test.ts`.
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
