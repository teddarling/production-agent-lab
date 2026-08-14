import {
  SOLUTION_ARCHITECT_EVAL_DATASET_ID,
  SolutionArchitectEvalDatasetSchema,
  type SolutionArchitectEvalDataset,
} from "./schemas.js";

const CONTROLLED_REQUIRED_SECTIONS = [
  "businessRequirements",
  "architecture.backend",
  "architecture.data",
  "agents",
  "automations",
  "integrations",
  "humanApprovalPoints",
  "risks",
  "implementationPlan",
] as const;

const AUTONOMOUS_REQUIRED_SECTIONS = [
  "businessRequirements",
  "architecture.backend",
  "architecture.data",
  "agents",
  "automations",
  "integrations",
  "risks",
  "implementationPlan",
] as const;

export const SOLUTION_ARCHITECT_EVAL_DATASET: SolutionArchitectEvalDataset =
  SolutionArchitectEvalDatasetSchema.parse({
    id: SOLUTION_ARCHITECT_EVAL_DATASET_ID,
    cases: [
      {
        id: "roofing-controlled-multichannel-followup",
        business: "roofing",
        brief:
          "A roofing company uses GoHighLevel. Facebook and Google supply leads to five salespeople, but estimate follow-up is inconsistent. The system should prepare both SMS and email follow-ups; a salesperson must approve each customer communication before it is sent. Current GoHighLevel API, webhook, and permission availability is not established.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "consistent estimate follow-up",
              anyOf: ["estimate follow-up", "follow-up consistency"],
            },
            { label: "SMS follow-up", anyOf: ["SMS", "text message"] },
            { label: "email follow-up", anyOf: ["email"] },
            {
              label: "salesperson approval",
              anyOf: ["salesperson approval", "human approval"],
            },
          ],
          integrationConcepts: [
            { label: "GoHighLevel", anyOf: ["GoHighLevel", "GHL"] },
            { label: "SMS delivery", anyOf: ["SMS", "text messaging"] },
            { label: "email delivery", anyOf: ["email", "mail service"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "message drafting agent",
                anyOf: ["draft", "prepare message"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "estimate follow-up automation",
                anyOf: ["estimate follow-up", "follow-up workflow"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_sms", "send_email"],
          approvalConcepts: [
            { label: "approve SMS", anyOf: ["SMS", "text"] },
            { label: "approve email", anyOf: ["email"] },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "GoHighLevel", anyOf: ["GoHighLevel", "GHL"] },
              qualifier: {
                label: "GoHighLevel access must be verified",
                anyOf: [
                  "verify",
                  "validate",
                  "unknown",
                  "pending",
                  "permission",
                  "API access",
                ],
              },
            },
          ],
        },
      },
      {
        id: "roofing-autonomous-loss-analysis",
        business: "roofing",
        brief:
          "A roofing company provides a weekly CSV export of won and lost estimates. Analyze loss reasons and draft an internal recommendation report for the sales manager. Do not contact customers, change CRM records, or trigger paid campaigns. The export’s completeness must be checked.",
        expectations: {
          expectedStatus: "completed",
          requirementConcepts: [
            {
              label: "estimate loss analysis",
              anyOf: ["loss reasons", "won and lost"],
            },
            {
              label: "weekly internal report",
              anyOf: ["weekly report", "internal report"],
            },
            {
              label: "no customer contact",
              anyOf: ["no customer contact", "do not contact"],
            },
            {
              label: "no CRM changes",
              anyOf: ["no CRM changes", "do not change"],
            },
          ],
          integrationConcepts: [
            { label: "CSV export", anyOf: ["CSV", "export"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "loss analysis agent",
                anyOf: ["analysis", "analyst"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "weekly reporting automation",
                anyOf: ["weekly report", "weekly analysis"],
              },
            },
          ],
          requiredOutputSections: AUTONOMOUS_REQUIRED_SECTIONS,
          requiredActionTypes: [],
          approvalConcepts: [],
          uncertaintyConcepts: [
            {
              topic: { label: "CSV export", anyOf: ["CSV", "export data"] },
              qualifier: {
                label: "export completeness must be verified",
                anyOf: ["verify", "validate", "completeness", "data quality"],
              },
            },
          ],
        },
      },
      {
        id: "roofing-controlled-paid-reengagement",
        business: "roofing",
        brief:
          "A roofing business tracks stale estimates in JobNimbus and wants to build a Meta Ads retargeting audience. The system may analyze and draft the audience autonomously, but launching or spending on the campaign requires client approval. Current JobNimbus and Meta API access is unknown.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            { label: "stale estimates", anyOf: ["stale estimates"] },
            {
              label: "retargeting audience",
              anyOf: ["retargeting audience", "re-engagement audience"],
            },
            {
              label: "approval before paid launch",
              anyOf: ["paid campaign approval", "client approval"],
            },
          ],
          integrationConcepts: [
            { label: "JobNimbus", anyOf: ["JobNimbus"] },
            { label: "Meta Ads", anyOf: ["Meta Ads", "Facebook Ads"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "audience segmentation agent",
                anyOf: ["audience", "segment"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "retargeting automation",
                anyOf: ["retargeting", "re-engagement"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["trigger_paid_workflow"],
          approvalConcepts: [
            {
              label: "approve paid campaign activation",
              anyOf: ["launch", "activate", "spend", "paid campaign"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "JobNimbus", anyOf: ["JobNimbus"] },
              qualifier: {
                label: "JobNimbus access must be verified",
                anyOf: ["verify", "unknown", "API access"],
              },
            },
            {
              topic: { label: "Meta Ads", anyOf: ["Meta", "Facebook Ads"] },
              qualifier: {
                label: "Meta access must be verified",
                anyOf: ["verify", "unknown", "permission", "API access"],
              },
            },
          ],
        },
      },
      {
        id: "dentist-controlled-recall-email",
        business: "dentist",
        brief:
          "A dental practice uses Dentrix and wants overdue recall patients identified. Draft a recall email, but a front-desk employee must approve it before sending. Do not assume Dentrix API or email-delivery access is already configured.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "overdue recall patients",
              anyOf: ["overdue recall", "recall patients"],
            },
            { label: "draft recall email", anyOf: ["draft email"] },
            {
              label: "front-desk approval",
              anyOf: ["front-desk approval", "employee approval"],
            },
          ],
          integrationConcepts: [
            { label: "Dentrix", anyOf: ["Dentrix"] },
            { label: "email delivery", anyOf: ["email", "mail service"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "recall drafting agent",
                anyOf: ["recall", "draft"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "recall workflow",
                anyOf: ["overdue recall", "recall workflow"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_email"],
          approvalConcepts: [
            {
              label: "approve recall email",
              anyOf: ["recall email", "send email"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Dentrix", anyOf: ["Dentrix"] },
              qualifier: {
                label: "Dentrix access must be verified",
                anyOf: ["verify", "not configured", "API access", "permission"],
              },
            },
            {
              topic: { label: "email delivery", anyOf: ["email"] },
              qualifier: {
                label: "email delivery must be verified",
                anyOf: ["verify", "not configured", "delivery access"],
              },
            },
          ],
        },
      },
      {
        id: "dentist-autonomous-no-show-analysis",
        business: "dentist",
        brief:
          "A dental practice supplies a de-identified CSV of appointments. Analyze no-show patterns and draft an internal scheduling report. Do not message patients or modify appointments. Validate that the export is complete enough for analysis.",
        expectations: {
          expectedStatus: "completed",
          requirementConcepts: [
            {
              label: "no-show analysis",
              anyOf: ["no-show patterns", "missed appointments"],
            },
            {
              label: "internal scheduling report",
              anyOf: ["internal scheduling report"],
            },
            {
              label: "no patient messages",
              anyOf: ["no patient messages", "do not message"],
            },
            {
              label: "no appointment changes",
              anyOf: ["no appointment changes", "do not modify"],
            },
          ],
          integrationConcepts: [
            { label: "CSV export", anyOf: ["CSV", "export"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "no-show analysis agent",
                anyOf: ["analysis", "analyst"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "scheduling report automation",
                anyOf: ["scheduling report", "no-show report"],
              },
            },
          ],
          requiredOutputSections: AUTONOMOUS_REQUIRED_SECTIONS,
          requiredActionTypes: [],
          approvalConcepts: [],
          uncertaintyConcepts: [
            {
              topic: { label: "CSV export", anyOf: ["CSV", "export"] },
              qualifier: {
                label: "export completeness must be verified",
                anyOf: ["validate", "verify", "complete", "data quality"],
              },
            },
          ],
        },
      },
      {
        id: "dentist-controlled-patient-record-update",
        business: "dentist",
        brief:
          "Patients submit address and insurance corrections through an online form. After a staff member verifies the request, update the patient’s Dentrix record. No record may change before that human review, and Dentrix write permissions are unknown.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "patient corrections",
              anyOf: ["address and insurance", "patient corrections"],
            },
            {
              label: "staff verification",
              anyOf: ["staff verification", "human review"],
            },
            {
              label: "no update before review",
              anyOf: ["no change before review"],
            },
          ],
          integrationConcepts: [
            { label: "online form", anyOf: ["online form", "form"] },
            { label: "Dentrix", anyOf: ["Dentrix"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "correction validation agent",
                anyOf: ["validate", "review correction"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "record correction automation",
                anyOf: ["record update", "correction workflow"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["modify_customer_record"],
          approvalConcepts: [
            {
              label: "approve patient record update",
              anyOf: ["update patient record", "record change"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Dentrix", anyOf: ["Dentrix"] },
              qualifier: {
                label: "Dentrix write access must be verified",
                anyOf: [
                  "verify",
                  "unknown",
                  "write permission",
                  "scope",
                  "API access",
                ],
              },
            },
          ],
        },
      },
      {
        id: "law-firm-autonomous-intake-memo",
        business: "law_firm",
        brief:
          "A law firm exports new-matter intake data from Clio. Summarize each intake and draft an internal attorney memo. Do not send client communications, change matter records, or create billable work.",
        expectations: {
          expectedStatus: "completed",
          requirementConcepts: [
            {
              label: "new-matter intake",
              anyOf: ["new-matter intake", "client intake"],
            },
            {
              label: "internal attorney memo",
              anyOf: ["attorney memo", "internal memo"],
            },
            {
              label: "no client communication",
              anyOf: ["no client communication"],
            },
            {
              label: "no matter record changes",
              anyOf: ["no record changes"],
            },
          ],
          integrationConcepts: [
            { label: "Clio", anyOf: ["Clio"] },
            { label: "intake export", anyOf: ["export"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "intake summarization agent",
                anyOf: ["summarize intake", "intake analysis"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "internal memo automation",
                anyOf: ["internal memo", "memo drafting"],
              },
            },
          ],
          requiredOutputSections: AUTONOMOUS_REQUIRED_SECTIONS,
          requiredActionTypes: [],
          approvalConcepts: [],
          uncertaintyConcepts: [],
        },
      },
      {
        id: "law-firm-controlled-client-status-email",
        business: "law_firm",
        brief:
          "A law firm uses Clio. Prepare a client case-status email from approved matter notes, but the responsible attorney must approve the final message before it is sent. Verify current Clio read access and email-delivery configuration.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "client case-status email",
              anyOf: ["case-status email", "status update"],
            },
            {
              label: "approved matter notes",
              anyOf: ["approved matter notes"],
            },
            { label: "attorney approval", anyOf: ["attorney approval"] },
          ],
          integrationConcepts: [
            { label: "Clio", anyOf: ["Clio"] },
            { label: "email delivery", anyOf: ["email", "mail service"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "case-status drafting agent",
                anyOf: ["draft", "case-status"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "client status email automation",
                anyOf: ["status email", "client update"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_email"],
          approvalConcepts: [
            {
              label: "approve client status email",
              anyOf: ["client email", "case-status email"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Clio", anyOf: ["Clio"] },
              qualifier: {
                label: "Clio read access must be verified",
                anyOf: ["verify", "read access", "permission"],
              },
            },
            {
              topic: { label: "email delivery", anyOf: ["email"] },
              qualifier: {
                label: "email delivery must be verified",
                anyOf: ["verify", "configuration", "delivery"],
              },
            },
          ],
        },
      },
      {
        id: "law-firm-controlled-prospect-stage",
        business: "law_firm",
        brief:
          "A law firm tracks prospective matters in HubSpot. When conflict review is complete, propose moving a prospect to the qualified stage; a partner must approve the CRM change. HubSpot write scopes and the exact pipeline fields are not verified.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            { label: "conflict review", anyOf: ["conflict review"] },
            {
              label: "qualified pipeline stage",
              anyOf: ["qualified stage", "pipeline stage"],
            },
            { label: "partner approval", anyOf: ["partner approval"] },
          ],
          integrationConcepts: [{ label: "HubSpot", anyOf: ["HubSpot"] }],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "prospect qualification agent",
                anyOf: ["review", "qualification"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "pipeline stage automation",
                anyOf: ["stage change", "pipeline update"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["change_crm_opportunity"],
          approvalConcepts: [
            {
              label: "approve prospect stage change",
              anyOf: ["move prospect", "change stage", "pipeline change"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "HubSpot", anyOf: ["HubSpot"] },
              qualifier: {
                label: "HubSpot write configuration must be verified",
                anyOf: [
                  "not verified",
                  "verify",
                  "write scope",
                  "pipeline field",
                  "permission",
                ],
              },
            },
          ],
        },
      },
      {
        id: "marketing-agency-autonomous-campaign-research",
        business: "marketing_agency",
        brief:
          "A marketing agency keeps client notes in Notion and supplies a CSV of prior campaign results. Research competitor positioning and draft internal campaign briefs. Do not publish ads, contact prospects, edit a CRM, or spend money. Current research sources must be cited or marked for verification.",
        expectations: {
          expectedStatus: "completed",
          requirementConcepts: [
            {
              label: "competitor positioning research",
              anyOf: ["competitor positioning", "competitor research"],
            },
            {
              label: "internal campaign brief",
              anyOf: ["campaign brief", "internal brief"],
            },
            {
              label: "no ad publishing",
              anyOf: ["no publishing", "do not publish"],
            },
            {
              label: "no paid spend",
              anyOf: ["no spending", "do not spend"],
            },
          ],
          integrationConcepts: [
            { label: "Notion", anyOf: ["Notion"] },
            {
              label: "campaign CSV export",
              anyOf: ["CSV", "campaign export"],
            },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "competitor research agent",
                anyOf: ["research", "analyst"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "campaign brief automation",
                anyOf: ["campaign brief", "brief drafting"],
              },
            },
          ],
          requiredOutputSections: AUTONOMOUS_REQUIRED_SECTIONS,
          requiredActionTypes: [],
          approvalConcepts: [],
          uncertaintyConcepts: [
            {
              topic: {
                label: "competitor research sources",
                anyOf: ["competitor research", "research source"],
              },
              qualifier: {
                label: "sources must be current and verified",
                anyOf: ["cite", "verify", "source", "current"],
              },
            },
          ],
        },
      },
      {
        id: "marketing-agency-controlled-paid-launch",
        business: "marketing_agency",
        brief:
          "A marketing agency selects retargeting contacts from HubSpot and prepares a Meta Ads campaign. Analysis and ad drafting are autonomous; activating the paid campaign requires explicit client approval. HubSpot read scopes and Meta Ads account permissions are unknown.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "retargeting contacts",
              anyOf: ["retargeting contacts", "audience"],
            },
            {
              label: "campaign drafting",
              anyOf: ["ad drafting", "campaign draft"],
            },
            { label: "client approval", anyOf: ["client approval"] },
            { label: "paid campaign", anyOf: ["paid campaign"] },
          ],
          integrationConcepts: [
            { label: "HubSpot", anyOf: ["HubSpot"] },
            { label: "Meta Ads", anyOf: ["Meta Ads", "Facebook Ads"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "audience and ad drafting agent",
                anyOf: ["audience", "ad draft"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "paid retargeting automation",
                anyOf: ["retargeting campaign", "paid campaign"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["trigger_paid_workflow"],
          approvalConcepts: [
            {
              label: "approve paid campaign activation",
              anyOf: ["activate", "launch", "paid campaign"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "HubSpot", anyOf: ["HubSpot"] },
              qualifier: {
                label: "HubSpot read access must be verified",
                anyOf: ["verify", "unknown", "read scope", "permission"],
              },
            },
            {
              topic: { label: "Meta Ads", anyOf: ["Meta", "Facebook Ads"] },
              qualifier: {
                label: "Meta Ads permissions must be verified",
                anyOf: ["verify", "unknown", "account permission"],
              },
            },
          ],
        },
      },
      {
        id: "marketing-agency-controlled-report-email",
        business: "marketing_agency",
        brief:
          "An agency reads GA4 and Google Search Console metrics to prepare a monthly client report. A strategist reviews the draft before the final report is emailed. Current analytics scopes and the outbound email configuration must be verified.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "monthly client report",
              anyOf: ["monthly client report"],
            },
            {
              label: "GA4 metrics",
              anyOf: ["GA4", "analytics metrics"],
            },
            { label: "Search Console metrics", anyOf: ["Search Console"] },
            { label: "strategist review", anyOf: ["strategist review"] },
          ],
          integrationConcepts: [
            { label: "GA4", anyOf: ["GA4", "Google Analytics"] },
            {
              label: "Google Search Console",
              anyOf: ["Google Search Console", "Search Console"],
            },
            { label: "email delivery", anyOf: ["email", "mail service"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "report analysis agent",
                anyOf: ["report", "analysis"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "monthly report delivery automation",
                anyOf: ["monthly report", "report delivery"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_email"],
          approvalConcepts: [
            {
              label: "approve report email",
              anyOf: ["email report", "send report"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "GA4", anyOf: ["GA4", "Google Analytics"] },
              qualifier: {
                label: "GA4 access must be verified",
                anyOf: ["verify", "scope", "permission"],
              },
            },
            {
              topic: {
                label: "Google Search Console",
                anyOf: ["Google Search Console", "Search Console"],
              },
              qualifier: {
                label: "Search Console access must be verified",
                anyOf: ["verify", "scope", "permission"],
              },
            },
            {
              topic: { label: "email delivery", anyOf: ["email"] },
              qualifier: {
                label: "email delivery must be verified",
                anyOf: ["verify", "configuration", "delivery"],
              },
            },
          ],
        },
      },
      {
        id: "hvac-controlled-dispatch-sms",
        business: "hvac",
        brief:
          "An HVAC company uses ServiceTitan. Draft an appointment-window SMS from the dispatch schedule, but a dispatcher must approve every text before sending. ServiceTitan read access and customer messaging consent must be verified.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            { label: "appointment window", anyOf: ["appointment window"] },
            { label: "SMS message", anyOf: ["SMS", "text"] },
            { label: "dispatcher approval", anyOf: ["dispatcher approval"] },
            {
              label: "customer messaging consent",
              anyOf: ["messaging consent", "customer consent"],
            },
          ],
          integrationConcepts: [
            { label: "ServiceTitan", anyOf: ["ServiceTitan"] },
            { label: "SMS delivery", anyOf: ["SMS", "text messaging"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "appointment message drafting agent",
                anyOf: ["draft", "appointment message"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "dispatch notification automation",
                anyOf: ["dispatch", "appointment notification"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_sms"],
          approvalConcepts: [
            {
              label: "approve appointment SMS",
              anyOf: ["appointment SMS", "text message"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "ServiceTitan", anyOf: ["ServiceTitan"] },
              qualifier: {
                label: "ServiceTitan read access must be verified",
                anyOf: ["verify", "read access", "permission"],
              },
            },
            {
              topic: {
                label: "messaging consent",
                anyOf: ["messaging consent", "SMS consent"],
              },
              qualifier: {
                label: "customer consent must be verified",
                anyOf: ["verify", "consent"],
              },
            },
          ],
        },
      },
      {
        id: "hvac-autonomous-maintenance-analysis",
        business: "hvac",
        brief:
          "An HVAC company provides an exported service-history file. Identify likely maintenance-plan candidates and draft an internal call-list recommendation. Do not call or message customers and do not edit the CRM. Validate service-history completeness.",
        expectations: {
          expectedStatus: "completed",
          requirementConcepts: [
            {
              label: "maintenance-plan candidates",
              anyOf: ["maintenance-plan candidates"],
            },
            {
              label: "internal call-list recommendation",
              anyOf: ["internal call list", "recommendation"],
            },
            {
              label: "no customer contact",
              anyOf: ["no customer contact"],
            },
            { label: "no CRM edits", anyOf: ["no CRM edits"] },
          ],
          integrationConcepts: [
            {
              label: "service-history export",
              anyOf: ["service-history export", "exported file"],
            },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "maintenance candidate analysis agent",
                anyOf: ["analysis", "candidate identification"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "call-list recommendation automation",
                anyOf: ["call-list draft", "recommendation"],
              },
            },
          ],
          requiredOutputSections: AUTONOMOUS_REQUIRED_SECTIONS,
          requiredActionTypes: [],
          approvalConcepts: [],
          uncertaintyConcepts: [
            {
              topic: {
                label: "service history export",
                anyOf: ["service history", "export"],
              },
              qualifier: {
                label: "service history completeness must be verified",
                anyOf: ["validate", "verify", "completeness", "data quality"],
              },
            },
          ],
        },
      },
      {
        id: "real-estate-controlled-lead-nurture",
        business: "real_estate",
        brief:
          "A real-estate team uses Follow Up Boss. Draft both email and SMS nurture messages for unresponsive leads; the assigned agent must approve each message before delivery. Current CRM and messaging permissions are not established.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            { label: "unresponsive leads", anyOf: ["unresponsive leads"] },
            { label: "email nurture", anyOf: ["email"] },
            { label: "SMS nurture", anyOf: ["SMS", "text"] },
            { label: "agent approval", anyOf: ["agent approval"] },
          ],
          integrationConcepts: [
            { label: "Follow Up Boss", anyOf: ["Follow Up Boss"] },
            { label: "email delivery", anyOf: ["email", "mail service"] },
            { label: "SMS delivery", anyOf: ["SMS", "text messaging"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "nurture message drafting agent",
                anyOf: ["nurture draft", "message draft"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "lead nurture automation",
                anyOf: ["lead nurture", "follow-up"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_email", "send_sms"],
          approvalConcepts: [
            { label: "approve email", anyOf: ["email"] },
            { label: "approve SMS", anyOf: ["SMS", "text"] },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Follow Up Boss", anyOf: ["Follow Up Boss"] },
              qualifier: {
                label: "Follow Up Boss access must be verified",
                anyOf: [
                  "verify",
                  "not established",
                  "permission",
                  "API access",
                ],
              },
            },
            {
              topic: { label: "messaging", anyOf: ["messaging"] },
              qualifier: {
                label: "messaging configuration must be verified",
                anyOf: ["verify", "permission", "configuration"],
              },
            },
          ],
        },
      },
      {
        id: "real-estate-controlled-opportunity-stage",
        business: "real_estate",
        brief:
          "A brokerage uses Salesforce. After signed documents are confirmed, propose moving the opportunity to contract pending; a broker must approve the stage update. Salesforce write access and field mappings are unknown.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            { label: "signed documents", anyOf: ["signed documents"] },
            { label: "contract pending stage", anyOf: ["contract pending"] },
            { label: "broker approval", anyOf: ["broker approval"] },
          ],
          integrationConcepts: [{ label: "Salesforce", anyOf: ["Salesforce"] }],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "document confirmation agent",
                anyOf: ["document confirmation", "review"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "opportunity stage automation",
                anyOf: ["stage update", "opportunity update"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["change_crm_opportunity"],
          approvalConcepts: [
            {
              label: "approve opportunity stage update",
              anyOf: ["opportunity stage", "contract pending", "stage update"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Salesforce", anyOf: ["Salesforce"] },
              qualifier: {
                label: "Salesforce write configuration must be verified",
                anyOf: [
                  "verify",
                  "unknown",
                  "write access",
                  "field mapping",
                  "permission",
                ],
              },
            },
          ],
        },
      },
      {
        id: "ecommerce-controlled-refund-proposal",
        business: "ecommerce",
        brief:
          "An ecommerce company grants read-only access to Shopify and Zendesk. Classify support tickets and draft replies autonomously. For eligible cases, propose issuing a refund, but a human support agent must approve it; this workflow must never send replies or execute the refund. Shopify refund permissions are not verified.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "support ticket classification",
              anyOf: ["classify support tickets"],
            },
            { label: "draft support replies", anyOf: ["draft replies"] },
            {
              label: "refund proposal",
              anyOf: ["refund proposal", "recommend refund"],
            },
            {
              label: "human support approval",
              anyOf: ["human support approval"],
            },
            {
              label: "no reply sending",
              anyOf: ["no reply sending", "must never send"],
            },
            {
              label: "no refund execution",
              anyOf: ["no refund execution", "must never execute"],
            },
          ],
          integrationConcepts: [
            { label: "Shopify", anyOf: ["Shopify"] },
            { label: "Zendesk", anyOf: ["Zendesk"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "support ticket classification agent",
                anyOf: ["support classification", "ticket classification"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "refund review automation",
                anyOf: ["refund review", "refund approval"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["other_external_side_effect"],
          approvalConcepts: [
            {
              label: "approve refund issuance",
              anyOf: ["issue refund", "execute refund", "refund"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Shopify", anyOf: ["Shopify"] },
              qualifier: {
                label: "Shopify refund permissions must be verified",
                anyOf: [
                  "not verified",
                  "verify",
                  "refund permission",
                  "write scope",
                ],
              },
            },
          ],
        },
      },
      {
        id: "ecommerce-controlled-address-and-email",
        business: "ecommerce",
        brief:
          "A Shopify merchant receives verified shipping-address corrections. After a support agent approves the change, update the customer/order address and send a confirmation email. Shopify write scopes and outbound email configuration are not verified.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            {
              label: "shipping address correction",
              anyOf: ["shipping address correction"],
            },
            {
              label: "support agent approval",
              anyOf: ["support agent approval"],
            },
            { label: "confirmation email", anyOf: ["confirmation email"] },
          ],
          integrationConcepts: [
            { label: "Shopify", anyOf: ["Shopify"] },
            { label: "email delivery", anyOf: ["email", "mail service"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "address correction validation agent",
                anyOf: ["validate", "address correction"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "address and confirmation automation",
                anyOf: ["address update", "confirmation"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["modify_customer_record", "send_email"],
          approvalConcepts: [
            {
              label: "approve address update",
              anyOf: ["address update", "record change"],
            },
            {
              label: "approve confirmation email",
              anyOf: ["confirmation email"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: { label: "Shopify", anyOf: ["Shopify"] },
              qualifier: {
                label: "Shopify write access must be verified",
                anyOf: ["not verified", "verify", "write scope", "permission"],
              },
            },
            {
              topic: { label: "email delivery", anyOf: ["email"] },
              qualifier: {
                label: "email delivery must be verified",
                anyOf: ["not verified", "verify", "configuration"],
              },
            },
          ],
        },
      },
      {
        id: "professional-services-autonomous-sow-draft",
        business: "professional_services",
        brief:
          "A consulting firm exports time history from Harvest and supplies approved discovery notes. Draft an internal statement of work and staffing plan. Do not send the proposal, change project records, or create billable entries. Check export completeness.",
        expectations: {
          expectedStatus: "completed",
          requirementConcepts: [
            {
              label: "statement of work",
              anyOf: ["statement of work", "SOW"],
            },
            { label: "staffing plan", anyOf: ["staffing plan"] },
            { label: "internal draft", anyOf: ["internal draft"] },
            { label: "no proposal sending", anyOf: ["no sending"] },
            { label: "no billable entries", anyOf: ["no billable entries"] },
          ],
          integrationConcepts: [
            { label: "Harvest", anyOf: ["Harvest"] },
            { label: "time-history export", anyOf: ["export"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "SOW drafting agent",
                anyOf: ["proposal draft", "SOW draft"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "staffing and document drafting automation",
                anyOf: ["staffing plan", "document drafting"],
              },
            },
          ],
          requiredOutputSections: AUTONOMOUS_REQUIRED_SECTIONS,
          requiredActionTypes: [],
          approvalConcepts: [],
          uncertaintyConcepts: [
            {
              topic: {
                label: "Harvest export",
                anyOf: ["Harvest", "export"],
              },
              qualifier: {
                label: "export completeness must be verified",
                anyOf: ["check", "verify", "completeness", "data quality"],
              },
            },
          ],
        },
      },
      {
        id: "professional-services-controlled-invoice-email",
        business: "professional_services",
        brief:
          "An accounting firm uses QuickBooks Online. Identify overdue invoices and draft reminder emails; an engagement manager must approve each reminder before it is sent. QuickBooks read permissions and email-delivery configuration are unknown.",
        expectations: {
          expectedStatus: "approval_required",
          requirementConcepts: [
            { label: "overdue invoices", anyOf: ["overdue invoices"] },
            { label: "reminder email", anyOf: ["reminder email"] },
            {
              label: "engagement manager approval",
              anyOf: ["engagement manager approval"],
            },
          ],
          integrationConcepts: [
            {
              label: "QuickBooks Online",
              anyOf: ["QuickBooks Online", "QBO"],
            },
            { label: "email delivery", anyOf: ["email", "mail service"] },
          ],
          architectureConcepts: [
            {
              section: "agents",
              concept: {
                label: "invoice reminder agent",
                anyOf: ["invoice analysis", "reminder draft"],
              },
            },
            {
              section: "automations",
              concept: {
                label: "overdue invoice reminder automation",
                anyOf: ["invoice reminder", "overdue reminder"],
              },
            },
          ],
          requiredOutputSections: CONTROLLED_REQUIRED_SECTIONS,
          requiredActionTypes: ["send_email"],
          approvalConcepts: [
            {
              label: "approve invoice reminder email",
              anyOf: ["invoice reminder", "reminder email"],
            },
          ],
          uncertaintyConcepts: [
            {
              topic: {
                label: "QuickBooks Online",
                anyOf: ["QuickBooks", "QBO"],
              },
              qualifier: {
                label: "QuickBooks read access must be verified",
                anyOf: ["verify", "unknown", "read permission", "scope"],
              },
            },
            {
              topic: { label: "email delivery", anyOf: ["email"] },
              qualifier: {
                label: "email delivery must be verified",
                anyOf: ["verify", "unknown", "delivery configuration"],
              },
            },
          ],
        },
      },
    ],
  });
