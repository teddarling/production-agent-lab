import { z } from "zod";

import {
  MODEL_STRATEGIES,
  PROVIDER_IDS,
  type ModelStrategy,
  type ProviderCredentials,
  type ProviderId,
} from "@repo/contracts";

import { ModelRegistryError } from "./errors.js";
import {
  MODEL_METADATA,
  MODEL_PROFILES,
  PROVIDER_METADATA,
} from "./metadata.js";
import { createProviderModel } from "./providers.js";
import type {
  CredentialSource,
  ModelProfileEntry,
  ModelSelectionSource,
  ProviderEnvironment,
  ResolveModelsInput,
  ResolveModelsOptions,
  ResolvedModelCandidate,
  ResolvedModelMetadata,
  ResolvedModels,
} from "./types.js";

const CredentialsInputSchema = z
  .object({
    openai: z.string().optional(),
    anthropic: z.string().optional(),
    google: z.string().optional(),
    xai: z.string().optional(),
    openrouter: z.string().optional(),
  })
  .strict();

const ResolveModelsInputSchema = z
  .object({
    strategy: z.enum(MODEL_STRATEGIES),
    providerOverride: z.enum(PROVIDER_IDS).optional(),
    modelOverride: z.string().optional(),
    credentials: CredentialsInputSchema.optional(),
  })
  .strict();

interface ValidatedResolveModelsInput {
  readonly strategy: ModelStrategy;
  readonly providerOverride?: ProviderId;
  readonly modelOverride?: string;
  readonly credentials?: ProviderCredentials;
}

interface SelectedModel extends ModelProfileEntry {
  readonly selectionSource: ModelSelectionSource;
}

interface ResolvedCredential {
  readonly value: string;
  readonly source: CredentialSource;
}

const validateInput = (
  input: ResolveModelsInput,
): ValidatedResolveModelsInput => {
  const parsed = ResolveModelsInputSchema.safeParse(input);

  if (!parsed.success) {
    throw new ModelRegistryError("INVALID_INPUT");
  }

  const { credentials, modelOverride, providerOverride, strategy } =
    parsed.data;

  if (modelOverride !== undefined && providerOverride === undefined) {
    throw new ModelRegistryError("INVALID_INPUT");
  }

  const normalizedModelOverride = modelOverride?.trim();
  if (modelOverride !== undefined && normalizedModelOverride === "") {
    throw new ModelRegistryError("INVALID_INPUT");
  }

  const normalizedCredentials: ProviderCredentials = {};
  if (credentials !== undefined) {
    for (const providerId of PROVIDER_IDS) {
      const credential = credentials[providerId];
      if (credential === undefined) continue;

      const normalizedCredential = credential.trim();
      if (normalizedCredential === "") {
        throw new ModelRegistryError("INVALID_CREDENTIAL", providerId);
      }
      normalizedCredentials[providerId] = normalizedCredential;
    }
  }

  return {
    strategy,
    ...(providerOverride === undefined ? {} : { providerOverride }),
    ...(normalizedModelOverride === undefined
      ? {}
      : { modelOverride: normalizedModelOverride }),
    ...(credentials === undefined
      ? {}
      : { credentials: normalizedCredentials }),
  };
};

const selectModels = ({
  modelOverride,
  providerOverride,
  strategy,
}: ValidatedResolveModelsInput): readonly SelectedModel[] => {
  if (providerOverride === undefined) {
    return MODEL_PROFILES[strategy].map((entry) => ({
      ...entry,
      selectionSource: "strategy",
    }));
  }

  if (modelOverride !== undefined) {
    return [
      {
        providerId: providerOverride,
        modelId: modelOverride,
        selectionSource: "model_override",
      },
    ];
  }

  const recommendation = MODEL_PROFILES[strategy].find(
    (entry) => entry.providerId === providerOverride,
  );

  if (recommendation === undefined) {
    throw new ModelRegistryError("INVALID_INPUT");
  }

  return [{ ...recommendation, selectionSource: "provider_override" }];
};

const resolveCredential = (
  providerId: ProviderId,
  credentials: ProviderCredentials | undefined,
  environment: ProviderEnvironment,
): ResolvedCredential | undefined => {
  const requestCredential = credentials?.[providerId];
  if (requestCredential !== undefined) {
    return { value: requestCredential, source: "request" };
  }

  const environmentCredential =
    environment[PROVIDER_METADATA[providerId].environmentVariable]?.trim();
  return environmentCredential
    ? { value: environmentCredential, source: "environment" }
    : undefined;
};

const resolveMetadata = (
  providerId: ProviderId,
  modelId: string,
  selectionSource: ModelSelectionSource,
): ResolvedModelMetadata => {
  if (selectionSource === "model_override") {
    return {
      providerId,
      modelId,
      displayName: modelId,
      recommendedStrategies: [],
      source: "override",
    };
  }

  const metadata = MODEL_METADATA.find(
    (entry) => entry.providerId === providerId && entry.modelId === modelId,
  );

  if (metadata === undefined) {
    throw new ModelRegistryError("INVALID_INPUT");
  }

  return { ...metadata, source: "catalog" };
};

const initializeCandidate = (
  selectedModel: SelectedModel,
  credential: ResolvedCredential,
): ResolvedModelCandidate => {
  const { modelId, providerId, selectionSource } = selectedModel;

  try {
    return {
      providerId,
      modelId,
      model: createProviderModel(providerId, modelId, credential.value),
      providerMetadata: PROVIDER_METADATA[providerId],
      modelMetadata: resolveMetadata(providerId, modelId, selectionSource),
      selectionSource,
      credentialSource: credential.source,
    };
  } catch {
    throw new ModelRegistryError("PROVIDER_INITIALIZATION_FAILED", providerId);
  }
};

export const resolveModels = (
  input: ResolveModelsInput,
  options?: ResolveModelsOptions,
): ResolvedModels => {
  const validatedInput = validateInput(input);
  const environment: ProviderEnvironment =
    options?.environment === undefined
      ? (process.env as ProviderEnvironment)
      : options.environment;
  const selectedModels = selectModels(validatedInput);
  const explicitSelection = validatedInput.providerOverride !== undefined;
  const candidates: ResolvedModelCandidate[] = [];

  for (const selectedModel of selectedModels) {
    const credential = resolveCredential(
      selectedModel.providerId,
      validatedInput.credentials,
      environment,
    );

    if (credential === undefined) {
      if (explicitSelection) {
        throw new ModelRegistryError(
          "MISSING_CREDENTIAL",
          selectedModel.providerId,
        );
      }
      continue;
    }

    candidates.push(initializeCandidate(selectedModel, credential));
  }

  const hasCandidates = (
    values: readonly ResolvedModelCandidate[],
  ): values is readonly [ResolvedModelCandidate, ...ResolvedModelCandidate[]] =>
    values.length > 0;

  if (!hasCandidates(candidates)) {
    throw new ModelRegistryError("NO_AVAILABLE_MODELS");
  }

  return { strategy: validatedInput.strategy, candidates };
};
