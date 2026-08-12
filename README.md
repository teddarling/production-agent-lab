# Production Agent Lab

**Build. Observe. Evaluate.**

A production-oriented reference implementation for multi-agent AI systems. It is a Next.js workbench that configures and runs a multi-agent solution-architect workflow, then makes every run inspectable — graph, trace, structured architecture, evals, raw JSON — across one frozen, typed contract.

![Production Agent Lab workbench — configuration panel, client brief, and run trace](docs/assets/workbench.svg)

## Live demo

There is no hosted deployment yet. The workbench is meant to be run locally — see [Running locally](#running-locally).

Once it is running, press **Try Recorded Demo** on `/workbench`. That replays a complete recorded run of the Peak Ridge Roofing brief through every result surface (graph, trace, architecture, evals, JSON) with timed playback and no API key required. Bringing your own key is optional and only needed for live runs.

> [!IMPORTANT]
> The agent runtime is the other lane's deliverable. In v0.1 the live endpoint ships a **stub** adapter that returns a structured `runtime_not_integrated` failure, so the recorded demo is the executable story. See [Example workflow](#example-workflow).

## What this demonstrates

| Capability                | In v0.1            | Notes                                                                                   |
| ------------------------- | ------------------ | --------------------------------------------------------------------------------------- |
| Multi-agent orchestration | UI + recorded data | Intake fans out to three specialist architects, then synthesis merges their work.       |
| Multi-provider routing    | Live               | One typed request routes across five providers via `strategy` and overrides.            |
| Model fallback            | Recorded data      | A rate-limited call falls back to the next configured model instead of failing the run. |
| Structured outputs        | Live               | Every run carries a typed `SolutionArchitecture`, validated at the boundary with Zod.   |
| Tool execution            | Recorded data      | Tool calls appear in the trace with inputs, outputs, and durations.                     |
| Human approval            | UI + recorded data | Runs pause at an approval gate before results are final.                                |
| Tracing                   | UI + recorded data | Every model call and fallback is a structured trace event with millisecond timestamps.  |
| Automated evals           | UI + recorded data | Recorded datasets score output quality per metric.                                      |
| Regression testing        | Recorded data      | Eval baselines and deltas catch quality regressions before they ship.                   |

"Live" means it works end to end today. "Recorded data" means the UI is complete and driven by the recorded run in `packages/demo-data`; the behaviour becomes live when the runtime lands behind the existing `RuntimeAdapter` seam.

## Architecture

The workbench (`apps/web`) owns configuration, execution, and inspection. All runtime-facing data crosses one boundary as `@repo/contracts` types — `AgentRunRequest` in, `AgentRunResult` (with `TraceEvent[]`, `SolutionArchitecture`, and an optional `EvalSummary`) out. The workflow topology itself is fixed and non-editable:

```mermaid
flowchart LR
  B[Client brief] --> I[Intake]
  I --> A[AI Architect]
  I --> M[Automation Architect]
  I --> N[Integration Architect]
  A --> S[Synthesis]
  M --> S
  N --> S
  S --> G[Approval Gate]
  G --> R[AgentRunResult]
```

The three architects run in parallel; synthesis merges their plans and hands off to the approval gate. Full package map, request lifecycle, and contract inventory: [docs/architecture.md](docs/architecture.md).

## Example workflow

The recorded run walks the Peak Ridge Roofing brief — a 45-person residential roofing company that wants AI-assisted intake and quoting — end to end:

1. The brief goes in and **Intake** extracts a structured brief (`agent.completed`, 2668 ms).
2. The **AI**, **Automation**, and **Integration** architects fan out in parallel — their `agent.started` events interleave in the trace with overlapping timestamps.
3. The automation architect's Anthropic call is rate limited (`429`). A `model.fallback` event records the switch from Anthropic `claude-opus-4-5` to OpenAI `gpt-5.1`, and the run continues rather than failing.
4. **Synthesis** merges the three plans into one `SolutionArchitecture`.
5. The **Approval Gate** pauses the run for the owner; it completes only after the recorded human approved.

Pressing **Run System** against the live endpoint in v0.1 returns a well-formed failed `AgentRunResult` with error code `runtime_not_integrated` — by design, from the stub adapter in `apps/web/lib/runtime/stub-adapter.ts`. The request is still validated end to end; only execution is missing.

## Evaluation results

Scores from the recorded eval summary shipped with the demo run (`packages/demo-data`), dataset `solution-architect-briefs-v1`, 12 cases:

| Metric        | Score |
| ------------- | ----- |
| Completeness  | 92%   |
| Groundedness  | 88%   |
| Structure     | 96%   |
| Actionability | 85%   |

Overall **90%** against a baseline of **86%** — a +4-point delta. Two cases failed:

| Case        | Reason                                                             |
| ----------- | ------------------------------------------------------------------ |
| `brief-007` | Implementation plan omitted a rollout and change-management phase. |
| `brief-011` | Integration list missed the client's existing accounting system.   |

Baselines and deltas exist for one reason: a prompt or model change that quietly degrades output quality shows up as a negative delta instead of shipping unnoticed.

## Multi-provider routing and fallback

Five providers are selectable in the workbench — OpenAI, Anthropic, Google, xAI, and OpenRouter — with four strategy options: Quality, Balanced, Fast, and Custom. Chains and model catalogs live in one module, `apps/web/lib/provider-config.ts`, not scattered across components.

| Strategy | Primary                       | Fallback 1                   | Fallback 2              |
| -------- | ----------------------------- | ---------------------------- | ----------------------- |
| Quality  | `anthropic/claude-opus-4-5`   | `openai/gpt-5.1`             | `google/gemini-3-pro`   |
| Balanced | `anthropic/claude-sonnet-4-5` | `openai/gpt-5.1-mini`        | `google/gemini-3-flash` |
| Fast     | `google/gemini-3-flash`       | `anthropic/claude-haiku-4-5` | `xai/grok-4-fast`       |
| Custom   | editable                      | preview only                 | preview only            |

The contract truth matters here: presets send `strategy` alone. Custom is a UI-only mode — the frozen contract has no `"custom"` strategy — so a custom run is sent as the base strategy `"balanced"` plus a single `providerOverride` + `modelOverride` pair taken from the primary slot. The fallback rows in Custom mode are a preview of intent, not contract data.

The observable behaviour is the recorded `429` → `model.fallback` sequence described above.

## Human-in-the-loop

The workflow ends at an Approval Gate rather than at a result. The contract models this in two places: run status `approval_required` and trace event type `approval.required`. The client state machine has a matching `approval` phase, so the UI can hold a run open instead of collapsing it into success or failure. The recorded run completes only after the recorded human approved.

## Project structure

```text
apps/web                     Next.js workbench — landing page, /workbench, /api/agent/run
apps/docs                    untouched Turborepo template placeholder
packages/ai                  @repo/ai — shared shadcn/Tailwind presentational components
packages/contracts           @repo/contracts — typed contract, frozen, owned by the runtime lane
packages/demo-data           @repo/demo-data — the recorded run and its eval summary
packages/eslint-config       shared ESLint configuration
packages/typescript-config   shared tsconfig bases
docs/architecture.md         how the system works
docs/security.md             BYOK and security posture
docs/decisions/              decision records
```

## Running locally

Requires Node 20+. The package manager is pinned via the root `packageManager` field, so `corepack enable` is enough — this repo uses pnpm exclusively.

```sh
corepack enable
pnpm install
pnpm dev
```

The web app serves on `http://localhost:3000`. No environment variables and no database are required: provider API keys are entered in the UI (see [Security and BYOK](#security-and-byok)).

Quality gates — Turborepo fans each one out across the workspace:

```sh
pnpm lint
pnpm check-types
pnpm test
```

## Security and BYOK

Provider keys are yours. They are typed into the settings drawer, held in browser memory only (React state), cleared on page reload, and attached to `AgentRunRequest.credentials` at request time only. Nothing user-entered is persisted, and there is no analytics or telemetry of any kind.

> [!NOTE]
> API credentials are sent only with the execution request and are not persisted by the application.

Full key lifecycle, log hygiene, and an honest out-of-scope list: [docs/security.md](docs/security.md).

## Design decisions

- **Types-only frozen contract.** `@repo/contracts` ships types, not runtime code. Zod mirrors live in `apps/web/lib/schemas.ts`, each declared `satisfies z.ZodType<ContractType>` so any drift from the frozen shapes fails typecheck instead of failing in production.
- **Effect at the edges only.** The API route and its parsing pipeline use Effect with typed errors; the React tree stays idiomatic React. No Effect-wrapped components.
- **A pure reducer for the run lifecycle.** `apps/web/lib/run-machine.ts` is a total reducer over a discriminated union, so run state is testable without a browser and cannot reach an undefined state.
- **Copy lives in typed content modules.** `apps/web/lib/landing-content.ts` and `apps/web/lib/workbench-content.ts` are read by components, tests, and these documents, so the three cannot drift.
- **A recorded demo, not a mocked backend.** Mocks hide the boundary; a recorded `AgentRunResult` exercises the real rendering path with real contract data.
- **Shared presentational UI in `@repo/ai`.** Reusable pieces (trace rows, status pills, graph nodes, score bars) are package-level; app composition stays in `apps/web`.

Decision records live in [docs/decisions/](docs/decisions/) — [0001-contracts-shim.md](docs/decisions/0001-contracts-shim.md) and [0002-shared-ui-package-is-ai.md](docs/decisions/0002-shared-ui-package-is-ai.md).

## Roadmap

- [ ] Integrate the Mastra runtime behind the existing `RuntimeAdapter` interface, replacing the `runtime_not_integrated` stub.
- [ ] Stream trace events during live runs instead of returning them with the completed result.
- [ ] Add further recorded scenarios beyond the roofing brief.
- [ ] Wire evals into CI on the runtime lane so deltas gate merges.

Source: <https://github.com/teddarling/production-agent-lab>
