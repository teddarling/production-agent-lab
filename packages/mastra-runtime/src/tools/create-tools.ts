import { createTool } from "@mastra/core/tools";

import type { CapabilityRecord } from "../tool-dependencies.js";
import type { SolutionArchitectToolDependencies } from "../tool-dependencies.js";
import { recordToolCompleted, recordToolStarted } from "../run-metrics.js";
import { demoCapabilityResearchService } from "./demo-catalog.js";
import {
  CapabilityRecordSchema,
  CapabilityRecordsSchema,
  EstimateAutomationComplexityInputSchema,
  EstimateAutomationComplexityOutputSchema,
  InspectIntegrationRequirementsInputSchema,
  InspectIntegrationRequirementsOutputSchema,
  LookupPlatformCapabilityInputSchema,
  LookupPlatformCapabilityOutputSchema,
  SearchCrmCapabilitiesInputSchema,
  SearchCrmCapabilitiesOutputSchema,
  type CandidateAction,
  type EstimateAutomationComplexityInput,
  type InspectIntegrationRequirementsInput,
} from "./schemas.js";

const CAPABILITY_UNAVAILABLE = {
  status: "unavailable",
  executionClass: "research",
  code: "CAPABILITY_SOURCE_UNAVAILABLE",
  message: "Capability research is unavailable.",
  requiresVerification: true,
} as const;

const observeTool = async <Result>(
  toolId:
    | "search_crm_capabilities"
    | "lookup_platform_capability"
    | "inspect_integration_requirements"
    | "estimate_automation_complexity",
  execute: () => Promise<Result> | Result,
): Promise<Result> => {
  const metric = recordToolStarted(toolId);
  try {
    return await execute();
  } finally {
    recordToolCompleted(metric);
  }
};

const requiresVerification = (records: readonly CapabilityRecord[]): boolean =>
  records.length === 0 ||
  records.some(({ support }) => support === "partial" || support === "unknown");

const withoutClass = <Action extends CandidateAction>({
  type,
  description,
}: Action): { type: Action["type"]; description: string } => ({
  type,
  description,
});

const partitionActions = (actions: readonly CandidateAction[]) => ({
  autonomous: actions
    .filter(
      (action): action is Extract<CandidateAction, { class: "autonomous" }> =>
        action.class === "autonomous",
    )
    .map(withoutClass),
  consequential: actions
    .filter(
      (
        action,
      ): action is Extract<CandidateAction, { class: "consequential" }> =>
        action.class === "consequential",
    )
    .map(withoutClass),
});

const REQUIREMENT_DESCRIPTIONS = {
  authentication:
    "Verify how the source and target systems authenticate integration requests.",
  authorization:
    "Verify the minimum scopes and permissions required for the proposed data flow.",
  data_mapping:
    "Map the named data objects and validate required fields, identifiers, and transformations.",
  rate_limits:
    "Verify current request limits, quotas, and retry guidance for both systems.",
  event_delivery:
    "Verify supported event mechanisms, delivery guarantees, ordering, and retry behavior.",
  idempotency:
    "Define stable idempotency keys and duplicate-handling behavior.",
  auditability:
    "Record proposed writes and their approval context in an auditable trail.",
} as const;

type RequirementCategory = keyof typeof REQUIREMENT_DESCRIPTIONS;

const requirementCategories = (
  interaction: InspectIntegrationRequirementsInput["interaction"],
): readonly RequirementCategory[] => {
  const base = [
    "authentication",
    "authorization",
    "data_mapping",
    "rate_limits",
  ] as const;

  switch (interaction) {
    case "read_only":
      return base;
    case "event_driven":
      return [...base, "event_delivery", "idempotency"];
    case "write":
      return [...base, "idempotency", "auditability"];
    case "bidirectional":
      return [...base, "event_delivery", "idempotency", "auditability"];
  }
};

const inspectIntegrationRequirements = (
  input: InspectIntegrationRequirementsInput,
) => {
  const actions = partitionActions(input.candidateActions);

  return {
    executionClass: "analysis" as const,
    requirements: requirementCategories(input.interaction).map((category) => ({
      category,
      description: REQUIREMENT_DESCRIPTIONS[category],
    })),
    autonomousActions: actions.autonomous,
    approvalCandidates: actions.consequential,
    unknowns: [
      "Verify current APIs, permission scopes, fields, and event mechanisms for the specified source system, target system, and data objects.",
    ],
  };
};

const estimateAutomationComplexity = (
  input: EstimateAutomationComplexityInput,
) => {
  const actions = partitionActions(input.steps);
  const stepPoints = Math.min(input.steps.length, 3);
  const integrationPoints = Math.min(input.integrationCount, 3);
  const consequentialPoints = actions.consequential.length > 0 ? 2 : 0;
  const consequentialTypes = new Set(
    actions.consequential.map(({ type }) => type),
  );
  const varietyPoints = consequentialTypes.size >= 2 ? 1 : 0;
  const factors = [
    {
      factor: "base_workflow",
      points: 1,
      rationale: "Every automation has a base implementation cost.",
    },
    {
      factor: "workflow_steps",
      points: stepPoints,
      rationale: `The proposed workflow contains ${input.steps.length} step(s), capped at three complexity points.`,
    },
    {
      factor: "integrations",
      points: integrationPoints,
      rationale: `The workflow uses ${input.integrationCount} integration(s), capped at three complexity points.`,
    },
    ...(consequentialPoints === 0
      ? []
      : [
          {
            factor: "consequential_actions",
            points: consequentialPoints,
            rationale:
              "Consequential actions require explicit control and approval design.",
          },
        ]),
    ...(varietyPoints === 0
      ? []
      : [
          {
            factor: "consequential_action_variety",
            points: varietyPoints,
            rationale:
              "Multiple consequential action types increase control-surface complexity.",
          },
        ]),
  ];
  const score = factors.reduce((total, { points }) => total + points, 0);

  return {
    executionClass: "analysis" as const,
    score,
    level:
      score <= 3
        ? ("low" as const)
        : score <= 6
          ? ("medium" as const)
          : ("high" as const),
    factors,
    autonomousSteps: actions.autonomous,
    approvalCandidates: actions.consequential,
  };
};

export const createSolutionArchitectTools = (
  dependencies: SolutionArchitectToolDependencies = {
    capabilityResearch: demoCapabilityResearchService,
  },
) => {
  const searchCrmCapabilities = createTool({
    id: "search_crm_capabilities",
    description:
      "Search an injected read-only CRM capability catalog. It returns evidence and unknowns; it does not call, configure, or mutate the CRM.",
    inputSchema: SearchCrmCapabilitiesInputSchema,
    outputSchema: SearchCrmCapabilitiesOutputSchema,
    strict: true,
    requireApproval: false,
    execute: async ({ crm, query }) =>
      observeTool("search_crm_capabilities", async () => {
        try {
          const researched =
            await dependencies.capabilityResearch.searchCapabilities({
              platform: crm,
              query,
            });
          const parsed = CapabilityRecordsSchema.safeParse(researched);
          if (!parsed.success) throw new Error("Malformed capability records");
          const matches = parsed.data.slice(0, 10);

          return {
            status: "success" as const,
            executionClass: "research" as const,
            crm,
            matches,
            requiresVerification: requiresVerification(matches),
          };
        } catch {
          return { ...CAPABILITY_UNAVAILABLE, crm };
        }
      }),
  });

  const lookupPlatformCapability = createTool({
    id: "lookup_platform_capability",
    description:
      "Look up one platform capability through an injected read-only catalog. Unknown results require verification; the tool does not call or change the platform.",
    inputSchema: LookupPlatformCapabilityInputSchema,
    outputSchema: LookupPlatformCapabilityOutputSchema,
    strict: true,
    requireApproval: false,
    execute: async ({ platform, capability }) =>
      observeTool("lookup_platform_capability", async () => {
        try {
          const researched =
            await dependencies.capabilityResearch.lookupCapability({
              platform,
              capability,
            });
          const parsed =
            researched === undefined
              ? undefined
              : CapabilityRecordSchema.safeParse(researched);
          if (parsed !== undefined && !parsed.success) {
            throw new Error("Malformed capability record");
          }
          const result =
            parsed === undefined
              ? {
                  capability,
                  support: "unknown" as const,
                  summary:
                    "The injected capability catalog did not contain a verified result.",
                  evidence: [],
                  limitations: [
                    "Verify the capability against current platform documentation and account permissions.",
                  ],
                }
              : parsed.data;

          return {
            status: "success" as const,
            executionClass: "research" as const,
            platform,
            result,
            requiresVerification: requiresVerification([result]),
          };
        } catch {
          return { ...CAPABILITY_UNAVAILABLE, platform };
        }
      }),
  });

  const inspectIntegrationRequirementsTool = createTool({
    id: "inspect_integration_requirements",
    description:
      "Analyze integration prerequisites and classify proposed actions. It performs no external calls or writes.",
    inputSchema: InspectIntegrationRequirementsInputSchema,
    outputSchema: InspectIntegrationRequirementsOutputSchema,
    strict: true,
    requireApproval: false,
    execute: async (input) =>
      observeTool("inspect_integration_requirements", () =>
        inspectIntegrationRequirements(input),
      ),
  });

  const estimateAutomationComplexityTool = createTool({
    id: "estimate_automation_complexity",
    description:
      "Deterministically estimate automation complexity and separate autonomous analysis or drafting from consequential approval candidates. It executes no proposed action.",
    inputSchema: EstimateAutomationComplexityInputSchema,
    outputSchema: EstimateAutomationComplexityOutputSchema,
    strict: true,
    requireApproval: false,
    execute: async (input) =>
      observeTool("estimate_automation_complexity", () =>
        estimateAutomationComplexity(input),
      ),
  });

  return {
    search_crm_capabilities: searchCrmCapabilities,
    lookup_platform_capability: lookupPlatformCapability,
    inspect_integration_requirements: inspectIntegrationRequirementsTool,
    estimate_automation_complexity: estimateAutomationComplexityTool,
  };
};

export type SolutionArchitectTools = ReturnType<
  typeof createSolutionArchitectTools
>;
