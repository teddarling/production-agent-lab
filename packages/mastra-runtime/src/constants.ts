export const SOLUTION_ARCHITECT_AGENT_IDS = [
  "intake-agent",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "solution-architect",
] as const;

export type SolutionArchitectAgentId =
  (typeof SOLUTION_ARCHITECT_AGENT_IDS)[number];

export const SOLUTION_ARCHITECT_WORKFLOW_ID =
  "solution-architect-workflow" as const;

export const SOLUTION_ARCHITECT_TOOL_IDS = [
  "search_crm_capabilities",
  "lookup_platform_capability",
  "inspect_integration_requirements",
  "estimate_automation_complexity",
] as const;

export type SolutionArchitectToolId =
  (typeof SOLUTION_ARCHITECT_TOOL_IDS)[number];
