import type { ModelStrategy, ProviderId } from "@repo/contracts";

import type {
  ModelMetadata,
  ModelProfileEntry,
  ProviderMetadata,
} from "./types.js";

export const PROVIDER_METADATA = {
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
} as const satisfies Readonly<Record<ProviderId, ProviderMetadata>>;

export const MODEL_PROFILES = {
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

export const MODEL_METADATA = [
  {
    providerId: "anthropic",
    modelId: "claude-opus-5",
    displayName: "Claude Opus 5",
    recommendedStrategies: ["quality"],
  },
  {
    providerId: "openai",
    modelId: "gpt-5.6-sol",
    displayName: "GPT-5.6 Sol",
    recommendedStrategies: ["quality"],
  },
  {
    providerId: "google",
    modelId: "gemini-2.5-pro",
    displayName: "Gemini 2.5 Pro",
    recommendedStrategies: ["quality"],
  },
  {
    providerId: "xai",
    modelId: "grok-4.5",
    displayName: "Grok 4.5",
    recommendedStrategies: ["quality", "balanced", "fast"],
  },
  {
    providerId: "openrouter",
    modelId: "anthropic/claude-opus-5",
    displayName: "Claude Opus 5 (OpenRouter)",
    recommendedStrategies: ["quality"],
  },
  {
    providerId: "openai",
    modelId: "gpt-5.6-terra",
    displayName: "GPT-5.6 Terra",
    recommendedStrategies: ["balanced"],
  },
  {
    providerId: "anthropic",
    modelId: "claude-sonnet-5",
    displayName: "Claude Sonnet 5",
    recommendedStrategies: ["balanced"],
  },
  {
    providerId: "google",
    modelId: "gemini-3.6-flash",
    displayName: "Gemini 3.6 Flash",
    recommendedStrategies: ["balanced"],
  },
  {
    providerId: "openrouter",
    modelId: "openai/gpt-5.6-terra",
    displayName: "GPT-5.6 Terra (OpenRouter)",
    recommendedStrategies: ["balanced"],
  },
  {
    providerId: "google",
    modelId: "gemini-3.5-flash-lite",
    displayName: "Gemini 3.5 Flash Lite",
    recommendedStrategies: ["fast"],
  },
  {
    providerId: "openai",
    modelId: "gpt-5.6-luna",
    displayName: "GPT-5.6 Luna",
    recommendedStrategies: ["fast"],
  },
  {
    providerId: "anthropic",
    modelId: "claude-haiku-4-5",
    displayName: "Claude Haiku 4.5",
    recommendedStrategies: ["fast"],
  },
  {
    providerId: "openrouter",
    modelId: "google/gemini-3.5-flash",
    displayName: "Gemini 3.5 Flash (OpenRouter)",
    recommendedStrategies: ["fast"],
  },
] as const satisfies readonly ModelMetadata[];
