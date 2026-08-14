import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { workbenchContent } from "@/lib/workbench-content";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");

const read = (rel: string): string =>
  readFileSync(path.join(repoRoot, rel), "utf-8");

const h2List = (md: string): string[] =>
  [...md.matchAll(/^## (.+)$/gm)].map((m) => (m[1] as string).trim());

const firstLine = (md: string): string =>
  md.trimStart().split("\n", 1)[0] as string;

const arch = (): string => read("docs/architecture.md");
const sec = (): string => read("docs/security.md");

describe("docs/architecture.md", () => {
  it("AC18 — architecture.md skeleton", () => {
    const md = arch();

    expect(firstLine(md)).toBe("# Architecture");
    expect(h2List(md)).toEqual([
      "System overview",
      "Request lifecycle",
      "Workflow topology",
      "Contract boundary",
      "Client state",
      "Package map",
      "Testing strategy",
    ]);
  });

  it("AC19 — architecture.md mechanics", () => {
    const md = arch();

    expect((md.match(/```mermaid/g) ?? []).length).toBeGreaterThanOrEqual(2);

    for (const token of [
      "POST /api/agent/run",
      "RuntimeAdapter",
      "ApiErrorEnvelope",
      "Intake",
      "AI Architect",
      "Automation Architect",
      "Integration Architect",
      "Synthesis",
      "Approval Gate",
      "model.fallback",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("AC20 — architecture.md boundary and client state", () => {
    const md = arch();

    for (const token of [
      "AgentRunRequest",
      "AgentRunResult",
      "TraceEvent",
      "SolutionArchitecture",
      "EvalSummary",
      "UsageSummary",
      "ProviderCredentials",
      "@repo/contracts",
      "idle",
      "running",
      "completed",
      "approval",
      "failed",
      "Graph",
      "Trace",
      "Architecture",
      "Evals",
      "JSON",
      "security.md",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("J-AC18 — architecture.md describes the live runner and the Zod-first contract", () => {
    const md = arch();

    for (const token of [
      "createSolutionArchitectRunner",
      "@repo/mastra-runtime",
      "@repo/model-registry",
      "AgentRunRequestSchema",
      "AgentRunResultSchema",
      "model.error",
      "Zod-first",
      "live-adapter",
    ]) {
      expect(md).toContain(token);
    }

    for (const token of [
      "runtime_not_integrated",
      "apps/web/lib/schemas.ts",
      "types-only",
    ]) {
      expect(md).not.toContain(token);
    }
  });
});

describe("docs/security.md", () => {
  it("AC21 — security.md skeleton", () => {
    const md = sec();

    expect(firstLine(md)).toBe("# Security");
    expect(h2List(md)).toEqual([
      "Scope and threat model",
      "Key lifecycle",
      "What the application never does",
      "Trace and log hygiene",
      "Error handling",
      "Out of scope",
      "Reporting",
    ]);
    expect(md).toContain("architecture.md");
  });

  it("AC22 — security.md substance", () => {
    const md = sec();

    expect(md).toContain(workbenchContent.settings.persistenceNotice);
    expect(md).toContain(workbenchContent.settings.description);

    for (const token of [
      "ProviderCredentials",
      "credentials",
      "localStorage",
      "cookies",
      "TraceEvent",
      "ApiErrorEnvelope",
      "https://github.com/teddarling/production-agent-lab/issues",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("J-AC19 — security.md describes the live credential path", () => {
    const md = sec();

    for (const token of ["live-adapter.ts", "@repo/model-registry"]) {
      expect(md).toContain(token);
    }

    expect(md).not.toMatch(/stub/i);
  });
});
