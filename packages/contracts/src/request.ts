import { z } from "zod";

export const PROVIDER_IDS = [
  "openai",
  "anthropic",
  "google",
  "xai",
  "openrouter",
] as const;

export const ProviderIdSchema = z.enum(PROVIDER_IDS);

export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const MODEL_STRATEGIES = ["quality", "balanced", "fast"] as const;

export const ModelStrategySchema = z.enum(MODEL_STRATEGIES);

export type ModelStrategy = z.infer<typeof ModelStrategySchema>;

const CredentialSchema = z.string().trim().min(1);

export const ProviderCredentialsSchema = z
  .object({
    openai: CredentialSchema.optional(),
    anthropic: CredentialSchema.optional(),
    google: CredentialSchema.optional(),
    xai: CredentialSchema.optional(),
    openrouter: CredentialSchema.optional(),
  })
  .strict();

export type ProviderCredentials = z.infer<typeof ProviderCredentialsSchema>;

export const AgentRunRequestSchema = z
  .object({
    brief: z.string().trim().min(1).max(20_000),
    strategy: ModelStrategySchema,
    providerOverride: ProviderIdSchema.optional(),
    modelOverride: z.string().trim().min(1).optional(),
    credentials: ProviderCredentialsSchema.optional(),
  })
  .strict()
  .superRefine((request, context) => {
    if (
      request.modelOverride !== undefined &&
      request.providerOverride === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "providerOverride is required when modelOverride is supplied",
        path: ["providerOverride"],
      });
    }
  });

export type AgentRunRequest = z.infer<typeof AgentRunRequestSchema>;
