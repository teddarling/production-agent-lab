import type { ModelStrategy, ProviderId } from "@repo/contracts";
import { AgentRunRequestSchema } from "@repo/contracts";
import { describe, expect, it } from "vitest";

import {
  CHAIN_SLOTS,
  CUSTOM_BASE_STRATEGY,
  MODELS,
  PROVIDERS,
  STRATEGY_OPTIONS,
  STRATEGY_PRESETS,
  defaultModelFor,
  initialStrategySelection,
  resolveChain,
  selectStrategyOption,
  setSlotModel,
  setSlotProvider,
  toRunConfig,
} from "@/lib/provider-config";
import type {
  ChainSlotId,
  RoutingChain,
  StrategySelection,
} from "@/lib/provider-config";

/**
 * Milestone C — AC1–AC4: the typed provider configuration module.
 *
 * This file is the single place where the provider catalog, strategy options,
 * and preset chains are pinned verbatim. The page tests import from
 * `@/lib/provider-config` rather than duplicating ids and labels.
 */

const PRESET_STRATEGIES: readonly ModelStrategy[] = [
  "quality",
  "balanced",
  "fast",
];

const SLOT_IDS: readonly ChainSlotId[] = ["primary", "fallback1", "fallback2"];

const snapshot = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

type CustomSelection = Extract<StrategySelection, { mode: "custom" }>;

const customSelection = (chain: RoutingChain): CustomSelection => ({
  mode: "custom",
  chain,
});

describe("AC1: provider catalog", () => {
  it("AC1: PROVIDERS lists the five providers in order with their labels", () => {
    expect(PROVIDERS.map((provider) => provider.id)).toEqual([
      "openai",
      "anthropic",
      "google",
      "xai",
      "openrouter",
    ]);
    expect(
      PROVIDERS.map((provider) => ({
        id: provider.id,
        label: provider.label,
      })),
    ).toEqual([
      { id: "openai", label: "OpenAI" },
      { id: "anthropic", label: "Anthropic" },
      { id: "google", label: "Google" },
      { id: "xai", label: "xAI" },
      { id: "openrouter", label: "OpenRouter" },
    ]);
  });

  it("AC1: MODELS pins the exact per-provider model catalog", () => {
    expect(MODELS).toEqual({
      openai: [
        { id: "gpt-5.1", label: "GPT-5.1" },
        { id: "gpt-5.1-mini", label: "GPT-5.1 Mini" },
        { id: "gpt-4.1", label: "GPT-4.1" },
      ],
      anthropic: [
        { id: "claude-opus-4-5", label: "Claude Opus 4.5" },
        { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5" },
        { id: "claude-haiku-4-5", label: "Claude Haiku 4.5" },
      ],
      google: [
        { id: "gemini-3-pro", label: "Gemini 3 Pro" },
        { id: "gemini-3-flash", label: "Gemini 3 Flash" },
        { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      ],
      xai: [
        { id: "grok-4", label: "Grok 4" },
        { id: "grok-4-fast", label: "Grok 4 Fast" },
        { id: "grok-3-mini", label: "Grok 3 Mini" },
      ],
      openrouter: [
        {
          id: "anthropic/claude-sonnet-4.5",
          label: "Claude Sonnet 4.5 (OpenRouter)",
        },
        { id: "openai/gpt-5.1", label: "GPT-5.1 (OpenRouter)" },
        { id: "meta-llama/llama-4-maverick", label: "Llama 4 Maverick" },
      ],
    });
  });

  it("AC1: every provider has at least two models with unique ids", () => {
    for (const provider of PROVIDERS) {
      const models = MODELS[provider.id];
      expect(models.length).toBeGreaterThanOrEqual(2);

      const ids = models.map((model) => model.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("AC1: defaultModelFor returns the first model id of each provider", () => {
    for (const provider of PROVIDERS) {
      expect(defaultModelFor(provider.id)).toBe(MODELS[provider.id][0]?.id);
    }
  });
});

describe("AC2: strategy options and presets", () => {
  it("AC2: STRATEGY_OPTIONS pins quality/balanced/fast/custom in order", () => {
    expect(
      STRATEGY_OPTIONS.map((option) => ({
        id: option.id,
        label: option.label,
      })),
    ).toEqual([
      { id: "quality", label: "Quality" },
      { id: "balanced", label: "Balanced" },
      { id: "fast", label: "Fast" },
      { id: "custom", label: "Custom" },
    ]);
  });

  it("AC2: CHAIN_SLOTS pins the three routing rows and their accessible names", () => {
    expect([...CHAIN_SLOTS]).toEqual([
      {
        id: "primary",
        label: "Primary",
        providerSelectLabel: "Primary provider",
        modelSelectLabel: "Primary model",
      },
      {
        id: "fallback1",
        label: "Fallback 1",
        providerSelectLabel: "Fallback 1 provider",
        modelSelectLabel: "Fallback 1 model",
      },
      {
        id: "fallback2",
        label: "Fallback 2",
        providerSelectLabel: "Fallback 2 provider",
        modelSelectLabel: "Fallback 2 model",
      },
    ]);
  });

  it("AC2: STRATEGY_PRESETS pins the three routing chains", () => {
    expect(STRATEGY_PRESETS).toEqual({
      quality: {
        primary: { provider: "anthropic", model: "claude-opus-4-5" },
        fallback1: { provider: "openai", model: "gpt-5.1" },
        fallback2: { provider: "google", model: "gemini-3-pro" },
      },
      balanced: {
        primary: { provider: "anthropic", model: "claude-sonnet-4-5" },
        fallback1: { provider: "openai", model: "gpt-5.1-mini" },
        fallback2: { provider: "google", model: "gemini-3-flash" },
      },
      fast: {
        primary: { provider: "google", model: "gemini-3-flash" },
        fallback1: { provider: "anthropic", model: "claude-haiku-4-5" },
        fallback2: { provider: "xai", model: "grok-4-fast" },
      },
    });
  });

  it("AC2: every preset slot references a known provider and one of its models", () => {
    const providerIds = new Set<ProviderId>(
      PROVIDERS.map((provider) => provider.id),
    );

    for (const strategy of PRESET_STRATEGIES) {
      for (const slotId of SLOT_IDS) {
        const ref = STRATEGY_PRESETS[strategy][slotId];
        expect(providerIds.has(ref.provider)).toBe(true);
        expect(MODELS[ref.provider].map((model) => model.id)).toContain(
          ref.model,
        );
      }
    }
  });

  it("AC2: CUSTOM_BASE_STRATEGY and initialStrategySelection are pinned", () => {
    expect(CUSTOM_BASE_STRATEGY).toBe("balanced");
    expect(initialStrategySelection).toEqual({
      mode: "preset",
      strategy: "balanced",
    });
  });
});

describe("AC3: selection transitions", () => {
  it("AC3: selecting a preset from a preset returns that preset", () => {
    for (const strategy of PRESET_STRATEGIES) {
      expect(
        selectStrategyOption({ mode: "preset", strategy: "balanced" }, strategy),
      ).toEqual({ mode: "preset", strategy });
    }
  });

  it("AC3: selecting a preset from custom mode returns that preset", () => {
    const selection = customSelection(STRATEGY_PRESETS.quality);

    expect(selectStrategyOption(selection, "fast")).toEqual({
      mode: "preset",
      strategy: "fast",
    });
  });

  it("AC3: selecting custom from a preset seeds the chain from that preset", () => {
    for (const strategy of PRESET_STRATEGIES) {
      const next = selectStrategyOption({ mode: "preset", strategy }, "custom");

      expect(next.mode).toBe("custom");
      expect(resolveChain(next)).toEqual(STRATEGY_PRESETS[strategy]);
    }
  });

  it("AC3: selecting custom while already custom preserves the edited chain", () => {
    const edited = setSlotProvider(
      customSelection(STRATEGY_PRESETS.balanced),
      "primary",
      "xai",
    );

    expect(selectStrategyOption(edited, "custom")).toEqual(edited);
  });

  it("AC3: setSlotProvider resets that slot's model and leaves other slots alone", () => {
    const selection = customSelection(STRATEGY_PRESETS.balanced);

    const next = setSlotProvider(selection, "primary", "openai");

    expect(resolveChain(next)).toEqual({
      primary: { provider: "openai", model: defaultModelFor("openai") },
      fallback1: STRATEGY_PRESETS.balanced.fallback1,
      fallback2: STRATEGY_PRESETS.balanced.fallback2,
    });
  });

  it("AC3: setSlotModel replaces only that slot's model", () => {
    const selection = customSelection(STRATEGY_PRESETS.fast);

    const next = setSlotModel(selection, "fallback2", "grok-3-mini");

    expect(resolveChain(next)).toEqual({
      primary: STRATEGY_PRESETS.fast.primary,
      fallback1: STRATEGY_PRESETS.fast.fallback1,
      fallback2: { provider: "xai", model: "grok-3-mini" },
    });
  });

  it("AC3: slot edits are no-ops in preset mode", () => {
    const selection: StrategySelection = {
      mode: "preset",
      strategy: "quality",
    };

    expect(setSlotProvider(selection, "primary", "openai")).toEqual(selection);
    expect(setSlotModel(selection, "primary", "gpt-4.1")).toEqual(selection);
  });

  it("AC3: resolveChain returns the preset chain in preset mode and the custom chain in custom mode", () => {
    for (const strategy of PRESET_STRATEGIES) {
      expect(resolveChain({ mode: "preset", strategy })).toEqual(
        STRATEGY_PRESETS[strategy],
      );
    }

    const custom = customSelection(STRATEGY_PRESETS.quality);
    expect(resolveChain(custom)).toEqual(STRATEGY_PRESETS.quality);
  });

  it("AC3: no transition mutates its input selection", () => {
    const preset: StrategySelection = { mode: "preset", strategy: "quality" };
    const presetBefore = snapshot(preset);

    selectStrategyOption(preset, "custom");
    setSlotProvider(preset, "primary", "openai");
    setSlotModel(preset, "primary", "gpt-4.1");

    expect(preset).toEqual(presetBefore);

    const custom = customSelection(STRATEGY_PRESETS.balanced);
    const customBefore = snapshot(custom);

    selectStrategyOption(custom, "fast");
    setSlotProvider(custom, "fallback1", "xai");
    setSlotModel(custom, "fallback2", "gemini-3-pro");

    expect(custom).toEqual(customBefore);
    expect(STRATEGY_PRESETS.balanced).toEqual(customBefore.chain);
  });
});

describe("AC4: run-config mapping", () => {
  it("AC4: a preset selection maps to the strategy alone, with no override keys", () => {
    for (const strategy of PRESET_STRATEGIES) {
      const config = toRunConfig({ mode: "preset", strategy });

      expect(JSON.parse(JSON.stringify(config))).toEqual({ strategy });
    }
  });

  it("AC4: a custom selection maps to the base strategy plus the primary slot", () => {
    const selection = setSlotModel(
      setSlotProvider(customSelection(STRATEGY_PRESETS.balanced), "primary", "xai"),
      "primary",
      "grok-4-fast",
    );

    expect(JSON.parse(JSON.stringify(toRunConfig(selection)))).toEqual({
      strategy: "balanced",
      providerOverride: "xai",
      modelOverride: "grok-4-fast",
    });
  });

  it("AC4: the custom mapping always mirrors the primary slot", () => {
    const selection = customSelection(STRATEGY_PRESETS.quality);
    const config = toRunConfig(selection);

    expect(config.strategy).toBe(CUSTOM_BASE_STRATEGY);
    expect(config.providerOverride).toBe(
      STRATEGY_PRESETS.quality.primary.provider,
    );
    expect(config.modelOverride).toBe(STRATEGY_PRESETS.quality.primary.model);
  });

  it("AC4: both shapes parse as an AgentRunRequest alongside a brief", () => {
    const selections: readonly StrategySelection[] = [
      { mode: "preset", strategy: "quality" },
      { mode: "preset", strategy: "balanced" },
      { mode: "preset", strategy: "fast" },
      customSelection(STRATEGY_PRESETS.fast),
    ];

    for (const selection of selections) {
      const parsed = AgentRunRequestSchema.safeParse({
        brief: "x",
        ...toRunConfig(selection),
      });
      expect(parsed.success).toBe(true);
    }
  });
});
