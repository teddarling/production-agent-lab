import type { AgentRunResult } from "@repo/contracts";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import WorkbenchPage, { metadata } from "@/app/workbench/page";
import { agentRunResultSchema } from "@/lib/schemas";
import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone B — AC2–AC13: the /workbench page rendered in jsdom.
 *
 * Exact copy is pinned in `lib/workbench-content.test.ts` (AC1); this file
 * asserts the page renders that content with the required structure and run
 * behavior. Global `fetch` is stubbed for the run-flow criteria.
 */

const STUB_ERROR_MESSAGE =
  "The agent runtime is not integrated yet. Requests are validated end to end, but this build ships a stub adapter that cannot execute live runs.";

const makeResult = (
  overrides: Partial<AgentRunResult> & Pick<AgentRunResult, "status">,
): AgentRunResult => {
  const result: AgentRunResult = {
    id: "run_page_fixture",
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: 0,
    },
    trace: [],
    ...overrides,
  };

  expect(agentRunResultSchema.safeParse(result).success).toBe(true);
  return result;
};

const failedFixture = makeResult({
  status: "failed",
  error: { code: "runtime_not_integrated", message: STUB_ERROR_MESSAGE },
});
const completedFixture = makeResult({ status: "completed" });
const approvalFixture = makeResult({ status: "approval_required" });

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

describe("AC4: configuration rail", () => {
  it("AC4: renders a complementary landmark named Configuration with a level-2 heading", () => {
    render(<WorkbenchPage />);

    const rail = screen.getByRole("complementary", { name: "Configuration" });
    expect(
      within(rail).getByRole("heading", { level: 2, name: "Configuration" }),
    ).toBeVisible();
  });

  it("AC4: the Scenario select is enabled with the single scenario selected", () => {
    render(<WorkbenchPage />);

    const rail = screen.getByRole("complementary", { name: "Configuration" });
    const select = within(rail).getByRole("combobox", {
      name: workbenchContent.configuration.scenarioLabel,
    });
    expect(select).toBeEnabled();

    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveAccessibleName(workbenchContent.scenario.name);
    expect((options[0] as HTMLOptionElement).selected).toBe(true);
    expect(select).toHaveValue(workbenchContent.scenario.id);
  });

  it("AC4: the Strategy select is enabled with three options, defaulting to balanced", () => {
    render(<WorkbenchPage />);

    const rail = screen.getByRole("complementary", { name: "Configuration" });
    const select = within(rail).getByRole("combobox", {
      name: workbenchContent.configuration.strategyLabel,
    });
    expect(select).toBeEnabled();

    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "Quality",
      "Balanced",
      "Fast",
    ]);
    expect(select).toHaveValue("balanced");
  });

  it("AC4: the Provider select is disabled with a single Auto option", () => {
    render(<WorkbenchPage />);

    const rail = screen.getByRole("complementary", { name: "Configuration" });
    const select = within(rail).getByRole("combobox", {
      name: workbenchContent.configuration.providerLabel,
    });
    expect(select).toBeDisabled();

    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]?.textContent?.trim()).toBe(
      workbenchContent.configuration.autoOptionLabel,
    );
  });

  it("AC4: the Model select is disabled with a single Auto option", () => {
    render(<WorkbenchPage />);

    const rail = screen.getByRole("complementary", { name: "Configuration" });
    const select = within(rail).getByRole("combobox", {
      name: workbenchContent.configuration.modelLabel,
    });
    expect(select).toBeDisabled();

    const options = within(select).getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]?.textContent?.trim()).toBe(
      workbenchContent.configuration.autoOptionLabel,
    );
  });

  it("AC4: the overrides hint is visible inside the landmark", () => {
    render(<WorkbenchPage />);

    const rail = screen.getByRole("complementary", { name: "Configuration" });
    expect(
      within(rail).getByText(workbenchContent.configuration.overridesHint),
    ).toBeVisible();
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

describe("AC10: submitting a run", () => {
  it("AC10: posts the brief and selected strategy once, and shows the in-flight state", async () => {
    const user = userEvent.setup();
    const deferred = deferredResponse();
    const fetchMock = vi.fn(() => deferred.promise);
    vi.stubGlobal("fetch", fetchMock);

    render(<WorkbenchPage />);

    const brief = "Peak Ridge Roofing needs an intake workflow.";
    await user.type(
      screen.getByRole("textbox", { name: workbenchContent.brief.label }),
      brief,
    );
    await user.selectOptions(
      screen.getByRole("combobox", {
        name: workbenchContent.configuration.strategyLabel,
      }),
      "fast",
    );
    await user.click(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    );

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

    expect(screen.getByRole("status")).toHaveTextContent(
      workbenchContent.status.running,
    );
    expect(
      screen.getByRole("button", { name: workbenchContent.brief.runButton }),
    ).toBeDisabled();
    expect(
      screen.getByRole("combobox", {
        name: workbenchContent.configuration.strategyLabel,
      }),
    ).toBeDisabled();

    deferred.resolve(jsonResponse(failedFixture, 200));
    await screen.findByRole("alert");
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
    expect(alert).toHaveTextContent("runtime_not_integrated");
    expect(alert).toHaveTextContent(STUB_ERROR_MESSAGE);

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
    expect(text).toContain("runtime_not_integrated");
    expect(text).toContain(STUB_ERROR_MESSAGE);
    expect(within(panel).queryByText("No run payload yet")).toBeNull();
  });
});
