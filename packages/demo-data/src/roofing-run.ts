/**
 * The recorded "Agency Solution Architect" run for the Peak Ridge Roofing
 * brief. Pure data — no logic — so the workbench can demonstrate the full
 * result surface without an API key.
 *
 * The trace tells one story: intake, a parallel fan-out of three architects
 * (with overlapping timestamps), an Anthropic 429 that falls back to OpenAI on
 * the automation architect, synthesis, an owner approval gate, and completion
 * after the recorded human approved.
 */
import type {
  CompletedAgentRunResult,
  SolutionArchitecture,
  TraceEvent,
  UsageSummary,
} from "@repo/contracts";

import type { RecordedRun } from "./index";

const BASE_TIMESTAMP_MS = Date.parse("2026-08-05T14:03:12.000Z");

const RUN_DURATION_MS = 17052;

/** Reserved node ids for the workflow topology. */
const NODE = {
  intake: "intake",
  ai: "ai-architect",
  automation: "automation-architect",
  integration: "integration-architect",
  synthesis: "synthesis",
  approval: "approval",
} as const;

interface RecordedEvent {
  readonly offsetMs: number;
  readonly type: TraceEvent["type"];
  readonly node?: string;
  readonly label: string;
  readonly durationMs?: number;
  readonly data?: TraceEvent["data"];
}

const ANTHROPIC_SONNET = {
  provider: "anthropic",
  model: "claude-sonnet-4-5",
} as const;
const ANTHROPIC_OPUS = {
  provider: "anthropic",
  model: "claude-opus-4-5",
} as const;
const OPENAI_GPT = { provider: "openai", model: "gpt-5.1" } as const;

const recordedEvents: ReadonlyArray<RecordedEvent> = [
  {
    offsetMs: 0,
    type: "run.started",
    label: "Run accepted",
    data: { strategy: "quality" },
  },
  {
    offsetMs: 18,
    type: "workflow.started",
    label: "Solution architect workflow started",
  },
  {
    offsetMs: 42,
    type: "agent.started",
    node: NODE.intake,
    label: "Intake agent started",
  },
  {
    offsetMs: 61,
    type: "model.request",
    node: NODE.intake,
    label: "Requesting anthropic claude-sonnet-4-5",
    data: ANTHROPIC_SONNET,
  },
  {
    offsetMs: 2694,
    type: "model.response",
    node: NODE.intake,
    durationMs: 2633,
    label: "Structured brief extracted",
    data: ANTHROPIC_SONNET,
  },
  {
    offsetMs: 2710,
    type: "agent.completed",
    node: NODE.intake,
    durationMs: 2668,
    label: "Intake agent completed",
  },
  {
    offsetMs: 2742,
    type: "agent.started",
    node: NODE.ai,
    label: "AI architect started",
  },
  {
    offsetMs: 2758,
    type: "model.request",
    node: NODE.ai,
    label: "Requesting anthropic claude-opus-4-5",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 2764,
    type: "agent.started",
    node: NODE.automation,
    label: "Automation architect started",
  },
  {
    offsetMs: 2781,
    type: "model.request",
    node: NODE.automation,
    label: "Requesting anthropic claude-opus-4-5",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 2787,
    type: "agent.started",
    node: NODE.integration,
    label: "Integration architect started",
  },
  {
    offsetMs: 2803,
    type: "model.request",
    node: NODE.integration,
    label: "Requesting anthropic claude-opus-4-5",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 4112,
    type: "model.fallback",
    node: NODE.automation,
    label: "Anthropic rate limited (429) — falling back to OpenAI gpt-5.1",
    data: {
      from: ANTHROPIC_OPUS,
      to: OPENAI_GPT,
      reason: "rate_limit",
      status: 429,
    },
  },
  {
    offsetMs: 4131,
    type: "model.request",
    node: NODE.automation,
    label: "Requesting openai gpt-5.1",
    data: OPENAI_GPT,
  },
  {
    offsetMs: 9874,
    type: "model.response",
    node: NODE.ai,
    durationMs: 7116,
    label: "AI workflow design drafted",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 9892,
    type: "agent.completed",
    node: NODE.ai,
    durationMs: 7150,
    label: "AI architect completed",
  },
  {
    offsetMs: 10437,
    type: "model.response",
    node: NODE.integration,
    durationMs: 7634,
    label: "Integration plan drafted",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 10455,
    type: "agent.completed",
    node: NODE.integration,
    durationMs: 7668,
    label: "Integration architect completed",
  },
  {
    offsetMs: 11620,
    type: "model.response",
    node: NODE.automation,
    durationMs: 7489,
    label: "Automation plan drafted",
    data: OPENAI_GPT,
  },
  {
    offsetMs: 11648,
    type: "agent.completed",
    node: NODE.automation,
    durationMs: 8884,
    label: "Automation architect completed",
  },
  {
    offsetMs: 11671,
    type: "agent.started",
    node: NODE.synthesis,
    label: "Synthesis agent started",
  },
  {
    offsetMs: 11689,
    type: "model.request",
    node: NODE.synthesis,
    label: "Requesting anthropic claude-opus-4-5",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 16904,
    type: "model.response",
    node: NODE.synthesis,
    durationMs: 5215,
    label: "Solution architecture synthesized",
    data: ANTHROPIC_OPUS,
  },
  {
    offsetMs: 16938,
    type: "agent.completed",
    node: NODE.synthesis,
    durationMs: 5267,
    label: "Synthesis agent completed",
  },
  {
    offsetMs: 16969,
    type: "approval.required",
    node: NODE.approval,
    label: "Owner approval required before rollout",
  },
  {
    offsetMs: RUN_DURATION_MS,
    type: "run.completed",
    durationMs: RUN_DURATION_MS,
    label: "Run completed after human approval",
  },
];

const toTraceEvent = (event: RecordedEvent, index: number): TraceEvent => ({
  id: `evt-${String(index + 1).padStart(3, "0")}`,
  timestamp: new Date(BASE_TIMESTAMP_MS + event.offsetMs).toISOString(),
  type: event.type,
  ...(event.node === undefined ? {} : { node: event.node }),
  label: event.label,
  ...(event.durationMs === undefined ? {} : { durationMs: event.durationMs }),
  ...(event.data === undefined ? {} : { data: event.data }),
});

const trace: TraceEvent[] = recordedEvents.map(toTraceEvent);

const usage: UsageSummary = {
  inputTokens: 18420,
  outputTokens: 6180,
  totalTokens: 24600,
  durationMs: RUN_DURATION_MS,
  estimatedCost: 0.42,
};

const output: SolutionArchitecture = {
  executiveSummary:
    "Peak Ridge Roofing can replace its spreadsheet-driven intake and hand-written estimating with an agent-assisted workflow that captures every lead, drafts consistent estimates from roof measurements and current material pricing, and routes each estimate to the owner for approval before anything reaches the customer. QuickBooks and JobNimbus remain the systems of record; the workflow reads from and writes to both rather than replacing them.",
  businessRequirements: [
    "Capture every lead from phone, website form, and referral sources in one queue.",
    "Draft estimates from roof measurements and current material pricing in under one hour.",
    "Make estimate structure and pricing assumptions consistent across estimators.",
    "Route every estimate to the owner for approval before it is sent.",
    "Follow up with customers automatically after an estimate is delivered.",
    "Keep QuickBooks and JobNimbus as the systems of record.",
  ],
  architecture: {
    frontend: [
      "Next.js intake and estimate-review dashboard",
      "Owner approval queue with side-by-side estimate diffs",
    ],
    backend: [
      "Agent orchestration service running the intake, architect, and synthesis workflow",
      "Estimate drafting service with versioned pricing rules",
    ],
    data: [
      "Lead and estimate store (Postgres)",
      "Material price cache refreshed daily from supplier feeds",
    ],
    infrastructure: [
      "Serverless deployment with per-run tracing",
      "Secrets manager for provider and integration credentials",
    ],
  },
  agents: [
    {
      name: "Lead Intake Agent",
      responsibility:
        "Normalizes raw leads from phone transcripts, web forms, and referrals into a structured brief.",
    },
    {
      name: "Measurement & Scope Agent",
      responsibility:
        "Turns roof measurements into a structured scope of work.",
    },
    {
      name: "Estimate Drafting Agent",
      responsibility:
        "Drafts line-item estimates from the scope and current material pricing.",
    },
    {
      name: "Follow-Up Agent",
      responsibility:
        "Runs customer follow-up sequences after an estimate is delivered.",
    },
    {
      name: "Pricing Watchdog Agent",
      responsibility:
        "Monitors supplier feeds and flags stale pricing rules.",
    },
  ],
  automations: [
    "Lead deduplication and enrichment on arrival.",
    "Estimate PDF generation and delivery on owner approval.",
    "Customer follow-up sequences at 2, 7, and 14 days.",
    "Daily material price sync from supplier feeds.",
  ],
  integrations: [
    "JobNimbus CRM (leads, job records, activity timeline)",
    "QuickBooks (invoicing and payment status)",
    "Twilio (call transcription and SMS follow-up)",
    "Supplier pricing feeds (material cost updates)",
  ],
  humanApprovalPoints: [
    "Owner approves every estimate before it is sent to the customer.",
    "Owner reviews pricing-rule changes before they take effect.",
    "Low-confidence measurements escalate to a human estimator.",
  ],
  risks: [
    "Historic estimate data in spreadsheets is inconsistent and may skew drafted estimates.",
    "Material price feeds can lag real supplier quotes during volatile periods.",
    "Estimator adoption depends on draft quality in the first weeks.",
    "Over-automated follow-up could damage referral relationships.",
  ],
  implementationPlan: [
    {
      phase: "Phase 1 — Intake and lead capture",
      deliverables: [
        "Unified lead queue fed by phone, web form, and referral sources.",
        "JobNimbus sync for lead records.",
      ],
    },
    {
      phase: "Phase 2 — Estimate drafting",
      deliverables: [
        "Estimate Drafting Agent with structured pricing rules.",
        "Owner approval queue with estimate diffs.",
      ],
    },
    {
      phase: "Phase 3 — Follow-up and hardening",
      deliverables: [
        "Automated follow-up sequences with opt-out.",
        "QuickBooks invoicing hand-off and run tracing dashboards.",
      ],
    },
  ],
};

const result: CompletedAgentRunResult = {
  id: "run-demo-roofing-001",
  status: "completed",
  output,
  usage,
  trace,
};

/**
 * `satisfies` rather than a `RecordedRun` annotation so the exported run keeps
 * the narrower `CompletedAgentRunResult` result type: consumers of the
 * recorded run never have to re-narrow a union that is statically known here.
 */
export const roofingDemoRun = {
  id: "roofing-intake-quoting",
  title: "Agency Solution Architect — Peak Ridge Roofing",
  brief:
    "Peak Ridge Roofing is a 45-person residential roofing company in the Denver metro area. Leads arrive by phone, a website form, and referrals, and are tracked in a shared spreadsheet. Estimates are written by hand from roof measurements, take three to five days to turn around, and vary between estimators. They want an AI-assisted intake and quoting workflow that captures every lead, drafts consistent estimates from measurements and current material pricing, routes each estimate to the owner for approval, and follows up with the customer automatically. They already use QuickBooks for accounting and JobNimbus as a lightweight CRM, and both must stay.",
  result,
  evalSummary: {
    dataset: "solution-architect-briefs-v1",
    cases: 12,
    scores: {
      completeness: 0.92,
      groundedness: 0.88,
      structure: 0.96,
      actionability: 0.85,
    },
    overallScore: 0.9,
    baselineScore: 0.86,
    failures: [
      {
        caseId: "brief-007",
        reason:
          "Implementation plan omitted a rollout and change-management phase.",
      },
      {
        caseId: "brief-011",
        reason:
          "Integration list missed the client's existing accounting system.",
      },
    ],
  },
} satisfies RecordedRun;
