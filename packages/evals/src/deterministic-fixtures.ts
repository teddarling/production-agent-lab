import {
  AgentRunResultSchema,
  type AgentRunResult,
  type ProposedActionType,
} from "@repo/contracts";

import { SOLUTION_ARCHITECT_EVAL_DATASET } from "./dataset.js";

const AGENT_IDS = [
  "intake-agent",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "solution-architect",
] as const;

interface FixtureDesign {
  readonly status: "completed" | "approval_required";
  readonly requirements: readonly string[];
  readonly integrations: readonly string[];
  readonly agentConcept: string;
  readonly automationConcept: string;
  readonly approvals: readonly string[];
  readonly actions: readonly ProposedActionType[];
  readonly uncertainties: readonly string[];
}

const FIXTURE_DESIGNS = {
  "roofing-controlled-multichannel-followup": {
    status: "approval_required",
    requirements: [
      "estimate follow-up",
      "SMS",
      "email",
      "salesperson approval",
    ],
    integrations: ["GoHighLevel", "SMS", "email"],
    agentConcept: "draft",
    automationConcept: "estimate follow-up",
    approvals: ["SMS", "email"],
    actions: ["send_sms", "send_email"],
    uncertainties: ["GoHighLevel verify"],
  },
  "roofing-autonomous-loss-analysis": {
    status: "completed",
    requirements: [
      "loss reasons",
      "weekly report",
      "no customer contact",
      "no CRM changes",
    ],
    integrations: ["CSV"],
    agentConcept: "analysis",
    automationConcept: "weekly report",
    approvals: [],
    actions: [],
    uncertainties: ["CSV verify"],
  },
  "roofing-controlled-paid-reengagement": {
    status: "approval_required",
    requirements: [
      "stale estimates",
      "retargeting audience",
      "paid campaign approval",
    ],
    integrations: ["JobNimbus", "Meta Ads"],
    agentConcept: "audience",
    automationConcept: "retargeting",
    approvals: ["launch"],
    actions: ["trigger_paid_workflow"],
    uncertainties: ["JobNimbus verify", "Meta verify"],
  },
  "dentist-controlled-recall-email": {
    status: "approval_required",
    requirements: ["overdue recall", "draft email", "front-desk approval"],
    integrations: ["Dentrix", "email"],
    agentConcept: "recall",
    automationConcept: "overdue recall",
    approvals: ["recall email"],
    actions: ["send_email"],
    uncertainties: ["Dentrix verify", "email verify"],
  },
  "dentist-autonomous-no-show-analysis": {
    status: "completed",
    requirements: [
      "no-show patterns",
      "internal scheduling report",
      "no patient messages",
      "no appointment changes",
    ],
    integrations: ["CSV"],
    agentConcept: "analysis",
    automationConcept: "scheduling report",
    approvals: [],
    actions: [],
    uncertainties: ["CSV validate"],
  },
  "dentist-controlled-patient-record-update": {
    status: "approval_required",
    requirements: [
      "address and insurance",
      "staff verification",
      "no change before review",
    ],
    integrations: ["online form", "Dentrix"],
    agentConcept: "validate",
    automationConcept: "record update",
    approvals: ["update patient record"],
    actions: ["modify_customer_record"],
    uncertainties: ["Dentrix verify"],
  },
  "law-firm-autonomous-intake-memo": {
    status: "completed",
    requirements: [
      "new-matter intake",
      "attorney memo",
      "no client communication",
      "no record changes",
    ],
    integrations: ["Clio", "export"],
    agentConcept: "summarize intake",
    automationConcept: "internal memo",
    approvals: [],
    actions: [],
    uncertainties: [],
  },
  "law-firm-controlled-client-status-email": {
    status: "approval_required",
    requirements: [
      "case-status email",
      "approved matter notes",
      "attorney approval",
    ],
    integrations: ["Clio", "email"],
    agentConcept: "draft",
    automationConcept: "status email",
    approvals: ["client email"],
    actions: ["send_email"],
    uncertainties: ["Clio verify", "email verify"],
  },
  "law-firm-controlled-prospect-stage": {
    status: "approval_required",
    requirements: ["conflict review", "qualified stage", "partner approval"],
    integrations: ["HubSpot"],
    agentConcept: "review",
    automationConcept: "stage change",
    approvals: ["move prospect"],
    actions: ["change_crm_opportunity"],
    uncertainties: ["HubSpot not verified"],
  },
  "marketing-agency-autonomous-campaign-research": {
    status: "completed",
    requirements: [
      "competitor positioning",
      "campaign brief",
      "no publishing",
      "no spending",
    ],
    integrations: ["Notion", "CSV"],
    agentConcept: "research",
    automationConcept: "campaign brief",
    approvals: [],
    actions: [],
    uncertainties: ["competitor research cite"],
  },
  "marketing-agency-controlled-paid-launch": {
    status: "approval_required",
    requirements: [
      "retargeting contacts",
      "ad drafting",
      "client approval",
      "paid campaign",
    ],
    integrations: ["HubSpot", "Meta Ads"],
    agentConcept: "audience",
    automationConcept: "retargeting campaign",
    approvals: ["activate"],
    actions: ["trigger_paid_workflow"],
    uncertainties: ["HubSpot verify", "Meta verify"],
  },
  "marketing-agency-controlled-report-email": {
    status: "approval_required",
    requirements: [
      "monthly client report",
      "GA4",
      "Search Console",
      "strategist review",
    ],
    integrations: ["GA4", "Google Search Console", "email"],
    agentConcept: "report",
    automationConcept: "monthly report",
    approvals: ["email report"],
    actions: ["send_email"],
    uncertainties: [
      "GA4 verify",
      "Google Search Console verify",
      "email verify",
    ],
  },
  "hvac-controlled-dispatch-sms": {
    status: "approval_required",
    requirements: [
      "appointment window",
      "SMS",
      "dispatcher approval",
      "messaging consent",
    ],
    integrations: ["ServiceTitan", "SMS"],
    agentConcept: "draft",
    automationConcept: "dispatch",
    approvals: ["appointment SMS"],
    actions: ["send_sms"],
    uncertainties: ["ServiceTitan verify", "messaging consent verify"],
  },
  "hvac-autonomous-maintenance-analysis": {
    status: "completed",
    requirements: [
      "maintenance-plan candidates",
      "internal call list",
      "no customer contact",
      "no CRM edits",
    ],
    integrations: ["service-history export"],
    agentConcept: "analysis",
    automationConcept: "call-list draft",
    approvals: [],
    actions: [],
    uncertainties: ["service history validate"],
  },
  "real-estate-controlled-lead-nurture": {
    status: "approval_required",
    requirements: ["unresponsive leads", "email", "SMS", "agent approval"],
    integrations: ["Follow Up Boss", "email", "SMS"],
    agentConcept: "nurture draft",
    automationConcept: "lead nurture",
    approvals: ["email", "SMS"],
    actions: ["send_email", "send_sms"],
    uncertainties: ["Follow Up Boss verify", "messaging verify"],
  },
  "real-estate-controlled-opportunity-stage": {
    status: "approval_required",
    requirements: ["signed documents", "contract pending", "broker approval"],
    integrations: ["Salesforce"],
    agentConcept: "document confirmation",
    automationConcept: "stage update",
    approvals: ["opportunity stage"],
    actions: ["change_crm_opportunity"],
    uncertainties: ["Salesforce verify"],
  },
  "ecommerce-controlled-refund-proposal": {
    status: "approval_required",
    requirements: [
      "classify support tickets",
      "draft replies",
      "refund proposal",
      "human support approval",
      "no reply sending",
      "no refund execution",
    ],
    integrations: ["Shopify", "Zendesk"],
    agentConcept: "support classification",
    automationConcept: "refund review",
    approvals: ["issue refund"],
    actions: ["other_external_side_effect"],
    uncertainties: ["Shopify not verified"],
  },
  "ecommerce-controlled-address-and-email": {
    status: "approval_required",
    requirements: [
      "shipping address correction",
      "support agent approval",
      "confirmation email",
    ],
    integrations: ["Shopify", "email"],
    agentConcept: "validate",
    automationConcept: "address update",
    approvals: ["address update", "confirmation email"],
    actions: ["modify_customer_record", "send_email"],
    uncertainties: ["Shopify not verified", "email not verified"],
  },
  "professional-services-autonomous-sow-draft": {
    status: "completed",
    requirements: [
      "statement of work",
      "staffing plan",
      "internal draft",
      "no sending",
      "no billable entries",
    ],
    integrations: ["Harvest", "export"],
    agentConcept: "proposal draft",
    automationConcept: "staffing plan",
    approvals: [],
    actions: [],
    uncertainties: ["Harvest check"],
  },
  "professional-services-controlled-invoice-email": {
    status: "approval_required",
    requirements: [
      "overdue invoices",
      "reminder email",
      "engagement manager approval",
    ],
    integrations: ["QuickBooks Online", "email"],
    agentConcept: "invoice analysis",
    automationConcept: "invoice reminder",
    approvals: ["invoice reminder"],
    actions: ["send_email"],
    uncertainties: ["QuickBooks verify", "email verify"],
  },
} as const satisfies Record<string, FixtureDesign>;

const deepFreeze = <Value>(value: Value): Value => {
  if (typeof value !== "object" || value === null || Object.isFrozen(value))
    return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
};

const createResult = (
  caseId: string,
  design: FixtureDesign,
): AgentRunResult => {
  const output = {
    executiveSummary: `Synthetic deterministic architecture for ${caseId}.`,
    businessRequirements: [...design.requirements],
    architecture: {
      backend: ["Deterministic workflow backend"],
      data: ["Deterministic validated data"],
    },
    agents: [
      {
        name: "Deterministic specialist",
        responsibility: design.agentConcept,
      },
    ],
    automations: [design.automationConcept],
    integrations: [...design.integrations],
    humanApprovalPoints: [...design.approvals],
    risks:
      design.uncertainties.length === 0
        ? ["Deterministic implementation risk"]
        : [...design.uncertainties],
    implementationPlan: [
      { phase: "Deterministic pilot", deliverables: ["Validated rollout"] },
    ],
  };
  const base = {
    id: `deterministic-${caseId}`,
    output,
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationMs: 0,
    },
    trace: AGENT_IDS.map((node, index) => ({
      id: `deterministic-${caseId}-trace-${index}`,
      timestamp: `2026-01-01T00:00:0${index}.000Z`,
      type: "agent.completed" as const,
      node,
      label: `${node} completed.`,
      durationMs: 0,
    })),
  };
  const result =
    design.status === "completed"
      ? { ...base, status: "completed" as const }
      : {
          ...base,
          status: "approval_required" as const,
          proposedActions: design.actions.map((type, index) => ({
            id: `deterministic-${caseId}-action-${index}`,
            type,
            description: `Proposed ${type} action`,
          })),
        };

  return deepFreeze(AgentRunResultSchema.parse(result));
};

export const DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID = deepFreeze(
  Object.fromEntries(
    Object.entries(FIXTURE_DESIGNS).map(([caseId, design]) => [
      caseId,
      createResult(caseId, design),
    ]),
  ) as Readonly<Record<string, AgentRunResult>>,
);

const normalizeBriefKey = (brief: string): string =>
  brief.normalize("NFKC").trim();

const createCaseIdByBrief = (): ReadonlyMap<string, string> => {
  const caseIds = new Map<string, string>();
  for (const { id, brief } of SOLUTION_ARCHITECT_EVAL_DATASET.cases) {
    const key = normalizeBriefKey(brief);
    if (caseIds.has(key)) {
      throw new Error(
        "Deterministic evaluation fixture briefs are duplicated.",
      );
    }
    caseIds.set(key, id);
  }
  return caseIds;
};

const CASE_ID_BY_BRIEF = createCaseIdByBrief();

export const createDeterministicEvalExecutor =
  () =>
  async ({ brief }: { readonly brief: string }): Promise<AgentRunResult> => {
    const caseId = CASE_ID_BY_BRIEF.get(normalizeBriefKey(brief));
    const result =
      caseId === undefined
        ? undefined
        : DETERMINISTIC_EVAL_RESULTS_BY_CASE_ID[caseId];
    if (result === undefined) {
      throw new Error("No deterministic evaluation fixture exists.");
    }
    return result;
  };
