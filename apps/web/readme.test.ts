import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { roofingDemoRun } from "@repo/demo-data";

import { landingContent } from "@/lib/landing-content";
import { RUNTIME_NOT_INTEGRATED_CODE } from "@/lib/runtime/stub-adapter";
import { workbenchContent } from "@/lib/workbench-content";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");

const read = (rel: string): string =>
  readFileSync(path.join(repoRoot, rel), "utf-8");

const h2List = (md: string): string[] =>
  [...md.matchAll(/^## (.+)$/gm)].map((m) => (m[1] as string).trim());

const firstLine = (md: string): string =>
  md.trimStart().split("\n", 1)[0] as string;

const percent = (n: number): string => `${Math.round(n * 100)}%`;

const readme = (): string => read("README.md");

describe("README.md", () => {
  it("AC1 — Hero identity", () => {
    const md = readme();

    expect(firstLine(md)).toBe("# Production Agent Lab");
    expect(md).toContain("**Build. Observe. Evaluate.**");
    expect(md).toContain(
      "A production-oriented reference implementation for multi-agent AI systems",
    );
  });

  it("AC2 — Screenshot embed, no external images", () => {
    const md = readme();

    expect(md).toMatch(/!\[[^\]]+\]\(docs\/assets\/workbench\.svg\)/);
    expect(md).not.toMatch(/!\[[^\]]*\]\(https?:/);
    expect(md).not.toContain("<img");
    expect(md).not.toContain("shields.io");
  });

  it("AC4 — Section order", () => {
    const md = readme();

    expect(h2List(md)).toEqual([
      "Live demo",
      "What this demonstrates",
      "Architecture",
      "Example workflow",
      "Evaluation results",
      "Multi-provider routing and fallback",
      "Human-in-the-loop",
      "Project structure",
      "Running locally",
      "Security and BYOK",
      "Design decisions",
      "Roadmap",
    ]);

    const firstH1 = md.match(/^# (.+)$/m);
    expect(firstH1?.[0]).toBe("# Production Agent Lab");
    expect(firstH1?.index ?? -1).toBeGreaterThanOrEqual(0);
    expect(firstH1?.index ?? -1).toBeLessThan(md.search(/^## /m));
  });

  it("AC5 — Honest live-demo copy", () => {
    const md = readme();

    expect(md).toContain("There is no hosted deployment yet.");
    expect(md).toContain("Try Recorded Demo");
    expect(md).toContain("no API key");
  });

  it("AC6 — Capabilities coverage", () => {
    const md = readme();

    for (const capability of landingContent.capabilities) {
      expect(md).toContain(capability.name);
    }
  });

  it("AC7 — Architecture diagram", () => {
    const md = readme();

    expect(md).toContain("```mermaid");
    for (const label of [
      "Intake",
      "AI Architect",
      "Automation Architect",
      "Integration Architect",
      "Synthesis",
      "Approval Gate",
    ]) {
      expect(md).toContain(label);
    }
  });

  it("AC8 — Fallback narrative", () => {
    const md = readme();

    for (const token of ["model.fallback", "429", "Anthropic", "OpenAI"]) {
      expect(md).toContain(token);
    }
  });

  it("AC9 — Recorded eval numbers", () => {
    const md = readme();
    const summary = roofingDemoRun.evalSummary;

    expect(summary).toBeDefined();
    if (!summary) return;

    expect(md).toContain(summary.dataset);

    for (const score of Object.values(summary.scores)) {
      expect(md).toContain(percent(score));
    }

    expect(md).toContain(percent(summary.overallScore));
    expect(md).toContain(percent(summary.baselineScore as number));

    for (const failure of summary.failures) {
      expect(md).toContain(failure.caseId);
    }

    expect(md).toMatch(/recorded/i);
  });

  it("AC10 — Provider/strategy truth", () => {
    const md = readme();

    for (const token of [
      "OpenAI",
      "Anthropic",
      "Google",
      "xAI",
      "OpenRouter",
      "Quality",
      "Balanced",
      "Fast",
      "Custom",
      "providerOverride",
      "modelOverride",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("AC11 — Human-in-the-loop tokens", () => {
    const md = readme();

    for (const token of [
      "approval_required",
      "approval.required",
      "Approval Gate",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("AC12 — Project structure", () => {
    const md = readme();

    for (const token of [
      "apps/web",
      "packages/ui",
      "packages/contracts",
      "packages/demo-data",
      "packages/eslint-config",
      "packages/typescript-config",
      "packages/mastra-runtime",
      "packages/model-registry",
      "packages/evals",
    ]) {
      expect(md).toContain(token);
    }

    expect(md).toMatch(/frozen/i);
  });

  it("AC13 — pnpm-only local setup", () => {
    const md = readme();

    expect(md).toContain("pnpm install");
    expect(md).toContain("pnpm dev");
    expect(md).toContain("localhost:3000");

    expect(md).not.toMatch(/\bnpx\b/);
    expect(md).not.toMatch(/(?<!p)npm\b/);
    expect(md).not.toMatch(/\byarn\b/);
    expect(md).not.toMatch(/\bbun\b/);
  });

  it("AC14 — BYOK copy verbatim", () => {
    const md = readme();

    expect(md).toContain(workbenchContent.settings.persistenceNotice);
    expect(md).toContain("browser memory");
  });

  it("J-AC17(c) — the stub is gone from the README", () => {
    const md = readme();

    expect(md).not.toContain(RUNTIME_NOT_INTEGRATED_CODE);
    expect(md).not.toMatch(/stub/i);
  });

  it("J-AC17(a) — the capabilities table marks the live rows Live", () => {
    const md = readme();

    expect(md).toContain("| Capability | Status | Notes |");

    for (const capability of [
      "Multi-agent orchestration",
      "Multi-provider routing",
      "Model fallback",
      "Structured outputs",
      "Tool execution",
      "Human approval",
      "Tracing",
    ]) {
      expect(md).toMatch(new RegExp(`\\| ${capability}\\s*\\|\\s*Live\\b`));
    }
  });

  it("J-AC17(b) — the README names the runtime packages and the live path", () => {
    const md = readme();

    for (const token of [
      "@repo/mastra-runtime",
      "@repo/model-registry",
      "@repo/evals",
      "NO_AVAILABLE_MODELS",
      "Zod-first",
      "ANTHROPIC_API_KEY",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("AC16 — Contract vocabulary", () => {
    const md = readme();

    for (const token of [
      "AgentRunRequest",
      "AgentRunResult",
      "TraceEvent",
      "SolutionArchitecture",
      "EvalSummary",
    ]) {
      expect(md).toContain(token);
    }
  });

  it("AC17 — Links present, template residue gone", () => {
    const md = readme();

    expect(md).toContain("docs/architecture.md");
    expect(md).toContain("docs/security.md");
    expect(md).toContain("docs/decisions/");

    expect(md).not.toContain("Turborepo starter");
    expect(md).not.toContain("create-turbo");
  });
});

describe("docs/assets/workbench.svg", () => {
  it("AC3 — Self-contained SVG asset", () => {
    const svg = read("docs/assets/workbench.svg");

    expect(svg).toContain("<svg");
    expect(svg).toContain("viewBox");
    expect(svg).toContain("<title>");

    for (const forbidden of [
      "https://",
      "<image",
      "<script",
      "<foreignObject",
      "@import",
    ]) {
      expect(svg).not.toContain(forbidden);
    }
  });
});
