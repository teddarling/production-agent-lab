# `@repo/mastra-runtime`

This package implements the deterministic Agency Solution Architect workflow on
Mastra. It accepts a client brief, runs intake analysis, then AI, automation,
and integration specialists in parallel, and finally synthesizes the validated
reports into the frozen `SolutionArchitecture` contract after every specialist
finishes.

Import the public API from `@repo/mastra-runtime`. Internal agent definitions,
workflow steps, and staged envelopes are not package entrypoints.

## Runtime boundary

`createSolutionArchitectRuntime` requires an AI SDK `LanguageModel` and accepts
optional per-role model overrides. The caller owns provider selection and
credentials; this package does not resolve providers or persist keys. Callers
may inject a read-only capability-research service. Without one, the runtime
uses a conservative in-memory demo catalog that reads no environment variables
and makes no network requests.

Every agent has zero model retries and requests strict structured output with
automatic JSON prompt injection. Each stage defensively validates its result
before the next stage runs. Public errors contain fixed messages and bounded
agent/workflow/run identifiers without provider error details.

The workflow uses Mastra's native parallel graph for its read-only specialist
analysis. Its four Mastra tools are read-only research or deterministic
analysis helpers: they never execute the consequential actions they classify,
and tool use is bounded to four model steps per agent invocation. The runtime
does not implement fallbacks, approvals, traces, usage accounting, evals, or
the final `AgentRunResult` application envelope.
