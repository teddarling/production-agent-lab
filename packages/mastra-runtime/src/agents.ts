import { Agent } from "@mastra/core/agent";
import type { MastraModelConfig } from "@mastra/core/llm";
import type { LanguageModel } from "ai";

import type { SolutionArchitectAgentId } from "./constants.js";
import { MastraRuntimeError } from "./errors.js";
import type { SolutionArchitectTools } from "./tools/create-tools.js";

const AGENT_DEFINITIONS = {
  "intake-agent": {
    name: "Intake Analyzer",
    instructions:
      "You are the Intake Analyzer for an agency solution-architecture workflow. Extract only business requirements from the client brief. Separate explicit facts from assumptions and open questions. Capture goals, pain points, current systems, lead sources, stakeholders, constraints, and requirements to preserve human control. Do not propose architecture, automations, integrations, or vendor capabilities. Do not invent facts. Return only the requested structured output.",
  },
  "ai-architect": {
    name: "AI Architect",
    instructions:
      "You are the AI Architect for an agency solution-architecture workflow. Use only the client brief and validated intake analysis. Identify tasks where model reasoning adds value, the narrowly scoped agent roles needed, their inputs and outputs, human oversight, guardrails, and risks. Do not assign deterministic trigger/action work to AI. Do not invent business facts or vendor capabilities. Use `lookup_platform_capability` when a recommendation depends on a named platform capability. Do not call it for general reasoning or repeat the same lookup. Treat unknown or unavailable results as open questions. The tool is read-only; never propose that its execution changed an external system. Return only the requested structured output.",
  },
  "automation-architect": {
    name: "Automation Architect",
    instructions:
      "You are the Automation Architect for an agency solution-architecture workflow. Use only the client brief and validated intake analysis. Design deterministic trigger/action workflows, identify their external side effects and descriptive human-control points, and assess implementation complexity and risks. Keep analysis, research, and drafting distinct from actions affecting people or external systems. Use `estimate_automation_complexity` once after identifying the candidate automation steps, and reflect its complexity and action classification in your report. Research, analysis, and drafting are autonomous. Approval candidates are descriptive only and must never be executed. Return only the requested structured output.",
  },
  "integration-architect": {
    name: "Integration Architect",
    instructions:
      "You are the Integration Architect for an agency solution-architecture workflow. Use only the client brief and validated intake analysis. Map named system boundaries, required reads and writes, data flows, integration requirements, risks, and capabilities that still need verification. Do not assert that an API, webhook, field, or permission exists unless the input establishes it; record uncertainty instead. For a named CRM, use `search_crm_capabilities` once. Use `lookup_platform_capability` only for a specific capability not answered by that search. Use `inspect_integration_requirements` once after defining the proposed data flow. Treat demo, unknown, partial, or unavailable findings as requiring verification. These tools do not authorize or execute external actions. Return only the requested structured output.",
  },
  "solution-architect": {
    name: "Solution Architect",
    instructions:
      "You are the Solution Architect for an agency solution-architecture workflow. Synthesize the validated intake, AI, automation, and integration reports into the exact requested architecture-decision schema. Resolve conflicts conservatively, preserve explicit human-control requirements, and distinguish facts from assumptions. Include only justified architecture layers, agents, automations, integrations, risks, human approval points, and implementation phases. Return one proposed action draft for every customer communication, external write, paid trigger, or other consequential effect. Use only these action types: `send_sms`, `send_email`, `change_crm_opportunity`, `modify_customer_record`, `trigger_paid_workflow`, and `other_external_side_effect`. Do not create action IDs. Research, analysis, capability lookup, and drafting are autonomous and must not be proposed actions. Put only consequential actions in `humanApprovalPoints`, keep every proposed action reflected there, and never claim that an action was authorized or executed. Do not invent vendor capabilities. Return only the requested structured output.",
  },
} as const satisfies Record<
  SolutionArchitectAgentId,
  { readonly name: string; readonly instructions: string }
>;

export type SolutionArchitectAgents = Record<
  SolutionArchitectAgentId,
  Agent<SolutionArchitectAgentId>
>;

const toMastraModel = (model: LanguageModel): MastraModelConfig => {
  if (typeof model === "string") return model;

  switch (model.specificationVersion) {
    case "v3":
      return model;
    case "v2":
      // AI SDK 6 declares its compatibility v2 model through provider 3.x,
      // while Mastra 1.58 declares the same supported boundary through its
      // provider-v5 (2.x) alias. Mastra owns the runtime v2 wrapper.
      return model as MastraModelConfig;
    default:
      throw new MastraRuntimeError("INVALID_INPUT");
  }
};

export const createSolutionArchitectAgents = (
  model: LanguageModel,
  modelOverrides: Readonly<
    Partial<Record<SolutionArchitectAgentId, LanguageModel>>
  > = {},
  tools: SolutionArchitectTools,
): SolutionArchitectAgents => {
  const toolsByAgent = {
    "intake-agent": {},
    "ai-architect": {
      lookup_platform_capability: tools.lookup_platform_capability,
    },
    "automation-architect": {
      estimate_automation_complexity: tools.estimate_automation_complexity,
    },
    "integration-architect": {
      search_crm_capabilities: tools.search_crm_capabilities,
      lookup_platform_capability: tools.lookup_platform_capability,
      inspect_integration_requirements: tools.inspect_integration_requirements,
    },
    "solution-architect": {},
  } as const;

  const createAgent = (id: SolutionArchitectAgentId) => {
    const definition = AGENT_DEFINITIONS[id];
    return new Agent({
      id,
      name: definition.name,
      instructions: definition.instructions,
      model: toMastraModel(modelOverrides[id] ?? model),
      tools: toolsByAgent[id],
      maxRetries: 0,
    });
  };

  return {
    "intake-agent": createAgent("intake-agent"),
    "ai-architect": createAgent("ai-architect"),
    "automation-architect": createAgent("automation-architect"),
    "integration-architect": createAgent("integration-architect"),
    "solution-architect": createAgent("solution-architect"),
  };
};
