/**
 * Single source of truth for the workbench copy, scenario, tab definitions,
 * and client-side error messages. Provider and strategy options live in
 * `lib/provider-config.ts`.
 *
 * Pure data — no React, no side effects — so both the components and the tests
 * read the same strings.
 */

export interface WorkbenchScenario {
  readonly id: string;
  readonly name: string;
  readonly exampleBrief: string;
}

export interface WorkbenchTab {
  readonly id: string;
  readonly label: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
}

export interface RunErrorCopy {
  readonly code: string;
  readonly message: string;
}

export interface WorkbenchContent {
  readonly metadataTitle: string;
  readonly metadataDescription: string;
  readonly wordmark: string;
  readonly pageTitle: string;
  readonly repoUrl: string;
  readonly configuration: {
    readonly heading: string;
    readonly scenarioLabel: string;
    readonly strategyLabel: string;
    readonly routingHeading: string;
    readonly chainPresetHint: string;
    readonly chainCustomHint: string;
  };
  readonly scenario: WorkbenchScenario;
  readonly brief: {
    readonly label: string;
    readonly placeholder: string;
    readonly exampleButton: string;
    readonly runButton: string;
  };
  readonly status: {
    readonly idle: string;
    readonly running: string;
    readonly completed: string;
    readonly failed: string;
    readonly approval: string;
  };
  readonly errors: {
    readonly alertTitle: string;
    readonly network: RunErrorCopy;
    readonly invalidResponse: RunErrorCopy;
    readonly unknown: RunErrorCopy;
  };
  readonly demo: {
    readonly tryButton: string;
    readonly panelHeading: string;
    readonly playingNotice: string;
    readonly progressLabel: string;
    readonly feedLabel: string;
    readonly playingPill: string;
    readonly finishedPill: string;
    readonly finishedNotice: string;
    readonly runLiveButton: string;
  };
  readonly graph: {
    readonly regionLabel: string;
    readonly topologySummary: string;
    readonly parallelCaption: string;
    readonly fallbackBadge: string;
    readonly approvalStatusLabel: string;
  };
  readonly trace: {
    readonly regionLabel: string;
    readonly listLabel: string;
    readonly fallbackBadge: string;
  };
  readonly evals: {
    readonly regionLabel: string;
    readonly overallLabel: string;
    readonly baselineLabel: string;
    readonly deltaSuffix: string;
    readonly metricsLabel: string;
    readonly failuresListLabel: string;
    readonly noFailures: string;
  };
  readonly settings: {
    readonly triggerLabel: string;
    readonly title: string;
    readonly description: string;
    readonly persistenceNotice: string;
    readonly closeLabel: string;
    readonly clearAllButton: string;
    readonly doneButton: string;
  };
  readonly approval: {
    readonly regionLabel: string;
    readonly heading: string;
    readonly description: string;
    readonly listLabel: string;
    readonly integrationPrefix: string;
  };
  readonly tabs: readonly WorkbenchTab[];
}

export const workbenchContent: WorkbenchContent = {
  metadataTitle: "Workbench — Production Agent Lab",
  metadataDescription:
    "Configure and run the multi-agent system, then inspect the run as a graph, trace, architecture, evals, and raw JSON.",
  wordmark: "production-agent-lab",
  pageTitle: "Workbench",
  repoUrl: "https://github.com/teddarling/production-agent-lab",
  configuration: {
    heading: "Configuration",
    scenarioLabel: "Scenario",
    strategyLabel: "Strategy",
    routingHeading: "Routing chain",
    chainPresetHint: "Chain set by the selected strategy. Choose Custom to edit.",
    chainCustomHint:
      "Primary is sent as the run override; fallbacks preview the intended chain. The v0.1 contract carries a single override.",
  },
  scenario: {
    id: "agency-solution-architect",
    name: "Agency Solution Architect",
    exampleBrief:
      "Peak Ridge Roofing is a 45-person residential roofing company in the Denver metro area. Leads arrive by phone, a website form, and referrals, and are tracked in a shared spreadsheet. Estimates are written by hand from roof measurements, take three to five days to turn around, and vary between estimators. They want an AI-assisted intake and quoting workflow that captures every lead, drafts consistent estimates from measurements and current material pricing, routes each estimate to the owner for approval, and follows up with the customer automatically. They already use QuickBooks for accounting and JobNimbus as a lightweight CRM, and both must stay.",
  },
  brief: {
    label: "Client brief",
    placeholder: "Paste the client brief, or start from the example.",
    exampleButton: "Use example brief",
    runButton: "Run System",
  },
  status: {
    idle: "Idle",
    running: "Running…",
    completed: "Completed",
    failed: "Failed",
    approval: "Approval required",
  },
  errors: {
    alertTitle: "Run failed",
    network: {
      code: "network_error",
      message:
        "Could not reach the run endpoint. Check your connection and try again.",
    },
    invalidResponse: {
      code: "invalid_response",
      message: "The run endpoint returned an unexpected response shape.",
    },
    unknown: {
      code: "unknown_error",
      message: "The run failed without error details.",
    },
  },
  demo: {
    tryButton: "Try Recorded Demo",
    panelHeading: "Recorded demo",
    playingNotice:
      "Replaying a recorded run of the Agency Solution Architect scenario. No API key required.",
    progressLabel: "Demo playback progress",
    feedLabel: "Demo event feed",
    playingPill: "Replaying",
    finishedPill: "Recorded",
    finishedNotice:
      "Demo complete. The tabs below show the recorded run exactly as a live run would.",
    runLiveButton: "Run Live With Your API Key",
  },
  graph: {
    regionLabel: "Workflow graph",
    topologySummary:
      "Intake fans out to three architects in parallel; Synthesis merges their plans and hands off to the Approval Gate.",
    parallelCaption: "Runs in parallel",
    fallbackBadge: "Fallback",
    approvalStatusLabel: "Needs approval",
  },
  trace: {
    regionLabel: "Run trace",
    listLabel: "Trace events",
    fallbackBadge: "Fallback",
  },
  evals: {
    regionLabel: "Eval results",
    overallLabel: "Overall score",
    baselineLabel: "Baseline",
    deltaSuffix: "vs baseline",
    metricsLabel: "Metric scores",
    failuresListLabel: "Failing cases",
    noFailures: "No failing cases in this eval run.",
  },
  settings: {
    triggerLabel: "API keys",
    title: "API keys",
    description:
      "Bring your own key. Keys are held in browser memory only and are cleared when the page reloads.",
    persistenceNotice:
      "API credentials are sent only with the execution request and are not persisted by the application.",
    closeLabel: "Close settings",
    clearAllButton: "Clear all keys",
    doneButton: "Done",
  },
  approval: {
    regionLabel: "Approval gate",
    heading: "Awaiting approval",
    description:
      "This run paused at the approval gate. Nothing reaches an external system until these actions are approved.",
    listLabel: "Proposed actions",
    integrationPrefix: "via",
  },
  tabs: [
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
      emptyDescription: "The raw AgentRunResult payload appears here after a run.",
    },
  ],
};
