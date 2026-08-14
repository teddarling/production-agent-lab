import { ProviderCredentialsSchema } from "@repo/contracts";
import { describe, expect, it } from "vitest";

import {
  CREDENTIAL_FIELDS,
  configuredCount,
  emptyCredentials,
  setCredential,
  toProviderCredentials,
} from "@/lib/credentials";
import type { CredentialsState } from "@/lib/credentials";
import { PROVIDERS } from "@/lib/provider-config";

/**
 * Milestone D — AC2–AC4: the pure credentials module.
 *
 * Pure unit tests, no DOM. The exact field descriptors are pinned here; the
 * drawer and page tests derive their queries from `CREDENTIAL_FIELDS`.
 */

const EXPECTED_FIELDS = [
  {
    provider: "openai",
    inputId: "workbench-key-openai",
    label: "OpenAI API key",
    placeholder: "sk-…",
    revealLabel: "Show OpenAI API key",
    concealLabel: "Hide OpenAI API key",
  },
  {
    provider: "anthropic",
    inputId: "workbench-key-anthropic",
    label: "Anthropic API key",
    placeholder: "sk-ant-…",
    revealLabel: "Show Anthropic API key",
    concealLabel: "Hide Anthropic API key",
  },
  {
    provider: "google",
    inputId: "workbench-key-google",
    label: "Google API key",
    placeholder: "AIza…",
    revealLabel: "Show Google API key",
    concealLabel: "Hide Google API key",
  },
  {
    provider: "xai",
    inputId: "workbench-key-xai",
    label: "xAI API key",
    placeholder: "xai-…",
    revealLabel: "Show xAI API key",
    concealLabel: "Hide xAI API key",
  },
  {
    provider: "openrouter",
    inputId: "workbench-key-openrouter",
    label: "OpenRouter API key",
    placeholder: "sk-or-…",
    revealLabel: "Show OpenRouter API key",
    concealLabel: "Hide OpenRouter API key",
  },
] as const;

describe("AC2: CREDENTIAL_FIELDS", () => {
  it("AC2: has five entries ordered exactly like PROVIDERS", () => {
    expect(CREDENTIAL_FIELDS).toHaveLength(5);
    expect(CREDENTIAL_FIELDS.map((field) => field.provider)).toEqual(
      PROVIDERS.map((provider) => provider.id),
    );
  });

  it("AC2: pins every field descriptor verbatim", () => {
    expect(
      CREDENTIAL_FIELDS.map((field) => ({
        provider: field.provider,
        inputId: field.inputId,
        label: field.label,
        placeholder: field.placeholder,
        revealLabel: field.revealLabel,
        concealLabel: field.concealLabel,
      })),
    ).toEqual([...EXPECTED_FIELDS]);
  });

  it("AC2: the anthropic entry matches the spec's worked example", () => {
    const anthropic = CREDENTIAL_FIELDS.find(
      (field) => field.provider === "anthropic",
    );

    expect(anthropic).toBeDefined();
    expect(anthropic?.inputId).toBe("workbench-key-anthropic");
    expect(anthropic?.label).toBe("Anthropic API key");
    expect(anthropic?.placeholder).toBe("sk-ant-…");
    expect(anthropic?.revealLabel).toBe("Show Anthropic API key");
    expect(anthropic?.concealLabel).toBe("Hide Anthropic API key");
  });

  it("AC2: placeholders use the single-character U+2026 ellipsis", () => {
    for (const field of CREDENTIAL_FIELDS) {
      expect(field.placeholder).toContain("…");
      expect(field.placeholder).not.toContain("...");
    }
  });
});

describe("AC3: credentials state helpers", () => {
  it("AC3: emptyCredentials maps all five providers to the empty string", () => {
    expect(emptyCredentials).toEqual({
      openai: "",
      anthropic: "",
      google: "",
      xai: "",
      openrouter: "",
    });
  });

  it("AC3: setCredential returns a new object with only that provider changed", () => {
    const next = setCredential(emptyCredentials, "google", "g-key");

    expect(next).not.toBe(emptyCredentials);
    expect(next).toEqual({
      openai: "",
      anthropic: "",
      google: "g-key",
      xai: "",
      openrouter: "",
    });
  });

  it("AC3: setCredential does not mutate its input", () => {
    const before: CredentialsState = { ...emptyCredentials, openai: "sk-a" };

    setCredential(before, "openai", "sk-b");
    setCredential(before, "xai", "xai-1");

    expect(before).toEqual({
      openai: "sk-a",
      anthropic: "",
      google: "",
      xai: "",
      openrouter: "",
    });
    expect(emptyCredentials.openai).toBe("");
  });

  it("AC3: configuredCount is 0 for emptyCredentials", () => {
    expect(configuredCount(emptyCredentials)).toBe(0);
  });

  it("AC3: configuredCount does not count a whitespace-only value", () => {
    expect(
      configuredCount(setCredential(emptyCredentials, "openai", "   ")),
    ).toBe(0);
  });

  it("AC3: configuredCount counts each provider with a non-blank value once", () => {
    const one = setCredential(emptyCredentials, "openai", "sk-a");
    expect(configuredCount(one)).toBe(1);

    const two = setCredential(one, "anthropic", "sk-ant");
    expect(configuredCount(two)).toBe(2);

    const twoPlusBlank = setCredential(two, "google", "   ");
    expect(configuredCount(twoPlusBlank)).toBe(2);

    const all: CredentialsState = {
      openai: "a",
      anthropic: "b",
      google: "c",
      xai: "d",
      openrouter: "e",
    };
    expect(configuredCount(all)).toBe(5);
  });
});

describe("AC4: toProviderCredentials", () => {
  it("AC4: returns undefined for emptyCredentials", () => {
    expect(toProviderCredentials(emptyCredentials)).toBeUndefined();
  });

  it("AC4: returns undefined when every value is blank or whitespace", () => {
    const blank: CredentialsState = {
      openai: "",
      anthropic: "   ",
      google: "\t",
      xai: " ",
      openrouter: "",
    };

    expect(toProviderCredentials(blank)).toBeUndefined();
  });

  it("AC4: trims values and includes only configured providers", () => {
    const state: CredentialsState = {
      ...emptyCredentials,
      openai: "  sk-a  ",
      google: "g-key",
    };

    expect(toProviderCredentials(state)).toEqual({
      openai: "sk-a",
      google: "g-key",
    });
    expect(Object.keys(toProviderCredentials(state) ?? {}).sort()).toEqual([
      "google",
      "openai",
    ]);
  });

  it("AC4: every non-undefined result parses with ProviderCredentialsSchema", () => {
    const states: ReadonlyArray<CredentialsState> = [
      { ...emptyCredentials, openai: "  sk-a  ", google: "g-key" },
      { ...emptyCredentials, anthropic: "sk-ant-test" },
      {
        openai: "a",
        anthropic: "b",
        google: "c",
        xai: "d",
        openrouter: "e",
      },
    ];

    for (const state of states) {
      const credentials = toProviderCredentials(state);
      expect(credentials).toBeDefined();
      expect(ProviderCredentialsSchema.safeParse(credentials).success).toBe(
        true,
      );
    }
  });
});
