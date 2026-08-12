import { describe, expect, it } from "vitest";

import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone B — AC1 and Milestone C — AC5: workbench content module.
 *
 * This file is the single place where the exact workbench copy is pinned.
 * Every other workbench test imports `workbenchContent` and asserts against
 * these values rather than duplicating the strings. Provider/strategy options
 * are pinned separately in `lib/provider-config.test.ts`.
 */

const EXPECTED_EXAMPLE_BRIEF =
  "Peak Ridge Roofing is a 45-person residential roofing company in the Denver metro area. Leads arrive by phone, a website form, and referrals, and are tracked in a shared spreadsheet. Estimates are written by hand from roof measurements, take three to five days to turn around, and vary between estimators. They want an AI-assisted intake and quoting workflow that captures every lead, drafts consistent estimates from measurements and current material pricing, routes each estimate to the owner for approval, and follows up with the customer automatically. They already use QuickBooks for accounting and JobNimbus as a lightweight CRM, and both must stay.";

const EXPECTED_TABS = [
  {
    id: "graph",
    label: "Graph",
    emptyTitle: "No workflow graph yet",
    emptyDescription: "Run the system to visualize the agent workflow topology.",
  },
  {
    id: "trace",
    label: "Trace",
    emptyTitle: "No trace events yet",
    emptyDescription: "Run the system to capture structured trace events.",
  },
  {
    id: "architecture",
    label: "Architecture",
    emptyTitle: "No solution architecture yet",
    emptyDescription:
      "Run the system to generate a structured solution architecture.",
  },
  {
    id: "evals",
    label: "Evals",
    emptyTitle: "No eval results yet",
    emptyDescription:
      "Eval summaries appear once runs are scored against a reference dataset.",
  },
  {
    id: "json",
    label: "JSON",
    emptyTitle: "No run payload yet",
    emptyDescription:
      "The raw AgentRunResult payload appears here after a run.",
  },
] as const;

describe("AC1: top-level workbench copy", () => {
  it("AC1: pins the metadata, wordmark, page title, and repo url", () => {
    expect(workbenchContent.metadataTitle).toBe(
      "Workbench — Production Agent Lab",
    );
    expect(workbenchContent.metadataDescription).toBe(
      "Configure and run the multi-agent system, then inspect the run as a graph, trace, architecture, evals, and raw JSON.",
    );
    expect(workbenchContent.wordmark).toBe("production-agent-lab");
    expect(workbenchContent.pageTitle).toBe("Workbench");
    expect(workbenchContent.repoUrl).toBe(
      "https://github.com/teddarling/production-agent-lab",
    );
  });
});

describe("AC5: configuration copy", () => {
  it("AC5: pins the configuration block exactly, with no legacy keys", () => {
    expect(workbenchContent.configuration).toEqual({
      heading: "Configuration",
      scenarioLabel: "Scenario",
      strategyLabel: "Strategy",
      routingHeading: "Routing chain",
      chainPresetHint:
        "Chain set by the selected strategy. Choose Custom to edit.",
      chainCustomHint:
        "Primary is sent as the run override; fallbacks preview the intended chain. The v0.1 contract carries a single override.",
    });
  });

  it("AC5: no longer exposes a strategies member", () => {
    expect("strategies" in workbenchContent).toBe(false);
  });
});

describe("AC1: scenario", () => {
  it("AC1: pins the scenario id and name", () => {
    expect(workbenchContent.scenario.id).toBe("agency-solution-architect");
    expect(workbenchContent.scenario.name).toBe("Agency Solution Architect");
  });

  it("AC1: pins the example brief verbatim, as a single paragraph", () => {
    expect(workbenchContent.scenario.exampleBrief).toBe(
      EXPECTED_EXAMPLE_BRIEF,
    );
    expect(workbenchContent.scenario.exampleBrief).not.toContain("\n");
    expect(workbenchContent.scenario.exampleBrief.endsWith("\n")).toBe(false);
  });
});

describe("AC1: brief copy", () => {
  it("AC1: pins the brief label, placeholder, and button labels", () => {
    expect(workbenchContent.brief.label).toBe("Client brief");
    expect(workbenchContent.brief.placeholder).toBe(
      "Paste the client brief, or start from the example.",
    );
    expect(workbenchContent.brief.exampleButton).toBe("Use example brief");
    expect(workbenchContent.brief.runButton).toBe("Run System");
  });
});

describe("AC1: status labels", () => {
  it("AC1: pins all five status labels, including the U+2026 ellipsis", () => {
    expect(workbenchContent.status.idle).toBe("Idle");
    expect(workbenchContent.status.running).toBe("Running…");
    expect(workbenchContent.status.completed).toBe("Completed");
    expect(workbenchContent.status.failed).toBe("Failed");
    expect(workbenchContent.status.approval).toBe("Approval required");
  });
});

describe("AC1: client error copy", () => {
  it("AC1: pins the alert title and the three error code/message pairs", () => {
    expect(workbenchContent.errors.alertTitle).toBe("Run failed");
    expect(workbenchContent.errors.network).toEqual({
      code: "network_error",
      message:
        "Could not reach the run endpoint. Check your connection and try again.",
    });
    expect(workbenchContent.errors.invalidResponse).toEqual({
      code: "invalid_response",
      message: "The run endpoint returned an unexpected response shape.",
    });
    expect(workbenchContent.errors.unknown).toEqual({
      code: "unknown_error",
      message: "The run failed without error details.",
    });
  });
});

describe("AC1: tab definitions", () => {
  it("AC1: pins five tabs in order with their empty-state copy", () => {
    expect(workbenchContent.tabs).toHaveLength(5);
    expect(workbenchContent.tabs.map((tab) => tab.id)).toEqual([
      "graph",
      "trace",
      "architecture",
      "evals",
      "json",
    ]);
    expect(
      workbenchContent.tabs.map((tab) => ({
        id: tab.id,
        label: tab.label,
        emptyTitle: tab.emptyTitle,
        emptyDescription: tab.emptyDescription,
      })),
    ).toEqual([...EXPECTED_TABS]);
  });
});

// ---------------------------------------------------------------------------
// Milestone D — AC1: the BYOK settings copy. Numbering restarts per milestone;
// this block is Milestone D's AC1, not Milestone B's.
// ---------------------------------------------------------------------------

describe("Milestone D — AC1: settings copy", () => {
  it("AC1: pins the settings block exactly, with no extra keys", () => {
    expect(workbenchContent.settings).toEqual({
      triggerLabel: "API keys",
      title: "API keys",
      description:
        "Bring your own key. Keys are held in browser memory only and are cleared when the page reloads.",
      persistenceNotice:
        "API credentials are sent only with the execution request and are not persisted by the application.",
      closeLabel: "Close settings",
      clearAllButton: "Clear all keys",
      doneButton: "Done",
    });
  });

  it("AC1: exposes exactly the seven pinned string members", () => {
    expect(Object.keys(workbenchContent.settings).sort()).toEqual([
      "clearAllButton",
      "closeLabel",
      "description",
      "doneButton",
      "persistenceNotice",
      "title",
      "triggerLabel",
    ]);
    for (const value of Object.values(workbenchContent.settings)) {
      expect(typeof value).toBe("string");
    }
  });
});

// ---------------------------------------------------------------------------
// Milestone G — AC15: the trace viewer copy block.
// ---------------------------------------------------------------------------

describe("Milestone G — AC15: trace copy", () => {
  it("G-AC15: pins the trace block exactly, with no extra keys", () => {
    expect(workbenchContent.trace).toEqual({
      regionLabel: "Run trace",
      listLabel: "Trace events",
      fallbackBadge: "Fallback",
    });
  });
});
