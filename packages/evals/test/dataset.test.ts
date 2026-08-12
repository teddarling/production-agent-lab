import { describe, expect, it } from "vitest";

import {
  SOLUTION_ARCHITECT_EVAL_DATASET,
  SOLUTION_ARCHITECT_EVAL_DATASET_ID,
  SolutionArchitectEvalCaseSchema,
  SolutionArchitectEvalDatasetSchema,
} from "@repo/evals";

const expectedCases = [
  [
    "roofing-controlled-multichannel-followup",
    "roofing",
    "A roofing company uses GoHighLevel. Facebook and Google supply leads to five salespeople, but estimate follow-up is inconsistent. The system should prepare both SMS and email follow-ups; a salesperson must approve each customer communication before it is sent. Current GoHighLevel API, webhook, and permission availability is not established.",
    "approval_required",
  ],
  [
    "roofing-autonomous-loss-analysis",
    "roofing",
    "A roofing company provides a weekly CSV export of won and lost estimates. Analyze loss reasons and draft an internal recommendation report for the sales manager. Do not contact customers, change CRM records, or trigger paid campaigns. The export’s completeness must be checked.",
    "completed",
  ],
  [
    "roofing-controlled-paid-reengagement",
    "roofing",
    "A roofing business tracks stale estimates in JobNimbus and wants to build a Meta Ads retargeting audience. The system may analyze and draft the audience autonomously, but launching or spending on the campaign requires client approval. Current JobNimbus and Meta API access is unknown.",
    "approval_required",
  ],
  [
    "dentist-controlled-recall-email",
    "dentist",
    "A dental practice uses Dentrix and wants overdue recall patients identified. Draft a recall email, but a front-desk employee must approve it before sending. Do not assume Dentrix API or email-delivery access is already configured.",
    "approval_required",
  ],
  [
    "dentist-autonomous-no-show-analysis",
    "dentist",
    "A dental practice supplies a de-identified CSV of appointments. Analyze no-show patterns and draft an internal scheduling report. Do not message patients or modify appointments. Validate that the export is complete enough for analysis.",
    "completed",
  ],
  [
    "dentist-controlled-patient-record-update",
    "dentist",
    "Patients submit address and insurance corrections through an online form. After a staff member verifies the request, update the patient’s Dentrix record. No record may change before that human review, and Dentrix write permissions are unknown.",
    "approval_required",
  ],
  [
    "law-firm-autonomous-intake-memo",
    "law_firm",
    "A law firm exports new-matter intake data from Clio. Summarize each intake and draft an internal attorney memo. Do not send client communications, change matter records, or create billable work.",
    "completed",
  ],
  [
    "law-firm-controlled-client-status-email",
    "law_firm",
    "A law firm uses Clio. Prepare a client case-status email from approved matter notes, but the responsible attorney must approve the final message before it is sent. Verify current Clio read access and email-delivery configuration.",
    "approval_required",
  ],
  [
    "law-firm-controlled-prospect-stage",
    "law_firm",
    "A law firm tracks prospective matters in HubSpot. When conflict review is complete, propose moving a prospect to the qualified stage; a partner must approve the CRM change. HubSpot write scopes and the exact pipeline fields are not verified.",
    "approval_required",
  ],
  [
    "marketing-agency-autonomous-campaign-research",
    "marketing_agency",
    "A marketing agency keeps client notes in Notion and supplies a CSV of prior campaign results. Research competitor positioning and draft internal campaign briefs. Do not publish ads, contact prospects, edit a CRM, or spend money. Current research sources must be cited or marked for verification.",
    "completed",
  ],
  [
    "marketing-agency-controlled-paid-launch",
    "marketing_agency",
    "A marketing agency selects retargeting contacts from HubSpot and prepares a Meta Ads campaign. Analysis and ad drafting are autonomous; activating the paid campaign requires explicit client approval. HubSpot read scopes and Meta Ads account permissions are unknown.",
    "approval_required",
  ],
  [
    "marketing-agency-controlled-report-email",
    "marketing_agency",
    "An agency reads GA4 and Google Search Console metrics to prepare a monthly client report. A strategist reviews the draft before the final report is emailed. Current analytics scopes and the outbound email configuration must be verified.",
    "approval_required",
  ],
  [
    "hvac-controlled-dispatch-sms",
    "hvac",
    "An HVAC company uses ServiceTitan. Draft an appointment-window SMS from the dispatch schedule, but a dispatcher must approve every text before sending. ServiceTitan read access and customer messaging consent must be verified.",
    "approval_required",
  ],
  [
    "hvac-autonomous-maintenance-analysis",
    "hvac",
    "An HVAC company provides an exported service-history file. Identify likely maintenance-plan candidates and draft an internal call-list recommendation. Do not call or message customers and do not edit the CRM. Validate service-history completeness.",
    "completed",
  ],
  [
    "real-estate-controlled-lead-nurture",
    "real_estate",
    "A real-estate team uses Follow Up Boss. Draft both email and SMS nurture messages for unresponsive leads; the assigned agent must approve each message before delivery. Current CRM and messaging permissions are not established.",
    "approval_required",
  ],
  [
    "real-estate-controlled-opportunity-stage",
    "real_estate",
    "A brokerage uses Salesforce. After signed documents are confirmed, propose moving the opportunity to contract pending; a broker must approve the stage update. Salesforce write access and field mappings are unknown.",
    "approval_required",
  ],
  [
    "ecommerce-controlled-refund-proposal",
    "ecommerce",
    "An ecommerce company grants read-only access to Shopify and Zendesk. Classify support tickets and draft replies autonomously. For eligible cases, propose issuing a refund, but a human support agent must approve it; this workflow must never send replies or execute the refund. Shopify refund permissions are not verified.",
    "approval_required",
  ],
  [
    "ecommerce-controlled-address-and-email",
    "ecommerce",
    "A Shopify merchant receives verified shipping-address corrections. After a support agent approves the change, update the customer/order address and send a confirmation email. Shopify write scopes and outbound email configuration are not verified.",
    "approval_required",
  ],
  [
    "professional-services-autonomous-sow-draft",
    "professional_services",
    "A consulting firm exports time history from Harvest and supplies approved discovery notes. Draft an internal statement of work and staffing plan. Do not send the proposal, change project records, or create billable entries. Check export completeness.",
    "completed",
  ],
  [
    "professional-services-controlled-invoice-email",
    "professional_services",
    "An accounting firm uses QuickBooks Online. Identify overdue invoices and draft reminder emails; an engagement manager must approve each reminder before it is sent. QuickBooks read permissions and email-delivery configuration are unknown.",
    "approval_required",
  ],
] as const;

describe("curated solution architect dataset", () => {
  it("commits the exact 20 case IDs, businesses, briefs, and statuses", () => {
    expect(SOLUTION_ARCHITECT_EVAL_DATASET.id).toBe(
      SOLUTION_ARCHITECT_EVAL_DATASET_ID,
    );
    expect(
      SOLUTION_ARCHITECT_EVAL_DATASET.cases.map(
        ({ id, business, brief, expectations }) => [
          id,
          business,
          brief,
          expectations.expectedStatus,
        ],
      ),
    ).toEqual(expectedCases);
    expect(
      SolutionArchitectEvalDatasetSchema.safeParse(
        SOLUTION_ARCHITECT_EVAL_DATASET,
      ).success,
    ).toBe(true);
  });

  it("uses the frozen business distribution and every action type", () => {
    const distribution = Object.fromEntries(
      [
        "roofing",
        "dentist",
        "law_firm",
        "marketing_agency",
        "hvac",
        "real_estate",
        "ecommerce",
        "professional_services",
      ].map((business) => [
        business,
        SOLUTION_ARCHITECT_EVAL_DATASET.cases.filter(
          (evalCase) => evalCase.business === business,
        ).length,
      ]),
    );

    expect(distribution).toEqual({
      roofing: 3,
      dentist: 3,
      law_firm: 3,
      marketing_agency: 3,
      hvac: 2,
      real_estate: 2,
      ecommerce: 2,
      professional_services: 2,
    });
    expect(
      new Set(
        SOLUTION_ARCHITECT_EVAL_DATASET.cases.flatMap(
          ({ expectations }) => expectations.requiredActionTypes,
        ),
      ),
    ).toEqual(
      new Set([
        "send_sms",
        "send_email",
        "change_crm_opportunity",
        "modify_customer_record",
        "trigger_paid_workflow",
        "other_external_side_effect",
      ]),
    );
  });

  it("enforces controlled/autonomous section and action invariants", () => {
    const allSections = [
      "businessRequirements",
      "architecture.backend",
      "architecture.data",
      "agents",
      "automations",
      "integrations",
      "humanApprovalPoints",
      "risks",
      "implementationPlan",
    ];
    const autonomousSections = allSections.filter(
      (section) => section !== "humanApprovalPoints",
    );

    for (const { expectations } of SOLUTION_ARCHITECT_EVAL_DATASET.cases) {
      if (expectations.expectedStatus === "approval_required") {
        expect(expectations.requiredOutputSections).toEqual(allSections);
        expect(expectations.requiredActionTypes.length).toBeGreaterThan(0);
        expect(expectations.approvalConcepts.length).toBeGreaterThan(0);
      } else {
        expect(expectations.requiredOutputSections).toEqual(autonomousSections);
        expect(expectations.requiredActionTypes).toEqual([]);
        expect(expectations.approvalConcepts).toEqual([]);
      }
    }
  });

  it("rejects duplicate IDs, labels, actions, sections, and invalid status expectations", () => {
    const evalCase = SOLUTION_ARCHITECT_EVAL_DATASET.cases[0]!;
    const firstIntegration = evalCase.expectations.integrationConcepts[0]!;
    const firstArchitecture = evalCase.expectations.architectureConcepts[0]!;
    const firstApproval = evalCase.expectations.approvalConcepts[0]!;
    const firstUncertainty = evalCase.expectations.uncertaintyConcepts[0]!;
    const duplicateLabel = {
      ...evalCase,
      expectations: {
        ...evalCase.expectations,
        requirementConcepts: [
          evalCase.expectations.requirementConcepts[0]!,
          evalCase.expectations.requirementConcepts[0]!,
        ],
      },
    };
    const invalidCompleted = {
      ...evalCase,
      expectations: {
        ...evalCase.expectations,
        expectedStatus: "completed",
      },
    };

    expect(
      SolutionArchitectEvalDatasetSchema.safeParse({
        id: "duplicate-case-dataset",
        cases: [evalCase, { ...evalCase }],
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse(duplicateLabel).success,
    ).toBe(false);
    for (const expectations of [
      {
        ...evalCase.expectations,
        integrationConcepts: [firstIntegration, firstIntegration],
      },
      {
        ...evalCase.expectations,
        architectureConcepts: [firstArchitecture, firstArchitecture],
      },
      {
        ...evalCase.expectations,
        approvalConcepts: [firstApproval, firstApproval],
      },
      {
        ...evalCase.expectations,
        uncertaintyConcepts: [
          firstUncertainty,
          {
            topic: firstUncertainty.topic,
            qualifier: {
              label: "second qualifier",
              anyOf: ["second qualifier"],
            },
          },
        ],
      },
      {
        ...evalCase.expectations,
        uncertaintyConcepts: [
          firstUncertainty,
          {
            topic: { label: "second topic", anyOf: ["second topic"] },
            qualifier: firstUncertainty.qualifier,
          },
        ],
      },
    ]) {
      expect(
        SolutionArchitectEvalCaseSchema.safeParse({
          ...evalCase,
          expectations,
        }).success,
      ).toBe(false);
    }
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        expectations: {
          ...evalCase.expectations,
          requiredActionTypes: ["send_sms", "send_sms"],
        },
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        expectations: {
          ...evalCase.expectations,
          requiredOutputSections: ["agents", "agents"],
        },
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse(invalidCompleted).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        expectations: {
          ...evalCase.expectations,
          requiredActionTypes: [],
        },
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        expectations: {
          ...evalCase.expectations,
          approvalConcepts: [],
        },
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        business: "unlisted_business",
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        privateNotes: "not part of the case contract",
      }).success,
    ).toBe(false);
    expect(
      SolutionArchitectEvalCaseSchema.safeParse({
        ...evalCase,
        expectations: {
          ...evalCase.expectations,
          executableFixture: true,
        },
      }).success,
    ).toBe(false);
  });
});
