/**
 * Single source of truth for workbench provider configuration: the provider
 * catalog, per-provider model options, strategy options, preset routing
 * chains, the UI selection type, and the pure mapping into the contract's
 * `AgentRunRequest` fields.
 *
 * The model lists are a curated demo catalog for the workbench UI — the
 * runtime lane owns real routing and model availability.
 *
 * Pure data and pure functions: no React, no IO, no Effect.
 */
import type { AgentRunRequest, ModelStrategy, ProviderId } from "@repo/contracts";

export interface ProviderOption {
  readonly id: ProviderId;
  readonly label: string;
}

export interface ModelOption {
  readonly id: string;
  readonly label: string;
}

/** A strategy radio option: the three contract presets plus the UI-only Custom mode. */
export type StrategyOptionId = ModelStrategy | "custom";

export interface StrategyOption {
  readonly id: StrategyOptionId;
  readonly label: string;
}

export type ChainSlotId = "primary" | "fallback1" | "fallback2";

export interface ChainSlot {
  readonly id: ChainSlotId;
  /** Visible row label. */
  readonly label: string;
  /** Accessible name for the row's provider select. */
  readonly providerSelectLabel: string;
  /** Accessible name for the row's model select. */
  readonly modelSelectLabel: string;
}

export interface ProviderModelRef {
  readonly provider: ProviderId;
  readonly model: string;
}

export type RoutingChain = Readonly<Record<ChainSlotId, ProviderModelRef>>;

/**
 * The workbench's routing selection. `custom` is a UI-only mode: the frozen
 * contract has no "custom" strategy, so a custom run is sent as
 * `CUSTOM_BASE_STRATEGY` plus the primary slot as the override pair.
 */
export type StrategySelection =
  | { readonly mode: "preset"; readonly strategy: ModelStrategy }
  | { readonly mode: "custom"; readonly chain: RoutingChain };

export type RunConfig = Pick<
  AgentRunRequest,
  "strategy" | "providerOverride" | "modelOverride"
>;

export const PROVIDERS: ReadonlyArray<ProviderOption> = [
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
  { id: "google", label: "Google" },
  { id: "xai", label: "xAI" },
  { id: "openrouter", label: "OpenRouter" },
];

export const MODELS: Readonly<Record<ProviderId, ReadonlyArray<ModelOption>>> = {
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
};

export const STRATEGY_OPTIONS: ReadonlyArray<StrategyOption> = [
  { id: "quality", label: "Quality" },
  { id: "balanced", label: "Balanced" },
  { id: "fast", label: "Fast" },
  { id: "custom", label: "Custom" },
];

export const STRATEGY_PRESETS: Readonly<Record<ModelStrategy, RoutingChain>> = {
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
};

export const CHAIN_SLOTS: ReadonlyArray<ChainSlot> = [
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
];

/** Base ModelStrategy sent with a Custom run (the contract has no "custom"). */
export const CUSTOM_BASE_STRATEGY: ModelStrategy = "balanced";

export const initialStrategySelection: StrategySelection = {
  mode: "preset",
  strategy: "balanced",
};

/** The id of the first model offered for a provider. */
export const defaultModelFor = (provider: ProviderId): string => {
  const first = MODELS[provider][0];
  if (first === undefined) {
    throw new Error(`No models configured for provider "${provider}".`);
  }
  return first.id;
};

/** The chain the UI renders, in either mode. */
export const resolveChain = (selection: StrategySelection): RoutingChain =>
  selection.mode === "preset"
    ? STRATEGY_PRESETS[selection.strategy]
    : selection.chain;

/**
 * Applies a strategy radio choice. Entering Custom seeds the editable chain
 * from the preset that was active; re-choosing Custom is a no-op.
 */
export const selectStrategyOption = (
  selection: StrategySelection,
  option: StrategyOptionId,
): StrategySelection => {
  if (option !== "custom") {
    return { mode: "preset", strategy: option };
  }
  return selection.mode === "custom"
    ? selection
    : { mode: "custom", chain: STRATEGY_PRESETS[selection.strategy] };
};

const withSlot = (
  selection: StrategySelection,
  slot: ChainSlotId,
  ref: ProviderModelRef,
): StrategySelection =>
  selection.mode === "custom"
    ? { mode: "custom", chain: { ...selection.chain, [slot]: ref } }
    : selection;

/** Changing a slot's provider resets that slot's model to the provider default. */
export const setSlotProvider = (
  selection: StrategySelection,
  slot: ChainSlotId,
  provider: ProviderId,
): StrategySelection =>
  withSlot(selection, slot, { provider, model: defaultModelFor(provider) });

export const setSlotModel = (
  selection: StrategySelection,
  slot: ChainSlotId,
  model: string,
): StrategySelection =>
  selection.mode === "custom"
    ? withSlot(selection, slot, {
        provider: selection.chain[slot].provider,
        model,
      })
    : selection;

/**
 * Maps the selection onto the contract fields of an `AgentRunRequest`.
 * Presets send the strategy alone; custom sends the base strategy plus the
 * primary slot as the single override pair the v0.1 contract carries.
 */
export const toRunConfig = (selection: StrategySelection): RunConfig =>
  selection.mode === "preset"
    ? { strategy: selection.strategy }
    : {
        strategy: CUSTOM_BASE_STRATEGY,
        providerOverride: selection.chain.primary.provider,
        modelOverride: selection.chain.primary.model,
      };
