import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";

const sdk = vi.hoisted(() => {
  const models = {
    openai: new Map<string, object>(),
    anthropic: new Map<string, object>(),
    google: new Map<string, object>(),
    xai: new Map<string, object>(),
    openrouter: new Map<string, object>(),
  };
  const modelFor = (providerId: keyof typeof models, modelId: string) => {
    const model = { providerId, modelId, marker: "fake-language-model" };
    models[providerId].set(modelId, model);
    return model;
  };

  const openaiResponses = vi.fn((modelId: string) =>
    modelFor("openai", modelId),
  );
  const anthropicMessages = vi.fn((modelId: string) =>
    modelFor("anthropic", modelId),
  );
  const googleLanguageModel = vi.fn((modelId: string) =>
    modelFor("google", modelId),
  );
  const xaiResponses = vi.fn((modelId: string) => modelFor("xai", modelId));
  const openrouterChat = vi.fn((modelId: string) =>
    modelFor("openrouter", modelId),
  );

  return {
    models,
    openaiResponses,
    anthropicMessages,
    googleLanguageModel,
    xaiResponses,
    openrouterChat,
    createOpenAI: vi.fn(() => ({ responses: openaiResponses })),
    createAnthropic: vi.fn(() => ({ messages: anthropicMessages })),
    createGoogleGenerativeAI: vi.fn(() => ({
      languageModel: googleLanguageModel,
    })),
    createXai: vi.fn(() => ({ responses: xaiResponses })),
    createOpenRouter: vi.fn(() => ({ chat: openrouterChat })),
  };
});

vi.mock("@ai-sdk/openai", () => ({ createOpenAI: sdk.createOpenAI }));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: sdk.createAnthropic,
}));
vi.mock("@ai-sdk/google", () => ({
  createGoogleGenerativeAI: sdk.createGoogleGenerativeAI,
}));
vi.mock("@ai-sdk/xai", () => ({ createXai: sdk.createXai }));
vi.mock("@openrouter/ai-sdk-provider", () => ({
  createOpenRouter: sdk.createOpenRouter,
}));

import {
  MODEL_METADATA,
  PROVIDER_METADATA,
  isModelRegistryError,
  resolveModels,
  type ModelRegistryErrorCode,
  type ProviderEnvironment,
} from "@repo/model-registry";
import type { LanguageModel } from "ai";

const allEnvironmentCredentials = {
  OPENAI_API_KEY: "fake-env-openai-credential",
  ANTHROPIC_API_KEY: "fake-env-anthropic-credential",
  GOOGLE_GENERATIVE_AI_API_KEY: "fake-env-google-credential",
  XAI_API_KEY: "fake-env-xai-credential",
  OPENROUTER_API_KEY: "fake-env-openrouter-credential",
} satisfies ProviderEnvironment;

const expectRegistryError = async (
  operation: () => unknown,
  code: ModelRegistryErrorCode,
  providerId?: string,
) => {
  const error = await Promise.resolve()
    .then(operation)
    .catch((caught: unknown) => caught);

  expect(isModelRegistryError(error)).toBe(true);
  expect(error).toMatchObject({ code, ...(providerId ? { providerId } : {}) });

  return error;
};

describe("resolveModels provider construction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const models of Object.values(sdk.models)) models.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("constructs each quality candidate through its provider-specific API", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network access is forbidden in this test"));

    const resolved = await resolveModels(
      { strategy: "quality" },
      { environment: allEnvironmentCredentials },
    );

    expect(sdk.createAnthropic).toHaveBeenCalledWith({
      apiKey: "fake-env-anthropic-credential",
    });
    expect(sdk.anthropicMessages).toHaveBeenCalledWith("claude-opus-5");
    expect(sdk.createOpenAI).toHaveBeenCalledWith({
      apiKey: "fake-env-openai-credential",
    });
    expect(sdk.openaiResponses).toHaveBeenCalledWith("gpt-5.6-sol");
    expect(sdk.createGoogleGenerativeAI).toHaveBeenCalledWith({
      apiKey: "fake-env-google-credential",
    });
    expect(sdk.googleLanguageModel).toHaveBeenCalledWith("gemini-2.5-pro");
    expect(sdk.createXai).toHaveBeenCalledWith({
      apiKey: "fake-env-xai-credential",
    });
    expect(sdk.xaiResponses).toHaveBeenCalledWith("grok-4.5");
    expect(sdk.createOpenRouter).toHaveBeenCalledWith({
      apiKey: "fake-env-openrouter-credential",
      compatibility: "strict",
    });
    expect(sdk.openrouterChat).toHaveBeenCalledWith("anthropic/claude-opus-5");

    expect(resolved.candidates.map(({ providerId }) => providerId)).toEqual([
      "anthropic",
      "openai",
      "google",
      "xai",
      "openrouter",
    ]);
    for (const candidate of resolved.candidates) {
      expect(candidate.model).toBe(
        sdk.models[candidate.providerId].get(candidate.modelId),
      );
      expect(candidate.selectionSource).toBe("strategy");
      expect(candidate.credentialSource).toBe("environment");
      expectTypeOf(candidate.model).toMatchTypeOf<LanguageModel>();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("uses only available providers while preserving strategy order", async () => {
    const resolved = await resolveModels(
      { strategy: "quality" },
      {
        environment: {
          OPENAI_API_KEY: "fake-env-openai-credential",
          XAI_API_KEY: "fake-env-xai-credential",
        },
      },
    );

    expect(
      resolved.candidates.map(({ providerId, modelId }) => ({
        providerId,
        modelId,
      })),
    ).toEqual([
      { providerId: "openai", modelId: "gpt-5.6-sol" },
      { providerId: "xai", modelId: "grok-4.5" },
    ]);
  });

  it("treats blank environment credentials as unavailable", async () => {
    const resolved = await resolveModels(
      { strategy: "balanced" },
      {
        environment: {
          OPENAI_API_KEY: "   ",
          ANTHROPIC_API_KEY: "fake-env-anthropic-credential",
        },
      },
    );

    expect(resolved.candidates).toHaveLength(1);
    expect(resolved.candidates[0]).toMatchObject({
      providerId: "anthropic",
      modelId: "claude-sonnet-5",
      credentialSource: "environment",
    });
    expect(sdk.createOpenAI).not.toHaveBeenCalled();
  });

  it("uses ambient environment only when no environment option is supplied", async () => {
    vi.stubEnv("OPENAI_API_KEY", "fake-ambient-openai-credential");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");
    vi.stubEnv("XAI_API_KEY", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");

    const ambient = await resolveModels({ strategy: "balanced" });
    expect(ambient.candidates).toHaveLength(1);
    expect(sdk.createOpenAI).toHaveBeenCalledWith({
      apiKey: "fake-ambient-openai-credential",
    });

    vi.clearAllMocks();
    await expectRegistryError(
      () => resolveModels({ strategy: "balanced" }, { environment: {} }),
      "NO_AVAILABLE_MODELS",
    );
    expect(sdk.createOpenAI).not.toHaveBeenCalled();
  });
});

describe("resolveModels credentials and overrides", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("lets a request credential override only its matching environment key", async () => {
    const resolved = await resolveModels(
      {
        strategy: "quality",
        credentials: { openai: "fake-request-openai-credential" },
      },
      { environment: allEnvironmentCredentials },
    );

    expect(sdk.createOpenAI).toHaveBeenCalledWith({
      apiKey: "fake-request-openai-credential",
    });
    expect(sdk.createAnthropic).toHaveBeenCalledWith({
      apiKey: "fake-env-anthropic-credential",
    });
    expect(
      resolved.candidates.find(({ providerId }) => providerId === "openai"),
    ).toMatchObject({ credentialSource: "request" });
    expect(
      resolved.candidates.find(({ providerId }) => providerId === "anthropic"),
    ).toMatchObject({ credentialSource: "environment" });
  });

  it("rejects a blank request credential instead of falling back to environment", async () => {
    await expectRegistryError(
      () =>
        resolveModels(
          {
            strategy: "balanced",
            credentials: { openai: "   " },
          },
          { environment: allEnvironmentCredentials },
        ),
      "INVALID_CREDENTIAL",
      "openai",
    );
    expect(sdk.createOpenAI).not.toHaveBeenCalled();
  });

  it("throws NO_AVAILABLE_MODELS when an ordinary strategy has no credentials", async () => {
    await expectRegistryError(
      () => resolveModels({ strategy: "fast" }, { environment: {} }),
      "NO_AVAILABLE_MODELS",
    );
  });

  it("resolves one provider recommendation without fallback", async () => {
    const resolved = await resolveModels(
      { strategy: "fast", providerOverride: "anthropic" },
      { environment: allEnvironmentCredentials },
    );
    const catalogMetadata = MODEL_METADATA.find(
      ({ providerId, modelId }) =>
        providerId === "anthropic" && modelId === "claude-haiku-4-5",
    );

    expect(resolved.strategy).toBe("fast");
    expect(resolved.candidates).toHaveLength(1);
    expect(catalogMetadata).toBeDefined();
    expect(Object.keys(resolved).sort()).toEqual(["candidates", "strategy"]);
    expect(resolved.candidates[0]).toEqual({
      providerId: "anthropic",
      modelId: "claude-haiku-4-5",
      model: sdk.models.anthropic.get("claude-haiku-4-5"),
      providerMetadata: PROVIDER_METADATA.anthropic,
      selectionSource: "provider_override",
      credentialSource: "environment",
      modelMetadata: {
        ...catalogMetadata,
        source: "catalog",
      },
    });
    expect(sdk.createAnthropic).toHaveBeenCalledWith({
      apiKey: "fake-env-anthropic-credential",
    });
    expect(sdk.anthropicMessages).toHaveBeenCalledWith("claude-haiku-4-5");
    expect(sdk.createOpenAI).not.toHaveBeenCalled();
    expect(sdk.createGoogleGenerativeAI).not.toHaveBeenCalled();
    expect(sdk.createXai).not.toHaveBeenCalled();
    expect(sdk.createOpenRouter).not.toHaveBeenCalled();
  });

  it("requires a credential for an explicitly selected provider", async () => {
    await expectRegistryError(
      () =>
        resolveModels(
          { strategy: "fast", providerOverride: "anthropic" },
          {
            environment: {
              OPENAI_API_KEY: "fake-env-openai-credential",
            },
          },
        ),
      "MISSING_CREDENTIAL",
      "anthropic",
    );
    expect(sdk.createOpenAI).not.toHaveBeenCalled();
  });

  it("accepts a trimmed arbitrary model ID for a provider override", async () => {
    const resolved = await resolveModels(
      {
        strategy: "balanced",
        providerOverride: "openai",
        modelOverride: "  experimental-model-v1  ",
      },
      { environment: allEnvironmentCredentials },
    );

    expect(resolved.candidates).toHaveLength(1);
    expect(Object.keys(resolved).sort()).toEqual(["candidates", "strategy"]);
    expect(resolved.candidates[0]).toEqual({
      providerId: "openai",
      modelId: "experimental-model-v1",
      model: sdk.models.openai.get("experimental-model-v1"),
      providerMetadata: PROVIDER_METADATA.openai,
      credentialSource: "environment",
      selectionSource: "model_override",
      modelMetadata: {
        providerId: "openai",
        modelId: "experimental-model-v1",
        displayName: "experimental-model-v1",
        recommendedStrategies: [],
        source: "override",
      },
    });
    expect(sdk.openaiResponses).toHaveBeenCalledWith("experimental-model-v1");
  });

  it("treats a known catalog model as override metadata when explicitly selected", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network access is forbidden in this test"));

    const resolved = await resolveModels(
      {
        strategy: "balanced",
        providerOverride: "openai",
        modelOverride: "gpt-5.6-terra",
      },
      { environment: allEnvironmentCredentials },
    );

    expect(resolved.candidates).toHaveLength(1);
    expect(resolved.candidates[0]).toMatchObject({
      providerId: "openai",
      modelId: "gpt-5.6-terra",
      selectionSource: "model_override",
      modelMetadata: {
        providerId: "openai",
        modelId: "gpt-5.6-terra",
        displayName: "gpt-5.6-terra",
        recommendedStrategies: [],
        source: "override",
      },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not reuse a request credential in a subsequent call", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network access is forbidden in this test"));

    await resolveModels(
      {
        strategy: "balanced",
        providerOverride: "openai",
        credentials: { openai: "fake-first-call-request-credential" },
      },
      { environment: {} },
    );
    const second = await resolveModels(
      { strategy: "balanced", providerOverride: "openai" },
      {
        environment: {
          OPENAI_API_KEY: "fake-second-call-environment-credential",
        },
      },
    );

    expect(sdk.createOpenAI).toHaveBeenNthCalledWith(1, {
      apiKey: "fake-first-call-request-credential",
    });
    expect(sdk.createOpenAI).toHaveBeenNthCalledWith(2, {
      apiKey: "fake-second-call-environment-credential",
    });
    expect(second.candidates[0]?.credentialSource).toBe("environment");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects a model override without a provider override", async () => {
    await expectRegistryError(
      () =>
        resolveModels(
          { strategy: "balanced", modelOverride: "experimental-model-v1" },
          { environment: allEnvironmentCredentials },
        ),
      "INVALID_INPUT",
    );
  });
});

describe("provider initialization failures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a fixed typed error without logging or leaking provider details", async () => {
    const secret = "fake-request-secret-never-expose";
    const rawMessage = `SDK setup failed using ${secret}`;
    sdk.createAnthropic.mockImplementationOnce(() => {
      throw new Error(rawMessage);
    });
    const consoleSpies = [
      vi.spyOn(console, "debug").mockImplementation(() => undefined),
      vi.spyOn(console, "info").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
      vi.spyOn(console, "log").mockImplementation(() => undefined),
    ];
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network access is forbidden in this test"));

    const error = await expectRegistryError(
      () =>
        resolveModels(
          {
            strategy: "quality",
            providerOverride: "anthropic",
            credentials: { anthropic: secret },
          },
          { environment: {} },
        ),
      "PROVIDER_INITIALIZATION_FAILED",
      "anthropic",
    );

    expect(error).not.toHaveProperty("cause");
    expect(JSON.stringify(error)).not.toContain(secret);
    expect(JSON.stringify(error)).not.toContain(rawMessage);
    expect(String(error)).not.toContain(secret);
    expect(String(error)).not.toContain(rawMessage);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
