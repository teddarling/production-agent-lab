import { describe, expect, it } from "vitest";

import { landingContent } from "@/lib/landing-content";

/**
 * Milestone A — AC15: content module shape.
 *
 * This file is the single place where the exact landing copy is pinned. The
 * page test reads the same module rather than duplicating these strings.
 */

const EXPECTED_STACK = [
  "Next.js",
  "Mastra",
  "Vercel AI SDK",
  "OpenAI",
  "Anthropic",
  "Gemini",
  "xAI",
  "OpenRouter",
] as const;

const EXPECTED_CAPABILITIES = [
  {
    name: "Multi-agent orchestration",
    description:
      "An intake agent fans out to specialist architects in parallel, then a synthesis step merges their work into one deliverable.",
  },
  {
    name: "Multi-provider routing",
    description:
      "One typed request contract routes across OpenAI, Anthropic, Google, xAI, and OpenRouter.",
  },
  {
    name: "Model fallback",
    description:
      "Rate limits and provider outages fall back to the next configured model instead of failing the run.",
  },
  {
    name: "Structured outputs",
    description:
      "Every run produces a typed solution architecture, validated at the boundary with Zod.",
  },
  {
    name: "Tool execution",
    description:
      "Agents invoke typed tools, with inputs, outputs, and durations captured in the trace.",
  },
  {
    name: "Human approval",
    description:
      "Runs pause at an approval gate so a human signs off before results are final.",
  },
  {
    name: "Tracing",
    description:
      "Every model call, tool call, and fallback is recorded as a structured trace event with millisecond timestamps.",
  },
  {
    name: "Automated evals",
    description:
      "Recorded datasets score output quality per metric on every change.",
  },
  {
    name: "Regression testing",
    description:
      "Eval baselines and deltas catch quality regressions before they ship.",
  },
] as const;

describe("AC15: landingContent module shape", () => {
  it("AC15: exposes the exact hero strings", () => {
    expect(landingContent.eyebrow).toBe("v0.1 · reference implementation");
    expect(landingContent.title).toBe("Production Agent Lab");
    expect(landingContent.tagline).toBe("Build. Observe. Evaluate.");
    expect(landingContent.supportingLine).toBe(
      "A production-oriented reference implementation for multi-agent AI systems.",
    );
  });

  it("AC15: exposes the repository URL", () => {
    expect(landingContent.repoUrl).toBe(
      "https://github.com/teddarling/production-agent-lab",
    );
  });

  it("AC15: exposes exactly the 8 stack items in order", () => {
    expect(landingContent.stack).toHaveLength(8);
    expect([...landingContent.stack]).toEqual([...EXPECTED_STACK]);
  });

  it("AC15: exposes exactly 9 capabilities whose names match in order", () => {
    expect(landingContent.capabilities).toHaveLength(9);
    expect(landingContent.capabilities.map((c) => c.name)).toEqual(
      EXPECTED_CAPABILITIES.map((c) => c.name),
    );
  });

  it("AC15: exposes the exact capability descriptions in order", () => {
    expect(landingContent.capabilities.map((c) => c.description)).toEqual(
      EXPECTED_CAPABILITIES.map((c) => c.description),
    );
  });

  it("AC15: has no empty capability names or descriptions", () => {
    for (const capability of landingContent.capabilities) {
      expect(capability.name.length).toBeGreaterThan(0);
      expect(capability.description.length).toBeGreaterThan(0);
    }
  });
});
