import { describe, expect, expectTypeOf, it } from "vitest";

import {
  MODEL_METADATA,
  MODEL_PROFILES,
  ModelRegistryError,
  PROVIDER_METADATA,
  isModelRegistryError,
  resolveModels,
  type CredentialSource,
  type ModelMetadata,
  type ModelProfileEntry,
  type ModelRegistryErrorCode,
  type ModelSelectionSource,
  type ProviderEnvironment,
  type ProviderEnvironmentVariable,
  type ProviderMetadata,
  type ResolveModelsInput,
  type ResolveModelsOptions,
  type ResolvedModelCandidate,
  type ResolvedModelMetadata,
  type ResolvedModels,
} from "@repo/model-registry";
import type {
  AgentRunRequest,
  ModelStrategy,
  ProviderId,
} from "@repo/contracts";

type ExpectedResolvedModelMetadata =
  | (ModelMetadata & { readonly source: "catalog" })
  | {
      readonly providerId: ProviderId;
      readonly modelId: string;
      readonly displayName: string;
      readonly recommendedStrategies: readonly [];
      readonly source: "override";
    };

const expectedMessages = {
  INVALID_INPUT: "Model registry input is invalid.",
  INVALID_CREDENTIAL: "A request credential is invalid.",
  MISSING_CREDENTIAL: "The selected provider is not configured.",
  NO_AVAILABLE_MODELS: "No configured models are available.",
  PROVIDER_INITIALIZATION_FAILED:
    "The selected provider could not be initialized.",
} as const satisfies Record<ModelRegistryErrorCode, string>;

describe("public package entrypoint", () => {
  it("exports the registry values and representative public types", () => {
    expect(PROVIDER_METADATA).toBeDefined();
    expect(MODEL_PROFILES).toBeDefined();
    expect(MODEL_METADATA).toBeDefined();
    expect(resolveModels).toBeTypeOf("function");
    expect(ModelRegistryError).toBeTypeOf("function");
    expect(isModelRegistryError).toBeTypeOf("function");

    expectTypeOf<CredentialSource>().toEqualTypeOf<"request" | "environment">();
    expectTypeOf<ModelSelectionSource>().toEqualTypeOf<
      "strategy" | "provider_override" | "model_override"
    >();
    expectTypeOf<ResolveModelsInput>().toBeObject();
    expectTypeOf<ResolveModelsOptions>().toBeObject();
    expectTypeOf<ProviderEnvironment>().toBeObject();
    expectTypeOf<ProviderMetadata>().toBeObject();
    expectTypeOf<ModelMetadata>().toBeObject();
    expectTypeOf<ModelProfileEntry>().toBeObject();
    expectTypeOf<ResolvedModelMetadata>().toBeObject();
    expectTypeOf<ResolvedModelCandidate>().toBeObject();
    expectTypeOf<ResolvedModels>().toBeObject();
    expectTypeOf<ModelStrategy>().toEqualTypeOf<
      "quality" | "balanced" | "fast"
    >();
    expectTypeOf<ResolveModelsInput>().toEqualTypeOf<
      Pick<
        AgentRunRequest,
        "strategy" | "credentials" | "providerOverride" | "modelOverride"
      >
    >();
    expectTypeOf<ProviderEnvironment>().toEqualTypeOf<
      Readonly<Partial<Record<ProviderEnvironmentVariable, string | undefined>>>
    >();
    expectTypeOf<ResolvedModelMetadata>().toEqualTypeOf<ExpectedResolvedModelMetadata>();
    expectTypeOf<ResolvedModels["candidates"]>().toEqualTypeOf<
      readonly [ResolvedModelCandidate, ...ResolvedModelCandidate[]]
    >();
    expectTypeOf(resolveModels)
      .parameter(0)
      .toEqualTypeOf<ResolveModelsInput>();
    expectTypeOf(resolveModels)
      .parameter(1)
      .toEqualTypeOf<ResolveModelsOptions | undefined>();
    expectTypeOf(resolveModels).returns.toEqualTypeOf<ResolvedModels>();
  });
});

describe("ModelRegistryError", () => {
  it.each(
    Object.entries(expectedMessages) as [ModelRegistryErrorCode, string][],
  )("uses a fixed safe message for %s", (code, message) => {
    const error = new ModelRegistryError(code);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ModelRegistryError");
    expect(error.code).toBe(code);
    expect(error.providerId).toBeUndefined();
    expect(error.message).toBe(message);
    expect(error).not.toHaveProperty("cause");
    expect(error.toJSON()).toEqual({
      name: "ModelRegistryError",
      code,
      message,
    });
    expect(isModelRegistryError(error)).toBe(true);
  });

  it("serializes a provider ID without exposing any other detail", () => {
    const error = new ModelRegistryError(
      "PROVIDER_INITIALIZATION_FAILED",
      "anthropic",
    );

    expect(error.providerId).toBe("anthropic");
    expect(error.toJSON()).toEqual({
      name: "ModelRegistryError",
      code: "PROVIDER_INITIALIZATION_FAILED",
      message: "The selected provider could not be initialized.",
      providerId: "anthropic",
    });
    expect(Object.keys(error.toJSON())).toEqual([
      "name",
      "code",
      "message",
      "providerId",
    ]);
  });

  it("does not classify plain lookalike errors as registry errors", () => {
    expect(
      isModelRegistryError({
        name: "ModelRegistryError",
        code: "INVALID_INPUT",
        message: expectedMessages.INVALID_INPUT,
      }),
    ).toBe(false);
    expect(isModelRegistryError(new Error("ordinary failure"))).toBe(false);
  });
});
