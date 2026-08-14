/**
 * The server-side run pipeline: decode the request at the boundary, then hand
 * it to the runtime adapter. Failures are typed values in the Effect error
 * channel, never thrown exceptions.
 */
import { Data, Effect } from "effect";

import type { AgentRunRequest, AgentRunResult } from "@repo/contracts";
import { AgentRunRequestSchema } from "@repo/contracts";

import type { RuntimeAdapter, RuntimeError } from "@/lib/runtime/adapter";

export class InvalidRequestError extends Data.TaggedError(
  "InvalidRequestError",
)<{
  message: string;
  details?: string[];
}> {}

export const INVALID_REQUEST_MESSAGE =
  "Request body is not a valid AgentRunRequest.";

export const decodeAgentRunRequest = (
  body: unknown,
): Effect.Effect<AgentRunRequest, InvalidRequestError> => {
  const parsed = AgentRunRequestSchema.safeParse(body);

  if (parsed.success) {
    return Effect.succeed(parsed.data);
  }

  return Effect.fail(
    new InvalidRequestError({
      message: INVALID_REQUEST_MESSAGE,
      details: parsed.error.issues.map((issue) => {
        const path = issue.path.join(".");
        return `${path === "" ? "(root)" : path}: ${issue.message}`;
      }),
    }),
  );
};

export const runAgent = (
  adapter: RuntimeAdapter,
  body: unknown,
): Effect.Effect<AgentRunResult, InvalidRequestError | RuntimeError> =>
  decodeAgentRunRequest(body).pipe(Effect.flatMap(adapter.run));
