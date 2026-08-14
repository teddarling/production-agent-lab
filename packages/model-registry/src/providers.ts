import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createXai } from "@ai-sdk/xai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";

import type { ProviderId } from "@repo/contracts";

export const createProviderModel = (
  providerId: ProviderId,
  modelId: string,
  apiKey: string,
): LanguageModel => {
  switch (providerId) {
    case "openai":
      return createOpenAI({ apiKey }).responses(modelId);
    case "anthropic":
      return createAnthropic({ apiKey }).messages(modelId);
    case "google":
      return createGoogleGenerativeAI({ apiKey }).languageModel(modelId);
    case "xai":
      return createXai({ apiKey }).responses(modelId);
    case "openrouter":
      return createOpenRouter({ apiKey, compatibility: "strict" }).chat(
        modelId,
      );
  }
};
