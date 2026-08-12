import type { ProviderId } from "@repo/contracts";

export type ModelRegistryErrorCode =
  | "INVALID_INPUT"
  | "INVALID_CREDENTIAL"
  | "MISSING_CREDENTIAL"
  | "NO_AVAILABLE_MODELS"
  | "PROVIDER_INITIALIZATION_FAILED";

const ERROR_MESSAGES = {
  INVALID_INPUT: "Model registry input is invalid.",
  INVALID_CREDENTIAL: "A request credential is invalid.",
  MISSING_CREDENTIAL: "The selected provider is not configured.",
  NO_AVAILABLE_MODELS: "No configured models are available.",
  PROVIDER_INITIALIZATION_FAILED:
    "The selected provider could not be initialized.",
} as const satisfies Record<ModelRegistryErrorCode, string>;

export interface SerializedModelRegistryError {
  readonly name: "ModelRegistryError";
  readonly code: ModelRegistryErrorCode;
  readonly message: string;
  readonly providerId?: ProviderId;
}

export class ModelRegistryError extends Error {
  readonly code: ModelRegistryErrorCode;
  readonly providerId?: ProviderId;

  constructor(code: ModelRegistryErrorCode, providerId?: ProviderId) {
    super(ERROR_MESSAGES[code]);
    this.name = "ModelRegistryError";
    this.code = code;
    this.providerId = providerId;
  }

  toJSON(): SerializedModelRegistryError {
    return {
      name: "ModelRegistryError",
      code: this.code,
      message: this.message,
      ...(this.providerId === undefined ? {} : { providerId: this.providerId }),
    };
  }
}

export const isModelRegistryError = (
  error: unknown,
): error is ModelRegistryError => error instanceof ModelRegistryError;
