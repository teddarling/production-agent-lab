/**
 * The body of `POST /api/agent/run`, extracted from the route module so it can
 * be driven with any `RuntimeAdapter`.
 *
 * A run that executes and fails is a valid 200 response carrying a failed
 * `AgentRunResult`: the client discriminates on `result.status`, not on the
 * HTTP status. Non-2xx responses are reserved for boundary failures and are
 * always an `ApiErrorEnvelope`. Credentials are never logged or echoed.
 */
import { Effect } from "effect";

import type { ApiErrorEnvelope } from "@/lib/api-error";
import type { RuntimeAdapter } from "@/lib/runtime/adapter";
import { InvalidRequestError, runAgent } from "@/lib/runtime/run-agent";

export const INVALID_JSON_MESSAGE = "Request body is not valid JSON.";

const envelope = (status: number, body: ApiErrorEnvelope["error"]): Response =>
  Response.json({ error: body } satisfies ApiErrorEnvelope, { status });

export const handleRunRequest = (
  adapter: RuntimeAdapter,
  request: Request,
): Promise<Response> => {
  const program = Effect.tryPromise({
    try: () => request.json() as Promise<unknown>,
    catch: () => new InvalidRequestError({ message: INVALID_JSON_MESSAGE }),
  }).pipe(
    Effect.flatMap((body) => runAgent(adapter, body)),
    Effect.map((result) => Response.json(result, { status: 200 })),
    Effect.catchTags({
      InvalidRequestError: (error) =>
        Effect.succeed(
          envelope(400, {
            code: "invalid_request",
            message: error.message,
            ...(error.details === undefined ? {} : { details: error.details }),
          }),
        ),
      RuntimeError: (error) =>
        Effect.succeed(
          envelope(500, {
            code: "internal_error",
            message: error.message,
          }),
        ),
    }),
  );

  return Effect.runPromise(program);
};
