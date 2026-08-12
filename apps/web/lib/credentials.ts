/**
 * BYOK credential state for the workbench settings drawer.
 *
 * Pure data and pure functions — no React, no IO, no persistence. The values
 * live in React memory only; this module's single outward-facing conversion
 * (`toProviderCredentials`) is the one place they are shaped into the frozen
 * contract's `ProviderCredentials` for a single request.
 */
import type { ProviderCredentials, ProviderId } from "@repo/contracts";

import { PROVIDERS } from "@/lib/provider-config";

/** Raw drawer form state: every provider always has a string (possibly ""). */
export type CredentialsState = Readonly<Record<ProviderId, string>>;

export interface CredentialField {
  readonly provider: ProviderId;
  /** Input element id, `workbench-key-<provider>`. */
  readonly inputId: string;
  /** Visible label / accessible name, `<Provider label> API key`. */
  readonly label: string;
  readonly placeholder: string;
  /** Accessible name of the toggle while masked, `Show <label>`. */
  readonly revealLabel: string;
  /** Accessible name of the toggle while revealed, `Hide <label>`. */
  readonly concealLabel: string;
}

/** Recognisable key prefixes, shown as placeholders only. */
const KEY_PLACEHOLDERS: Readonly<Record<ProviderId, string>> = {
  openai: "sk-…",
  anthropic: "sk-ant-…",
  google: "AIza…",
  xai: "xai-…",
  openrouter: "sk-or-…",
};

export const CREDENTIAL_FIELDS: ReadonlyArray<CredentialField> = PROVIDERS.map(
  (provider) => {
    const label = `${provider.label} API key`;
    return {
      provider: provider.id,
      inputId: `workbench-key-${provider.id}`,
      label,
      placeholder: KEY_PLACEHOLDERS[provider.id],
      revealLabel: `Show ${label}`,
      concealLabel: `Hide ${label}`,
    };
  },
);

export const emptyCredentials: CredentialsState = Object.fromEntries(
  PROVIDERS.map((provider) => [provider.id, ""]),
) as CredentialsState;

export const setCredential = (
  state: CredentialsState,
  provider: ProviderId,
  value: string,
): CredentialsState => ({ ...state, [provider]: value });

const isConfigured = (value: string): boolean => value.trim() !== "";

export const configuredCount = (state: CredentialsState): number =>
  Object.values(state).filter(isConfigured).length;

/**
 * Maps the form state onto the contract type, trimming values and dropping
 * blank ones. Returns `undefined` when nothing is configured so the caller can
 * omit the `credentials` property entirely.
 */
export const toProviderCredentials = (
  state: CredentialsState,
): ProviderCredentials | undefined => {
  const entries = Object.entries(state).filter(([, value]) =>
    isConfigured(value),
  );

  return entries.length === 0
    ? undefined
    : (Object.fromEntries(
        entries.map(([provider, value]) => [provider, value.trim()]),
      ) as ProviderCredentials);
};
