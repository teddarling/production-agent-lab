import { expect, expectTypeOf, it } from "vitest";

import {
  AgentRoleSchema,
  AgentRunErrorSchema,
  AgentRunRequestSchema,
  AgentRunResultSchema,
  ArchitectureLayersSchema,
  EvalSummarySchema,
  ImplementationPhaseSchema,
  PROVIDER_IDS,
  SolutionArchitectureSchema,
  TRACE_EVENT_TYPES,
  type AgentRole,
  type AgentRunError,
  type AgentRunRequest,
  type AgentRunResult,
  type ArchitectureLayers,
  type EvalSummary,
  type ImplementationPhase,
  type SolutionArchitecture,
} from "@repo/contracts";

it("exposes the contract surface through the package entrypoint", () => {
  expect(AgentRunRequestSchema).toBeDefined();
  expect(AgentRunResultSchema).toBeDefined();
  expect(SolutionArchitectureSchema).toBeDefined();
  expect(EvalSummarySchema).toBeDefined();
  expect(PROVIDER_IDS).toContain("openrouter");
  expect(TRACE_EVENT_TYPES).toContain("model.error");

  expectTypeOf(
    AgentRunRequestSchema.parse,
  ).returns.toEqualTypeOf<AgentRunRequest>();
  expectTypeOf(
    AgentRunResultSchema.parse,
  ).returns.toEqualTypeOf<AgentRunResult>();
  expectTypeOf(
    SolutionArchitectureSchema.parse,
  ).returns.toEqualTypeOf<SolutionArchitecture>();
  expectTypeOf(EvalSummarySchema.parse).returns.toEqualTypeOf<EvalSummary>();
});

it("exposes and infers the nested architecture boundary schemas", () => {
  const layers = ArchitectureLayersSchema.parse({
    frontend: ["Next.js workbench"],
    backend: ["Deterministic agent workflow"],
  });
  const role = AgentRoleSchema.parse({
    name: "Intake Analyzer",
    responsibility: "Extract structured business requirements",
  });
  const phase = ImplementationPhaseSchema.parse({
    phase: "Pilot",
    deliverables: ["Approval policy"],
  });

  expect(layers).toEqual({
    frontend: ["Next.js workbench"],
    backend: ["Deterministic agent workflow"],
  });
  expect(role).toEqual({
    name: "Intake Analyzer",
    responsibility: "Extract structured business requirements",
  });
  expect(phase).toEqual({
    phase: "Pilot",
    deliverables: ["Approval policy"],
  });
  expectTypeOf(layers).toEqualTypeOf<ArchitectureLayers>();
  expectTypeOf(role).toEqualTypeOf<AgentRole>();
  expectTypeOf(phase).toEqualTypeOf<ImplementationPhase>();
});

it("exposes and infers the public agent run error schema", () => {
  const error = AgentRunErrorSchema.parse({
    code: "all_models_failed",
    message: "No configured provider completed the request.",
  });

  expect(error).toEqual({
    code: "all_models_failed",
    message: "No configured provider completed the request.",
  });
  expectTypeOf(error).toEqualTypeOf<AgentRunError>();
});
