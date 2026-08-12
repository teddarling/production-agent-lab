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
