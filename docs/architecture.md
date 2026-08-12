# Architecture

How the workbench actually works today. Every claim here points at a file on this branch; where v0.1 is incomplete, it says so.

## System overview

Production Agent Lab is a Turborepo monorepo. `apps/web` is the product: a Next.js app that configures a run, submits it, and renders the result. All runtime-facing data crosses one frozen, types-only contract package, `@repo/contracts`, which the runtime lane owns and this lane never modifies. The two lanes meet at that boundary and nowhere else — the UI lane knows nothing about how a run executes, and the runtime lane knows nothing about how it is displayed.

```mermaid
flowchart LR
  W["apps/web"] --> AI["@repo/ai"]
  W --> C["@repo/contracts"]
  W --> D["@repo/demo-data"]
  D --> C
```

`@repo/ai` holds reusable presentational components (trace rows, status pills, graph nodes, score bars); app-specific composition stays in `apps/web`. `@repo/demo-data` holds the recorded run, typed against the same contract as a live one.

## Request lifecycle

```mermaid
sequenceDiagram
  participant U as Workbench UI
  participant R as Route handler
  participant P as Effect pipeline
  participant A as RuntimeAdapter
  U->>R: POST /api/agent/run (AgentRunRequest)
  R->>P: runAgent(adapter, body)
  P->>P: agentRunRequestSchema.safeParse(body)
  P->>A: adapter.run(request)
  A-->>P: AgentRunResult
  P-->>R: AgentRunResult
  R-->>U: 200 + AgentRunResult
```

The workbench builds an `AgentRunRequest` from the brief, the strategy selection (plus optional `providerOverride` / `modelOverride`), and any credentials configured in the settings drawer. `POST /api/agent/run` (`apps/web/app/api/agent/run/route.ts`) parses the JSON body and validates it with `agentRunRequestSchema`. Validation and execution are one Effect pipeline (`runAgent` in `apps/web/lib/runtime/run-agent.ts`) with typed errors in the error channel — `InvalidRequestError` and `RuntimeError` — instead of thrown exceptions.

Status-code semantics are deliberate:

- A run that **executes and fails** is a `200` carrying an `AgentRunResult` with `status: "failed"`. The client discriminates on `result.status`, not on the HTTP status.
- A **boundary failure** is non-2xx and always carries an `ApiErrorEnvelope` (`{ error: { code, message, details? } }`, defined in `apps/web/lib/api-error.ts`): `400` for an invalid request, `500` for an adapter malfunction.

> [!IMPORTANT]
> The v0.1 adapter (`apps/web/lib/runtime/stub-adapter.ts`) is a stub. It returns a well-formed failed result with error code `runtime_not_integrated` and a two-event trace. The `RuntimeAdapter` interface in `apps/web/lib/runtime/adapter.ts` is the seam where the Mastra runtime lands; nothing else in the app changes when it does.

## Workflow topology

The graph is fixed and non-editable:

Intake → [AI Architect, Automation Architect, Integration Architect] in parallel → Synthesis → Approval Gate.

Node state is derived purely from `TraceEvent[]` (`apps/web/lib/workflow-graph.ts`) — there is no second source of truth. A node is `waiting` until it has a start event, `running` between start and completion, and `completed`, `failed`, or `approval` depending on the terminal event it received. Per-node durations come from the `durationMs` field on completion events, not from wall-clock measurement in the client.

The recorded run exercises the interesting case: the automation architect's Anthropic call is rate limited, a `model.fallback` event records the switch to OpenAI, and the node continues to completion. Both the graph and the trace surface that as a distinct fallback marker rather than as a failure.

## Contract boundary

`packages/contracts` is types-only by design: no runtime code, so importing it can never pull behaviour across the boundary. Runtime validation lives in `apps/web/lib/schemas.ts`, where every schema is declared `satisfies z.ZodType<ContractType>`. If a contract shape changes and a schema is not updated, typecheck fails — drift cannot reach production silently.

| Type                   | Direction              | Where it is used                                                             |
| ---------------------- | ---------------------- | ---------------------------------------------------------------------------- |
| `AgentRunRequest`      | client → route         | Built by the workbench, validated by `agentRunRequestSchema`.                |
| `ProviderCredentials`  | drawer → request       | Shaped from React state at submit time only (`apps/web/lib/credentials.ts`). |
| `AgentRunResult`       | route → client         | The run envelope; drives the run reducer and the JSON tab.                   |
| `TraceEvent`           | route → client         | Trace tab, and the sole input to graph node states.                          |
| `SolutionArchitecture` | route → client         | Architecture tab.                                                            |
| `UsageSummary`         | route → client         | Token counts, duration, and estimated cost.                                  |
| `EvalSummary`          | recorded data → client | Evals tab: per-metric bars, overall score, baseline delta, failures.         |

`ApiErrorEnvelope` is deliberately app-local rather than a contract type: `@repo/contracts` models runtime data, not HTTP transport failures.

## Client state

The run lifecycle is a pure reducer, `apps/web/lib/run-machine.ts`, over five phases: `idle`, `running`, `completed`, `approval`, `failed`. It is total (an exhaustive switch over a discriminated union), has no IO, and is tested without a DOM. A resolved result maps to a phase by its contract status — `approval_required` becomes the `approval` phase, so an approval-gated run stays open instead of collapsing into success or failure.

Results render through five tabs — Graph, Trace, Architecture, Evals, JSON — each fed by the same `AgentRunResult`. Demo playback (`apps/web/lib/demo-playback.ts` and `use-demo-playback.ts`) is a timed replay: it walks the recorded trace on the recorded offsets and feeds the identical surfaces, so the demo path and the live path share every component.

Credentials never leave React state until a run is submitted. `toProviderCredentials` trims values, drops blanks, and returns `undefined` when nothing is configured so the request omits the field entirely.

## Package map

| Package                      | Responsibility                                                              |
| ---------------------------- | --------------------------------------------------------------------------- |
| `apps/web`                   | The product: landing page, workbench, `POST /api/agent/run`, all app logic. |
| `apps/docs`                  | Untouched Turborepo template placeholder; not part of the product.          |
| `packages/ai`                | `@repo/ai` — shared shadcn/ui (new-york) components on Tailwind CSS v4.     |
| `packages/contracts`         | `@repo/contracts` — frozen, types-only contract owned by the runtime lane.  |
| `packages/demo-data`         | `@repo/demo-data` — the recorded roofing run and its eval summary.          |
| `packages/eslint-config`     | Shared ESLint configuration.                                                |
| `packages/typescript-config` | Shared tsconfig bases.                                                      |

## Testing strategy

Tests are Vitest with Testing Library in a jsdom environment, using semantic queries (roles, labels, visible text) rather than test ids, so a passing test implies an accessible surface. Pure logic — the run reducer, trace and eval view models, graph derivation, provider-config mapping — is tested directly, without rendering anything.

Copy lives in typed content modules (`apps/web/lib/workbench-content.ts`, `apps/web/lib/landing-content.ts`) that components, these documents, and the tests all read, so a wording change cannot leave assertions or documentation behind. The gate for every change is `turbo run lint check-types test`, plus `turbo run build --filter=web` when app code changed.

Security posture and the BYOK key lifecycle are documented separately in [security.md](security.md).
