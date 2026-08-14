import type { LanguageModel } from "ai";

import type {
  AgentRunRequest,
  ModelStrategy,
  ProviderId,
} from "@repo/contracts";

export type CredentialSource = "request" | "environment";

export type ModelSelectionSource =
  | "strategy"
  | "provider_override"
  | "model_override";

type ProviderEnvironmentVariableName =
  | "OPENAI_API_KEY"
  | "ANTHROPIC_API_KEY"
  | "GOOGLE_GENERATIVE_AI_API_KEY"
  | "XAI_API_KEY"
  | "OPENROUTER_API_KEY";

export interface ProviderMetadata {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly environmentVariable: ProviderEnvironmentVariableName;
}

export type ProviderEnvironmentVariable =
  ProviderMetadata["environmentVariable"];

export type ProviderEnvironment = Readonly<
  Partial<Record<ProviderEnvironmentVariable, string | undefined>>
>;

export interface ModelProfileEntry {
  readonly providerId: ProviderId;
  readonly modelId: string;
}

export interface ModelMetadata extends ModelProfileEntry {
  readonly displayName: string;
  readonly recommendedStrategies: readonly ModelStrategy[];
}

export type ResolvedModelMetadata =
  | (ModelMetadata & { readonly source: "catalog" })
  | {
      readonly providerId: ProviderId;
      readonly modelId: string;
      readonly displayName: string;
      readonly recommendedStrategies: readonly [];
      readonly source: "override";
    };

export type ResolveModelsInput = Pick<
  AgentRunRequest,
  "strategy" | "credentials" | "providerOverride" | "modelOverride"
>;

export interface ResolveModelsOptions {
  /** Replaces the ambient environment when supplied, including when empty. */
  readonly environment?: ProviderEnvironment;
}

export interface ResolvedModelCandidate extends ModelProfileEntry {
  readonly model: LanguageModel;
  readonly providerMetadata: ProviderMetadata;
  readonly modelMetadata: ResolvedModelMetadata;
  readonly selectionSource: ModelSelectionSource;
  readonly credentialSource: CredentialSource;
}

export interface ResolvedModels {
  readonly strategy: ModelStrategy;
  readonly candidates: readonly [
    ResolvedModelCandidate,
    ...ResolvedModelCandidate[],
  ];
}
