# `@repo/mastra-runtime`

This package implements the deterministic Agency Solution Architect workflow on
Mastra. It accepts a client brief, runs intake analysis, then AI, automation,
and integration specialists in parallel, and finally synthesizes the validated
reports into the frozen `AgentRunResult` contract after every specialist
finishes.

Import the public API from `@repo/mastra-runtime`. Internal agent definitions,
workflow steps, and staged envelopes are not package entrypoints.

## Runtime boundary

`runSolutionArchitect` is the complete request-to-result boundary. It validates
the frozen request contract, resolves configured model candidates through
`@repo/model-registry`, and runs a fresh workflow for each eligible fallback.
Fallback is limited to agent execution failures; invalid output and other
workflow failures stop immediately. Request credentials take precedence in the
registry and are never persisted or included in result traces.

`createSolutionArchitectRunner` exposes typed dependency injection for isolated
tests and controlled environments. `createSolutionArchitectRuntime` remains the
lower-level factory for callers that already own an AI SDK `LanguageModel`; it
also accepts optional per-role model overrides. Callers may inject a read-only
capability-research service. Without one, the runtime uses a conservative
in-memory demo catalog that reads no environment variables and makes no network
requests.

Every agent has zero model retries and requests strict structured output with
automatic JSON prompt injection. Each stage defensively validates its result
before the next stage runs. Public errors contain fixed messages and bounded
agent/workflow/run identifiers without provider error details.

The workflow uses Mastra's native parallel graph for its read-only specialist
analysis. Its four Mastra tools are read-only research or deterministic
analysis helpers: they never execute the consequential actions they classify,
and tool use is bounded to four model steps per agent invocation. Consequential
action drafts are normalized into an `approval_required` result; the runtime
never executes, suspends, or resumes those actions. Each result includes
isolated per-run token usage and a minimal trace without prompts or report
content. Tool calls add paired start/completion events containing only the
fixed tool ID and elapsed duration—never arguments, results, credentials, or
provider errors. The outer runner aggregates token usage across attempted
candidates, records wall-clock duration, and emits safe model request,
response, error, and fallback events. The runtime does not estimate cost or
implement evals.
