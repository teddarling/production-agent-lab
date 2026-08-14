/**
 * Transport-level error envelope for the app's own API routes.
 *
 * Deliberately app-local: `@repo/contracts` models runtime data, not HTTP
 * failures, so this is not a parallel shape for a contract type. It lives
 * outside `schemas.ts`, which mirrors the frozen contracts only.
 */
import { z } from "zod";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: string[];
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}

export const apiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.string()).optional(),
  }),
}) satisfies z.ZodType<ApiErrorEnvelope>;
