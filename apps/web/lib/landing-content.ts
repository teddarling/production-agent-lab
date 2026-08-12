/**
 * Single source of truth for the landing page copy.
 *
 * Pure data — no React, no side effects — so both the page components and the
 * tests read the same strings.
 */

export interface Capability {
  readonly name: string;
  readonly description: string;
}

export interface LandingContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly tagline: string;
  readonly supportingLine: string;
  readonly repoUrl: string;
  readonly stack: readonly string[];
  readonly capabilities: readonly Capability[];
}

export const landingContent: LandingContent = {
  eyebrow: "v0.1 · reference implementation",
  title: "Production Agent Lab",
  tagline: "Build. Observe. Evaluate.",
  supportingLine:
    "A production-oriented reference implementation for multi-agent AI systems.",
  repoUrl: "https://github.com/teddarling/production-agent-lab",
  stack: [
    "Next.js",
    "Mastra",
    "Vercel AI SDK",
    "OpenAI",
    "Anthropic",
    "Gemini",
    "xAI",
    "OpenRouter",
  ],
  capabilities: [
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
  ],
};
