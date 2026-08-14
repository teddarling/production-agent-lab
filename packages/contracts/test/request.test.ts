import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AgentRunRequestSchema,
  MODEL_STRATEGIES,
  ModelStrategySchema,
  PROVIDER_IDS,
  ProviderCredentialsSchema,
  ProviderIdSchema,
  type AgentRunRequest,
  type ModelStrategy,
  type ProviderCredentials,
  type ProviderId,
} from "../src/index.js";

describe("provider and strategy vocabulary", () => {
  it("exposes the complete provider vocabulary", () => {
    expect(PROVIDER_IDS).toEqual([
      "openai",
      "anthropic",
      "google",
      "xai",
      "openrouter",
    ]);

    for (const provider of PROVIDER_IDS) {
      expect(ProviderIdSchema.safeParse(provider).success).toBe(true);
    }

    expect(ProviderIdSchema.safeParse("unknown-provider").success).toBe(false);
    expectTypeOf<ProviderId>().toEqualTypeOf<(typeof PROVIDER_IDS)[number]>();
  });

  it("exposes the complete model strategy vocabulary", () => {
    expect(MODEL_STRATEGIES).toEqual(["quality", "balanced", "fast"]);

    for (const strategy of MODEL_STRATEGIES) {
      expect(ModelStrategySchema.safeParse(strategy).success).toBe(true);
    }

    expect(ModelStrategySchema.safeParse("custom").success).toBe(false);
    expectTypeOf<ModelStrategy>().toEqualTypeOf<
      (typeof MODEL_STRATEGIES)[number]
    >();
  });
});

describe("ProviderCredentialsSchema", () => {
  it("accepts optional credentials without imposing vendor prefix formats", () => {
    const credentials = ProviderCredentialsSchema.parse({
      openai: "  test-openai-credential  ",
      anthropic: "test-anthropic-credential",
      google: "test-google-credential",
      xai: "test-xai-credential",
      openrouter: "test-openrouter-credential",
    });

    expect(credentials.openai).toBe("test-openai-credential");
    expectTypeOf(credentials).toEqualTypeOf<ProviderCredentials>();
  });

  it.each([[""], ["   "]])("rejects an empty supplied credential", (openai) => {
    expect(ProviderCredentialsSchema.safeParse({ openai }).success).toBe(false);
  });

  it("rejects unknown credential fields", () => {
    expect(
      ProviderCredentialsSchema.safeParse({
        openai: "test-openai-credential",
        unsupported: "test-unsupported-credential",
      }).success,
    ).toBe(false);
  });
});

describe("AgentRunRequestSchema", () => {
  it("accepts a minimal request and infers its public type", () => {
    const request = AgentRunRequestSchema.parse({
      brief: "  Design a safe lead follow-up workflow.  ",
      strategy: "balanced",
    });

    expect(request).toEqual({
      brief: "Design a safe lead follow-up workflow.",
      strategy: "balanced",
    });
    expectTypeOf(request).toEqualTypeOf<AgentRunRequest>();
  });

  it("accepts an explicit provider and model override together", () => {
    expect(
      AgentRunRequestSchema.safeParse({
        brief: "Design an architecture.",
        strategy: "quality",
        providerOverride: "anthropic",
        modelOverride: "  test-model  ",
        credentials: { anthropic: "test-anthropic-credential" },
      }).success,
    ).toBe(true);
  });

  it.each([
    { brief: "", strategy: "fast" },
    { brief: "   ", strategy: "fast" },
    { brief: "x".repeat(20_001), strategy: "fast" },
    { brief: "Valid brief", strategy: "custom" },
    { brief: "Valid brief" },
    {
      brief: "Valid brief",
      strategy: "fast",
      modelOverride: "test-model",
    },
    {
      brief: "Valid brief",
      strategy: "fast",
      providerOverride: "openai",
      modelOverride: "   ",
    },
  ])("rejects an invalid request: %#", (request) => {
    expect(AgentRunRequestSchema.safeParse(request).success).toBe(false);
  });

  it("accepts the maximum brief length after trimming", () => {
    const brief = "x".repeat(20_000);

    expect(
      AgentRunRequestSchema.safeParse({ brief: ` ${brief} `, strategy: "fast" })
        .success,
    ).toBe(true);
  });

  it("rejects unknown request fields", () => {
    expect(
      AgentRunRequestSchema.safeParse({
        brief: "Design an architecture.",
        strategy: "balanced",
        persistCredentials: true,
      }).success,
    ).toBe(false);
  });
});
