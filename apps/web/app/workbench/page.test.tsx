import type {
  ApprovalRequiredAgentRunResult,
  CompletedAgentRunResult,
  FailedAgentRunResult,
} from "@repo/contracts";
import { AgentRunResultSchema } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import WorkbenchPage, { metadata } from "@/app/workbench/page";
import { CREDENTIAL_FIELDS } from "@/lib/credentials";
import { MODELS, PROVIDERS, STRATEGY_PRESETS } from "@/lib/provider-config";
import type { RoutingChain } from "@/lib/provider-config";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone B — AC2–AC13 and Milestone C — AC7–AC15: the /workbench page
 * rendered in jsdom.
 *
 * Exact copy is pinned in `lib/workbench-content.test.ts`; provider and
 * strategy options are pinned in `lib/provider-config.test.ts`. This file
 * asserts the page renders that content with the required structure and run
 * behavior. Global `fetch` is stubbed for the run-flow criteria.
 */

const FAILURE_CODE = "ALL_MODELS_FAILED";
const FAILURE_MESSAGE = "No configured model completed the run.";

const recordedResult = roofingDemoRun.result;
if (recordedResult.status !== "completed") {
  throw new Error("fixture: the recorded run must be completed");
}
const output = recordedResult.output;

const fixtureUsage = {
  inputTokens: 0,
  outputTokens: 0,
  totalTokens: 0,
  durationMs: 0,
};

const failedFixture: FailedAgentRunResult = {
  id: "run_page_failed",
  status: "failed",
  usage: fixtureUsage,
  trace: [],
  error: { code: FAILURE_CODE, message: FAILURE_MESSAGE },
};

const completedFixture: CompletedAgentRunResult = {
  id: "run_page_completed",
  status: "completed",
  output,
  usage: fixtureUsage,
  trace: [],
};

const approvalFixture: ApprovalRequiredAgentRunResult = {
  id: "run_page_approval",
  status: "approval_required",
  output,
  usage: fixtureUsage,
  trace: [],
  proposedActions: [
    {
      id: "act-1",
      type: "send_sms",
      description: "Send the customer a follow-up SMS with the estimate link.",
      integration: "Twilio",
    },
  ],
};

for (const fixture of [failedFixture, completedFixture, approvalFixture]) {
  if (!AgentRunResultSchema.safeParse(fixture).success) {
    throw new Error("fixture: every run fixture must satisfy the contract");
  }
}

const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const stubFetchResolving = (body: unknown, status = 200) => {
  const fetchMock = vi.fn(async () => jsonResponse(body, status));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const deferredResponse = () => {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const tabByLabel = (label: string) =>
  workbenchContent.tabs.find((tab) => tab.label === label);

const CHAIN_SELECT_NAMES = [
  "Primary provider",
  "Primary model",
  "Fallback 1 provider",
  "Fallback 1 model",
  "Fallback 2 provider",
  "Fallback 2 model",
] as const;

const STRATEGY_RADIO_NAMES = ["Quality", "Balanced", "Fast", "Custom"] as const;

const configRail = () =>
  screen.getByRole("complementary", { name: "Configuration" });

const routingChainGroup = () =>
  screen.getByRole("group", { name: workbenchContent.configuration.routingHeading });

const combobox = (name: string) => screen.getByRole("combobox", { name });

const expectChainValues = (chain: RoutingChain) => {
  expect(combobox("Primary provider")).toHaveValue(chain.primary.provider);
  expect(combobox("Primary model")).toHaveValue(chain.primary.model);
  expect(combobox("Fallback 1 provider")).toHaveValue(chain.fallback1.provider);
  expect(combobox("Fallback 1 model")).toHaveValue(chain.fallback1.model);
  expect(combobox("Fallback 2 provider")).toHaveValue(chain.fallback2.provider);
  expect(combobox("Fallback 2 model")).toHaveValue(chain.fallback2.model);
};

const expectChainDisabled = (disabled: boolean) => {
  for (const name of CHAIN_SELECT_NAMES) {
    if (disabled) {
      expect(combobox(name)).toBeDisabled();
    } else {
      expect(combobox(name)).toBeEnabled();
    }
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AC2: page module", () => {
  it("AC2: the default export is a synchronous function component", () => {
    expect(typeof WorkbenchPage).toBe("function");
    expect(WorkbenchPage.constructor.name).not.toBe("AsyncFunction");
  });

  it("AC2: rendering does not throw", () => {
    expect(() => render(<WorkbenchPage />)).not.toThrow();
  });

  it("AC2: exports metadata matching the pinned copy", () => {
    expect(metadata.title).toBe(workbenchContent.metadataTitle);
    expect(metadata.description).toBe(workbenchContent.metadataDescription);
  });
});

describe("AC3: header", () => {
  it("AC3: renders exactly one banner landmark", () => {
    render(<WorkbenchPage />);

    expect(screen.getAllByRole("banner")).toHaveLength(1);
  });

  it("AC3: the banner links the wordmark to /", () => {
    render(<WorkbenchPage />);

    const banner = screen.getByRole("banner");
    const link = within(banner).getByRole("link", {
      name: workbenchContent.wordmark,
    });
    expect(link).toHaveAttribute("href", "/");
  });

  it("AC3: the page has exactly one level-1 heading, named Workbench, inside the banner", () => {
    render(<WorkbenchPage />);

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveAccessibleName(workbenchContent.pageTitle);
    expect(screen.getByRole("banner")).toContainElement(
      headings[0] as HTMLElement,
    );
  });

  it("AC3: the banner links to the repo, opening safely in a new tab", () => {
    render(<WorkbenchPage />);

    const banner = screen.getByRole("banner");
    const link = within(banner).getByRole("link", { name: "GitHub" });
    expect(link).toHaveAttribute("href", workbenchContent.repoUrl);
    expect(link).toHaveAttribute("target", "_blank");
    const rel = link.getAttribute("rel") ?? "";
    expect(rel).toContain("noopener");
    expect(rel).toContain("noreferrer");
  });
});

// ---------------------------------------------------------------------------
// Milestone C — AC7–AC14 (provider configuration rail). These supersede the
// Milestone B "AC4: configuration rail" block. Milestone B criteria keep their
// own numbering in the surrounding describes.
// ---------------------------------------------------------------------------

describe("AC7: scenario select regression", () => {
  it("AC7: the rail is a complementary landmark named Configuration with a level-2 heading", () => {
    render(<WorkbenchPage />);

    expect(
      within(configRail()).getByRole("heading", {
        level: 2,
        name: workbenchContent.configuration.heading,
      }),
    ).toBeVisible();
  });

  it("AC7: the Scenario select is enabled with the single scenario selected", () => {
    render(<WorkbenchPage />);

    const select = within(configRail()).getByRole("combobox", {
      name: workbenchContent.configuration.scenarioLabel,
    });
    expect(select).toBeEnabled();

    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveAccessibleName(workbenchContent.scenario.name);
    expect((options[0] as HTMLOptionElement).selected).toBe(true);
    expect(select).toHaveValue(workbenchContent.scenario.id);
  });
});

describe("AC8: strategy radiogroup", () => {
  it("AC8: renders four strategy radios in order inside the Configuration landmark", () => {
    render(<WorkbenchPage />);

    const group = within(configRail()).getByRole("radiogroup", {
      name: workbenchContent.configuration.strategyLabel,
    });
    const radios = within(group).getAllByRole("radio");

    expect(radios).toHaveLength(4);
    radios.forEach((radio, index) => {
      expect(radio).toHaveAccessibleName(STRATEGY_RADIO_NAMES[index] ?? "");
    });
  });

  it("AC8: Balanced is checked on initial render", () => {
    render(<WorkbenchPage />);

    expect(screen.getByRole("radio", { name: "Balanced" })).toBeChecked();
    for (const name of ["Quality", "Fast", "Custom"]) {
      expect(screen.getByRole("radio", { name })).not.toBeChecked();
    }
  });

  it("AC8: the Strategy control is no longer a combobox", () => {
    render(<WorkbenchPage />);

    expect(
      screen.queryByRole("combobox", {
        name: workbenchContent.configuration.strategyLabel,
      }),
    ).toBeNull();
  });
});

describe("AC9: preset chain display", () => {
  it("AC9: the routing chain group exposes exactly six named comboboxes, all disabled", () => {
    render(<WorkbenchPage />);

    const selects = within(routingChainGroup()).getAllByRole("combobox");

    expect(selects).toHaveLength(6);
    selects.forEach((select, index) => {
      expect(select).toHaveAccessibleName(CHAIN_SELECT_NAMES[index] ?? "");
      expect(select).toBeDisabled();
    });
  });

  it("AC9: the initial chain values are the balanced preset", () => {
    render(<WorkbenchPage />);

    expectChainValues(STRATEGY_PRESETS.balanced);
  });

  it("AC9: the preset hint is shown and the custom hint is absent", () => {
    render(<WorkbenchPage />);

    expect(
      screen.getByText(workbenchContent.configuration.chainPresetHint),
    ).toBeVisible();
    expect(
      screen.queryByText(workbenchContent.configuration.chainCustomHint),
    ).toBeNull();
  });

  it("AC9: choosing Quality switches the chain values while keeping them disabled", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await user.click(screen.getByRole("radio", { name: "Quality" }));

    expect(screen.getByRole("radio", { name: "Quality" })).toBeChecked();
    expectChainValues(STRATEGY_PRESETS.quality);
    expectChainDisabled(true);
  });
});

describe("AC10: custom mode reveal", () => {
  it("AC10: Custom after Fast enables the six selects seeded with the fast chain", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await user.click(screen.getByRole("radio", { name: "Fast" }));
    await user.click(screen.getByRole("radio", { name: "Custom" }));

    expect(screen.getByRole("radio", { name: "Custom" })).toBeChecked();
    expectChainDisabled(false);
    expectChainValues(STRATEGY_PRESETS.fast);
  });

  it("AC10: custom mode swaps the preset hint for the custom hint", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await user.click(screen.getByRole("radio", { name: "Fast" }));
    await user.click(screen.getByRole("radio", { name: "Custom" }));

    expect(
      screen.getByText(workbenchContent.configuration.chainCustomHint),
    ).toBeVisible();
    expect(
      screen.queryByText(workbenchContent.configuration.chainPresetHint),
    ).toBeNull();
  });
});

describe("AC11: custom editing", () => {
  const enterCustom = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("radio", { name: "Custom" }));
  };

  it("AC11: the primary provider select lists the five providers in order", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);
    await enterCustom(user);

    const options = within(combobox("Primary provider")).getAllByRole("option");

    expect(options.map((option) => option.textContent?.trim())).toEqual(
      PROVIDERS.map((provider) => provider.label),
    );
  });

  it("AC11: changing the primary provider resets its model and model options", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);
    await enterCustom(user);

    await user.selectOptions(combobox("Primary provider"), "openai");

    expect(combobox("Primary provider")).toHaveValue("openai");
    expect(combobox("Primary model")).toHaveValue("gpt-5.1");
    expect(
      within(combobox("Primary model"))
        .getAllByRole("option")
        .map((option) => option.textContent?.trim()),
    ).toEqual(MODELS.openai.map((model) => model.label));
  });

  it("AC11: editing the primary row leaves the fallback rows untouched", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);
    await enterCustom(user);

    await user.selectOptions(combobox("Primary provider"), "openai");

    expect(combobox("Fallback 1 provider")).toHaveValue(
      STRATEGY_PRESETS.balanced.fallback1.provider,
    );
    expect(combobox("Fallback 1 model")).toHaveValue(
      STRATEGY_PRESETS.balanced.fallback1.model,
    );
    expect(combobox("Fallback 2 provider")).toHaveValue(
      STRATEGY_PRESETS.balanced.fallback2.provider,
    );
    expect(combobox("Fallback 2 model")).toHaveValue(
      STRATEGY_PRESETS.balanced.fallback2.model,
    );
  });

  it("AC11: choosing another model keeps the selected provider", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);
    await enterCustom(user);

    await user.selectOptions(combobox("Primary provider"), "openai");
    await user.selectOptions(combobox("Primary model"), "gpt-4.1");

    expect(combobox("Primary model")).toHaveValue("gpt-4.1");
    expect(combobox("Primary provider")).toHaveValue("openai");
  });
});

describe("AC5: client brief textarea", () => {
  it("AC5: renders an empty textbox named Client brief with the pinned placeholder", () => {
    render(<WorkbenchPage />);

    const textbox = screen.getByRole("textbox", {
      name: workbenchContent.brief.label,
    });
    expect(textbox).toHaveValue("");
    expect(textbox).toHaveAttribute(
      "placeholder",
      workbenchContent.brief.placeholder,
    );
  });

  it("AC5: 'Use example brief' fills the textbox with the exact example brief", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.exampleButton }),
    );

    expect(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
    ).toHaveValue(workbenchContent.scenario.exampleBrief);
  });

  it("AC5: the textbox accepts typed input", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    const textbox = screen.getByRole("textbox", {
      name: workbenchContent.brief.label,
    });
    await user.type(textbox, "A short brief.");

    expect(textbox).toHaveValue("A short brief.");
  });
});

describe("AC6: Run System enablement", () => {
  it("AC6: is disabled with an empty brief", () => {
    render(<WorkbenchPage />);

    expect(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    ).toBeDisabled();
  });

  it("AC6: stays disabled for a whitespace-only brief and enables with real content", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    const textbox = screen.getByRole("textbox", {
      name: workbenchContent.brief.label,
    });
    const runButton = screen.getByRole("button", {
      name: workbenchContent.brief.runButton,
    });

    await user.type(textbox, "   ");
    expect(runButton).toBeDisabled();

    await user.type(textbox, "brief");
    expect(runButton).toBeEnabled();
  });
});

describe("AC7: tab strip", () => {
  it("AC7: renders exactly five tabs in order", () => {
    render(<WorkbenchPage />);

    const tablist = screen.getByRole("tablist");
    const tabs = within(tablist).getAllByRole("tab");

    expect(tabs).toHaveLength(5);
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      "Graph",
      "Trace",
      "Architecture",
      "Evals",
      "JSON",
    ]);
  });

  it("AC7: Graph is selected on initial render and the other four are not", () => {
    render(<WorkbenchPage />);

    const tablist = screen.getByRole("tablist");
    const tabs = within(tablist).getAllByRole("tab");

    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);
  });
});

describe("AC8: empty states with no run performed", () => {
  it.each(["Graph", "Trace", "Architecture", "Evals", "JSON"])(
    "AC8: the %s panel shows its pinned empty state",
    async (label) => {
      const user = userEvent.setup();
      render(<WorkbenchPage />);

      await user.click(screen.getByRole("tab", { name: label }));

      const panel = screen.getByRole("tabpanel", { name: label });
      const tab = tabByLabel(label);
      expect(tab).toBeDefined();
      expect(within(panel).getByText(tab?.emptyTitle ?? "")).toBeVisible();
      expect(within(panel).getByText(tab?.emptyDescription ?? "")).toBeVisible();
    },
  );
});

describe("AC9: initial run status", () => {
  it("AC9: shows an idle status region and no alert", () => {
    render(<WorkbenchPage />);

    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.idle,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("AC12: preset run payload", () => {
  it("AC12: posts the brief and the selected preset strategy, with no override keys", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    const brief = "Peak Ridge Roofing needs an intake workflow.";
    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      brief,
    );
    await user.click(screen.getByRole("radio", { name: "Fast" }));
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/agent/run");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe(
      "application/json",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      brief,
      strategy: "fast",
    });
  });
});

describe("AC13: custom run payload", () => {
  it("AC13: posts the base strategy plus the primary slot as the override pair", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    const brief = "Peak Ridge Roofing needs an intake workflow.";
    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      brief,
    );
    await user.click(screen.getByRole("radio", { name: "Custom" }));
    await user.selectOptions(combobox("Primary provider"), "xai");
    await user.selectOptions(combobox("Primary model"), "grok-4-fast");
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toEqual({
      brief,
      strategy: "balanced",
      providerOverride: "xai",
      modelOverride: "grok-4-fast",
    });
  });
});

describe("AC14: in-flight lockout", () => {
  it("AC14: locks the radios and chain selects while running, then restores custom mode", async () => {
    const user = userEvent.setup();
    const deferred = deferredResponse();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => deferred.promise),
    );

    render(<WorkbenchPage />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "A brief.",
    );
    await user.click(screen.getByRole("radio", { name: "Custom" }));
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.running,
    );
    for (const name of STRATEGY_RADIO_NAMES) {
      expect(screen.getByRole("radio", { name })).toBeDisabled();
    }
    expectChainDisabled(true);

    deferred.resolve(jsonResponse(failedFixture, 200));
    await screen.findByRole("alert");

    for (const name of STRATEGY_RADIO_NAMES) {
      expect(screen.getByRole("radio", { name })).toBeEnabled();
    }
    expectChainDisabled(false);
  });

  it("AC14: after a preset-mode run the radios re-enable while the chain stays disabled", async () => {
    const user = userEvent.setup();
    stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "A brief.",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    for (const name of STRATEGY_RADIO_NAMES) {
      expect(screen.getByRole("radio", { name })).toBeEnabled();
    }
    expectChainDisabled(true);
  });
});

describe("AC11: a failed run result", () => {
  it("AC11: shows the failure alert, the Failed status, and re-enables Run System", async () => {
    const user = userEvent.setup();
    stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "A brief.",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(workbenchContent.errors.alertTitle);
    expect(alert).toHaveTextContent(FAILURE_CODE);
    expect(alert).toHaveTextContent(FAILURE_MESSAGE);

    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.failed,
    );
    expect(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    ).toBeEnabled();
  });
});

describe("AC12: completed and approval run results", () => {
  it("AC12: a completed result shows the Completed status and no alert", async () => {
    const user = userEvent.setup();
    stubFetchResolving(completedFixture);

    render(<WorkbenchPage />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "A brief.",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );

    await screen.findByText(workbenchContent.status.completed);
    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.completed,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("AC12: an approval_required result shows the Approval required status and no alert", async () => {
    const user = userEvent.setup();
    stubFetchResolving(approvalFixture);

    render(<WorkbenchPage />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "A brief.",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );

    await screen.findByText(workbenchContent.status.approval);
    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.approval,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("AC13: the JSON tab", () => {
  it("AC13: shows the empty state before any run", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await user.click(screen.getByRole("tab", { name: "JSON" }));

    const panel = screen.getByRole("tabpanel", { name: "JSON" });
    expect(within(panel).getByText("No run payload yet")).toBeVisible();
  });

  it("AC13: shows the pretty-printed payload after a run resolves", async () => {
    const user = userEvent.setup();
    stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      "A brief.",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    await user.click(screen.getByRole("tab", { name: "JSON" }));

    const panel = screen.getByRole("tabpanel", { name: "JSON" });
    const text = panel.textContent ?? "";
    expect(text).toContain(failedFixture.id);
    expect(text).toContain(FAILURE_CODE);
    expect(text).toContain(FAILURE_MESSAGE);
    expect(within(panel).queryByText("No run payload yet")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Milestone D — AC9–AC17: the BYOK settings drawer, rendered through the page.
// Numbering restarts per milestone; these are Milestone D's criteria. The
// Milestone B/C blocks above are unchanged and must keep passing.
// ---------------------------------------------------------------------------

const KEYS_TRIGGER_NAME = "API keys";
const PERSISTENCE_NOTICE =
  "API credentials are sent only with the execution request and are not persisted by the application.";

const EXPECTED_KEY_LABELS = [
  "OpenAI API key",
  "Anthropic API key",
  "Google API key",
  "xAI API key",
  "OpenRouter API key",
] as const;

const keysTrigger = () =>
  screen.getByRole("button", { name: KEYS_TRIGGER_NAME });

const settingsDrawer = () => screen.getByRole("dialog");

const openSettings = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(keysTrigger());
  return settingsDrawer();
};

const keyInput = (label: string) =>
  within(settingsDrawer()).getByLabelText(label);

const triggerBadgeDigits = () =>
  within(keysTrigger()).queryByText(/^\d+$/);

const typeBrief = async (
  user: ReturnType<typeof userEvent.setup>,
  brief: string,
) => {
  await user.type(
    screen.getByRole("textbox", { name: workbenchContent.brief.label }),
    brief,
  );
};

describe("Milestone D — AC9: opening the settings drawer", () => {
  it("AC9: the banner has an 'API keys' button and no dialog is open initially", () => {
    render(<WorkbenchPage />);

    const banner = screen.getByRole("banner");
    expect(
      within(banner).getByRole("button", { name: KEYS_TRIGGER_NAME }),
    ).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("AC9: the trigger label matches the pinned settings copy", () => {
    render(<WorkbenchPage />);

    expect(keysTrigger()).toHaveAccessibleName(
      workbenchContent.settings.triggerLabel,
    );
  });

  it("AC9: clicking the trigger opens a dialog named 'API keys' with the description and notice", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    const drawer = await openSettings(user);

    expect(drawer).toHaveAccessibleName(KEYS_TRIGGER_NAME);
    expect(
      within(drawer).getByText(workbenchContent.settings.description),
    ).toBeVisible();

    const note = within(drawer).getByRole("note");
    expect(note.textContent).toBe(PERSISTENCE_NOTICE);
    expect(workbenchContent.settings.persistenceNotice).toBe(
      PERSISTENCE_NOTICE,
    );
  });
});

describe("Milestone D — AC10: the five provider key fields", () => {
  it("AC10: renders exactly five masked, empty inputs with the pinned placeholders", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    const drawer = await openSettings(user);

    expect(CREDENTIAL_FIELDS.map((field) => field.label)).toEqual([
      ...EXPECTED_KEY_LABELS,
    ]);
    expect(drawer.querySelectorAll("input")).toHaveLength(5);

    for (const field of CREDENTIAL_FIELDS) {
      const input = within(drawer).getByLabelText(field.label);
      expect(input).toHaveAttribute("type", "password");
      expect(input).toHaveValue("");
      expect(input).toHaveAttribute("placeholder", field.placeholder);
    }
  });

  it("AC10: the fields appear in the CREDENTIAL_FIELDS DOM order", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    const drawer = await openSettings(user);
    const inputs = CREDENTIAL_FIELDS.map((field) =>
      within(drawer).getByLabelText(field.label),
    );

    inputs.forEach((input, index) => {
      const previous = inputs[index - 1];
      if (previous === undefined) {
        return;
      }
      expect(
        previous.compareDocumentPosition(input) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeGreaterThan(0);
    });
  });
});

describe("Milestone D — AC11: per-field reveal toggle", () => {
  it("AC11: revealing Anthropic leaves the other four masked and renames the toggle", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    const drawer = await openSettings(user);
    await user.click(
      within(drawer).getByRole("button", { name: "Show Anthropic API key" }),
    );

    expect(keyInput("Anthropic API key")).toHaveAttribute("type", "text");
    for (const label of EXPECTED_KEY_LABELS) {
      if (label === "Anthropic API key") {
        continue;
      }
      expect(keyInput(label)).toHaveAttribute("type", "password");
    }

    expect(
      within(settingsDrawer()).getByRole("button", {
        name: "Hide Anthropic API key",
      }),
    ).toBeVisible();
    expect(
      within(settingsDrawer()).queryByRole("button", {
        name: "Show Anthropic API key",
      }),
    ).toBeNull();
  });
});

describe("Milestone D — AC12: key values survive close and reopen", () => {
  it("AC12: the trigger badge counts configured keys and values persist across reopen", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    expect(triggerBadgeDigits()).toBeNull();

    await openSettings(user);
    await user.type(keyInput("OpenAI API key"), "sk-openai");
    await user.type(keyInput("Anthropic API key"), "sk-ant");

    await user.click(
      within(settingsDrawer()).getByRole("button", {
        name: workbenchContent.settings.doneButton,
      }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(keysTrigger()).getByText("2")).toBeVisible();
    expect(keysTrigger()).toHaveAccessibleName(KEYS_TRIGGER_NAME);

    await openSettings(user);

    expect(keyInput("OpenAI API key")).toHaveValue("sk-openai");
    expect(keyInput("Anthropic API key")).toHaveValue("sk-ant");
    expect(keyInput("OpenAI API key")).toHaveAttribute("type", "password");
    expect(keyInput("Anthropic API key")).toHaveAttribute("type", "password");
  });
});

describe("Milestone D — AC13: clear all keys", () => {
  it("AC13: is disabled with no keys, clears every field, and drops the badge", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await openSettings(user);
    const clearButton = () =>
      within(settingsDrawer()).getByRole("button", {
        name: workbenchContent.settings.clearAllButton,
      });

    expect(clearButton()).toBeDisabled();

    await user.type(keyInput("Google API key"), "AIza-test");
    expect(clearButton()).toBeEnabled();

    await user.click(clearButton());

    expect(screen.getByRole("dialog")).toBeVisible();
    for (const label of EXPECTED_KEY_LABELS) {
      expect(keyInput(label)).toHaveValue("");
    }
    expect(clearButton()).toBeDisabled();

    await user.click(
      within(settingsDrawer()).getByRole("button", {
        name: workbenchContent.settings.doneButton,
      }),
    );

    expect(triggerBadgeDigits()).toBeNull();
  });
});

describe("Milestone D — AC14: run payload with credentials", () => {
  it("AC14: posts trimmed credentials for only the configured providers", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    await openSettings(user);
    await user.type(keyInput("OpenAI API key"), "  sk-test-openai  ");
    await user.type(keyInput("Anthropic API key"), "sk-ant-test");
    await user.click(
      within(settingsDrawer()).getByRole("button", {
        name: workbenchContent.settings.doneButton,
      }),
    );

    const brief = "Peak Ridge Roofing needs an intake workflow.";
    await typeBrief(user, brief);
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;

    expect(body.credentials).toEqual({
      openai: "sk-test-openai",
      anthropic: "sk-ant-test",
    });
    expect(body).toEqual({
      brief,
      strategy: "balanced",
      credentials: {
        openai: "sk-test-openai",
        anthropic: "sk-ant-test",
      },
    });
  });
});

describe("Milestone D — AC15: run payload without credentials", () => {
  it("AC15: omits the credentials property entirely when no key is configured", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    const brief = "Peak Ridge Roofing needs an intake workflow.";
    await typeBrief(user, brief);
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;

    expect(body).toEqual({ brief, strategy: "balanced" });
    expect("credentials" in body).toBe(false);
  });
});

describe("Milestone D — AC16: storage isolation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("AC16: the whole BYOK flow never writes to web storage or cookies", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const user = userEvent.setup();
    stubFetchResolving(failedFixture);

    render(<WorkbenchPage />);

    await openSettings(user);
    await user.type(keyInput("OpenAI API key"), "sk-secret-openai");
    await user.type(keyInput("xAI API key"), "xai-secret");
    await user.click(
      within(settingsDrawer()).getByRole("button", {
        name: workbenchContent.settings.doneButton,
      }),
    );

    await typeBrief(user, "A brief.");
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );
    await screen.findByRole("alert");

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(document.cookie).toBe("");
  });
});

describe("Milestone D — AC17: Escape closes the drawer without losing keys", () => {
  it("AC17: Escape removes the dialog and reopening still shows the typed values", async () => {
    const user = userEvent.setup();
    render(<WorkbenchPage />);

    await openSettings(user);
    await user.type(keyInput("OpenRouter API key"), "sk-or-test");

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(keysTrigger()).toBeVisible();

    await openSettings(user);

    expect(keyInput("OpenRouter API key")).toHaveValue("sk-or-test");
  });
});
