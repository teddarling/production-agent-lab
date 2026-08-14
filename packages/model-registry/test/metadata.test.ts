import { describe, expect, expectTypeOf, it } from "vitest";

import {
  MODEL_METADATA,
  MODEL_PROFILES,
  PROVIDER_METADATA,
  type ModelMetadata,
  type ModelProfileEntry,
  type ProviderMetadata,
} from "@repo/model-registry";
import type { ModelStrategy, ProviderId } from "@repo/contracts";

const expectedProfiles = {
  quality: [
    { providerId: "anthropic", modelId: "claude-opus-5" },
    { providerId: "openai", modelId: "gpt-5.6-sol" },
    { providerId: "google", modelId: "gemini-2.5-pro" },
    { providerId: "xai", modelId: "grok-4.5" },
    { providerId: "openrouter", modelId: "anthropic/claude-opus-5" },
  ],
  balanced: [
    { providerId: "openai", modelId: "gpt-5.6-terra" },
    { providerId: "anthropic", modelId: "claude-sonnet-5" },
    { providerId: "google", modelId: "gemini-3.6-flash" },
    { providerId: "xai", modelId: "grok-4.5" },
    { providerId: "openrouter", modelId: "openai/gpt-5.6-terra" },
  ],
  fast: [
    { providerId: "google", modelId: "gemini-3.5-flash-lite" },
    { providerId: "openai", modelId: "gpt-5.6-luna" },
    { providerId: "anthropic", modelId: "claude-haiku-4-5" },
    { providerId: "xai", modelId: "grok-4.5" },
    { providerId: "openrouter", modelId: "google/gemini-3.5-flash" },
  ],
} as const satisfies Readonly<
  Record<ModelStrategy, readonly [ModelProfileEntry, ...ModelProfileEntry[]]>
>;

describe("provider metadata", () => {
  it("publishes the exact supported provider catalog", () => {
    expect(PROVIDER_METADATA).toEqual({
      openai: {
        id: "openai",
        displayName: "OpenAI",
        environmentVariable: "OPENAI_API_KEY",
      },
      anthropic: {
        id: "anthropic",
        displayName: "Anthropic",
        environmentVariable: "ANTHROPIC_API_KEY",
      },
      google: {
        id: "google",
        displayName: "Google Gemini",
        environmentVariable: "GOOGLE_GENERATIVE_AI_API_KEY",
      },
      xai: {
        id: "xai",
        displayName: "xAI",
        environmentVariable: "XAI_API_KEY",
      },
      openrouter: {
        id: "openrouter",
        displayName: "OpenRouter",
        environmentVariable: "OPENROUTER_API_KEY",
      },
    });

    expectTypeOf(PROVIDER_METADATA).toMatchTypeOf<
      Readonly<Record<ProviderId, ProviderMetadata>>
    >();
  });
});

describe("model profiles and metadata", () => {
  it("publishes profiles in exact fallback order", () => {
    expect(MODEL_PROFILES).toEqual(expectedProfiles);
    expectTypeOf(MODEL_PROFILES).toMatchTypeOf<
      Readonly<
        Record<
          ModelStrategy,
          readonly [ModelProfileEntry, ...ModelProfileEntry[]]
        >
      >
    >();
  });

  it("contains no duplicate provider and model pair within a profile", () => {
    for (const entries of Object.values(MODEL_PROFILES)) {
      const keys = entries.map(
        ({ providerId, modelId }) => `${providerId}:${modelId}`,
      );

      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("has one catalog entry for every profile model with exact recommendations", () => {
    const expectedRecommendations = new Map<string, ModelStrategy[]>();

    for (const strategy of ["quality", "balanced", "fast"] as const) {
      for (const entry of expectedProfiles[strategy]) {
        const key = `${entry.providerId}:${entry.modelId}`;
        expectedRecommendations.set(key, [
          ...(expectedRecommendations.get(key) ?? []),
          strategy,
        ]);
      }
    }

    expect(MODEL_METADATA).toHaveLength(expectedRecommendations.size);

    const actualKeys = MODEL_METADATA.map(
      ({ providerId, modelId }) => `${providerId}:${modelId}`,
    );
    expect(new Set(actualKeys).size).toBe(actualKeys.length);

    for (const metadata of MODEL_METADATA) {
      const key = `${metadata.providerId}:${metadata.modelId}`;

      expect(metadata.displayName.trim().length).toBeGreaterThan(0);
      expect(metadata.recommendedStrategies).toEqual(
        expectedRecommendations.get(key),
      );
    }

    expect(new Set(actualKeys)).toEqual(
      new Set(expectedRecommendations.keys()),
    );
    expectTypeOf(MODEL_METADATA).toMatchTypeOf<readonly ModelMetadata[]>();
  });

  it("references catalog metadata from every profile entry", () => {
    for (const [strategy, entries] of Object.entries(MODEL_PROFILES) as [
      ModelStrategy,
      readonly ModelProfileEntry[],
    ][]) {
      for (const entry of entries) {
        const metadata = MODEL_METADATA.find(
          ({ providerId, modelId }) =>
            providerId === entry.providerId && modelId === entry.modelId,
        );

        expect(metadata).toBeDefined();
        expect(metadata?.recommendedStrategies).toContain(strategy);
      }
    }
  });
});
