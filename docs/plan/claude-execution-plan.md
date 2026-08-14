# Workbench execution plan (Claude lane)

This branch delivers the product/workbench side of Production Agent Lab: a
polished, portfolio-grade Next.js application that consumes the agent runtime
through one stable, typed contract.

## Ownership

This lane owns and may modify:

- `apps/web/`
- `packages/ui/` (shared UI, shadcn/Tailwind-based)
- `packages/demo-data/`
- `docs/`, `README.md`

This lane must NOT create or modify the runtime lane's packages:
`packages/contracts`, `packages/model-registry`, `packages/mastra-runtime`,
`packages/evals`, or `.github/workflows`.

## Global constraints (apply to every milestone)

- **Contracts**: all runtime-facing data crosses the boundary as the types in
  `@repo/contracts`. Since the runtime lane landed, that package is
  **Zod-first**: it exports schemas (`AgentRunRequestSchema`,
  `AgentRunResultSchema`, `TraceEventSchema`, `EvalSummarySchema`, …) and the
  types are `z.infer` of them; `AgentRunResult` is a discriminated union on
  `status` (completed requires `output`; approval_required requires `output` +
  `proposedActions`; failed requires `error`), objects are `.strict()`, and
  `TraceEventType` includes `model.error`. Import schemas directly from
  `@repo/contracts` for boundary validation — the old local mirror
  (`apps/web/lib/schemas.ts`) is retired. Local Zod schemas are only for
  app-local shapes the contract does not model (the API error envelope,
  tolerant readers for `TraceEvent.data` payloads). The package is FROZEN and
  owned by the runtime team — never modify it or any other runtime-lane
  package (`model-registry`, `mastra-runtime`, `evals`, `.github/`); consuming
  them as dependencies is the intended integration.
- **Functional TypeScript**: prefer pure functions, discriminated unions,
  exhaustive switches, and immutable data. Use **Effect** (`effect` package)
  for effectful boundaries — the API route handler, data loading, parsing
  pipelines — with typed errors instead of thrown exceptions. Do not wrap
  React components in Effect; the React tree stays idiomatic React.
- **Zod** for all runtime validation (request bodies, recorded-run data,
  form state at the boundary).
- **Shared UI lives in `packages/ui`** (`@repo/ui`), shadcn/ui new-york style
  on Tailwind CSS v4. App-specific composition lives in `apps/web`. Reusable
  presentational pieces (trace rows, status pills, graph nodes, score bars)
  belong in `@repo/ui`. Import via `@repo/ui/components/<name>`.
- **Design quality**: this is portfolio software, technical not marketing-fluffy.
  Modern, dense, readable. Design direction may use the 21st.dev MCP tools
  (`mcp__claude_ai_21st__*`, loaded via ToolSearch) for inspiration/components,
  adapted to the shadcn + Tailwind v4 token idiom (no external assets/CDNs).
- **BYOK**: user API keys live in React memory only. No database, cookies,
  localStorage, analytics, logging of keys. Keys are sent only with an
  execution request.
- **No persistence** of anything user-entered in v0.1.
- Dark/light themes both work (tokens are defined in
  `packages/ui/src/styles/globals.css`; `.dark` class variant).
- Tests are Vitest (+ Testing Library for components). Test files match
  `**/*.{test,spec}.{ts,tsx}` and import `describe/it/expect` from `vitest`
  explicitly (no globals).
- `pnpm` only (auto-pinned to the `packageManager` version in root
  package.json). Shared third-party dev/runtime deps go in the workspace
  `catalog:` (pnpm-workspace.yaml). To add a dependency, edit the relevant
  `package.json` (+ catalog if shared) and run `pnpm install`.
- Quality gates per milestone: `turbo run lint check-types test` green
  workspace-wide, plus `turbo run build --filter=web` when app code changed.

## Milestones

### A — Landing page (`/`)

Portfolio-grade technical landing page, not an admin template and not
marketing fluff. Contains:

- Hero: "Production Agent Lab" / "Build. Observe. Evaluate." / short line:
  "A production-oriented reference implementation for multi-agent AI systems."
- CTAs: "Launch Workbench" (→ `/workbench`), "View Source" (→ GitHub repo URL).
- Stack strip: Next.js, Mastra, Vercel AI SDK, OpenAI, Anthropic, Gemini,
  xAI, OpenRouter.
- Capabilities grid: Multi-agent orchestration, Multi-provider routing,
  Model fallback, Structured outputs, Tool execution, Human approval,
  Tracing, Automated evals, Regression testing.

### B — Workbench shell (`/workbench`) + `/api/agent/run`

- Layout: header bar; left configuration panel (Scenario, Strategy, Provider,
  Model); main area with Client Brief textarea + "Run System" button; bottom
  tab strip: Graph | Trace | Architecture | Evals | JSON. Contract types from
  `@repo/contracts`; boundary validation via `apps/web/lib/schemas.ts`.
- Scenario v0.1: single scenario "Agency Solution Architect" with the roofing
  company brief prefillable.
- `POST /api/agent/run`: parses body with `agentRunRequestSchema`, executes an
  Effect pipeline against a runtime adapter interface. v0.1 adapter is a typed
  stub returning a structured `runtime_not_integrated` failure (the real
  Mastra runtime is the other team's deliverable). Demo mode (E) is the
  working path. Response is a typed `AgentRunResult` or error envelope.
- Client state machine for a run: idle → running → completed/failed/approval.

### C — Provider configuration

- Strategy selector: Quality | Balanced | Fast | Custom.
- Custom reveals Primary / Fallback 1 / Fallback 2 rows, each a
  provider+model picker over: openai, anthropic, google, xai, openrouter.
- Options come from a typed config module (single source), not a giant static
  model list scattered through components. Selected configuration feeds the
  `AgentRunRequest` (`strategy`, `providerOverride`, `modelOverride`).

### D — BYOK settings drawer

- Settings drawer listing the five providers with masked key inputs.
- Keys held in React memory only (context/state); wiped on refresh — by design.
- Copy: "API credentials are sent only with the execution request and are not
  persisted by the application."
- Keys attach to `AgentRunRequest.credentials` at request time only.

### E — Demo mode + recorded runs

- `packages/demo-data` gains at least one full recorded run: the roofing
  company scenario, a realistic `AgentRunResult` with complete trace
  (workflow start, intake, parallel fan-out of the three architects with
  overlapping timestamps, one `model.fallback` sequence — e.g. Anthropic 429 →
  OpenAI — synthesis, approval gate), realistic `SolutionArchitecture` output,
  usage numbers, and an `EvalSummary`.
- Workbench gets "Try Recorded Demo": replays the recorded run through the
  same UI surfaces (graph, trace, architecture, evals, JSON) with a timed
  playback feel, no API key required.
- Post-demo affordance: "Run Live With Your API Key".

### F — Graph visualization (Graph tab)

- Static topology (no editing): Intake → [AI Architect, Automation Architect,
  Integration Architect] (parallel) → Synthesis → Approval Gate.
- Node states: waiting, running, completed, failed, approval — with per-node
  durations when available. Derived purely from `TraceEvent[]`.

### G — Trace viewer (Trace tab)

- Chronological event list from `TraceEvent[]`: timestamp (ms precision),
  event label, node, model info when present, durations on completion events.
- Parallel agent starts visibly interleave.
- `model.fallback` renders as a distinct sequence (error event, e.g. 429
  rate_limit, then fallback to the next provider/model).

### H — Eval results UI (Evals tab)

- Renders an `EvalSummary`: per-metric score bars (percentages), overall
  score, baseline + delta when present, expandable failures list
  (caseId + reason).

### I — README + docs

- Rewrite root `README.md` in this exact section order: hero + screenshot,
  live demo link, what this demonstrates, architecture diagram, example
  workflow, evaluation results, multi-provider/fallback strategy,
  human-in-the-loop approach, project structure, running locally,
  security/BYOK, design decisions, roadmap. Installation comes after the
  portfolio story.
- `docs/architecture.md` and `docs/security.md` written to match reality.

### J — Live runtime integration

The runtime lane merged: `@repo/mastra-runtime` (Mastra solution-architect
runtime with a `createSolutionArchitectRunner` facade returning
`Promise<AgentRunResult>`), `@repo/model-registry` (AI SDK providers,
strategy chains, BYOK credentials via a `ProviderEnvironment`), and
`@repo/evals`. Contracts evolved as described in Global constraints. Scope:

- Adopt the evolved contract everywhere it typechecks red today: retire
  `apps/web/lib/schemas.ts` in favor of `@repo/contracts` schema imports
  (keep the app-local API error envelope), fix discriminated-union narrowing
  (run machine selectors, result tabs, eval view, run client, JSON tab),
  handle the new `model.error` trace event type in the trace-viewer tone map
  and graph derivation, and make `@repo/demo-data`'s recorded run satisfy the
  strict `AgentRunResultSchema` (parse it in tests as proof).
- Wire the real runtime behind the existing `RuntimeAdapter` seam: a new
  adapter in `apps/web/lib/runtime/` that builds the runner from
  `@repo/mastra-runtime` and executes the validated `AgentRunRequest`
  (BYOK request credentials pass through; server env vars work via the
  runner's environment option). The route keeps its Effect pipeline and error
  envelope; the stub adapter remains only as a test double. Read the runtime
  package source to bind its actual exports — do not modify it; if something
  in it blocks integration, report the blocker instead of patching their lane.
- `approval_required` results now carry typed `proposedActions` — surface
  them minimally in the existing approval UI state (list of action type +
  description), no new approval workflow beyond that.
- Update README + docs to the new truth: live path is real now (capabilities
  table "Live" column, stub language removed/reworded), package map gains the
  three runtime packages, architecture.md request lifecycle reflects the
  runner, contracts described as Zod-first.

## Team process (how each milestone is built)

Each milestone runs a fresh four-role cycle; no agent carries context from a
previous milestone:

1. **Planner** writes `docs/specs/milestone-<letter>.md`: concrete component
   inventory, file layout, behavior, and numbered testable acceptance criteria.
2. **Tester** writes failing Vitest tests from the spec. May create/modify
   ONLY files matching `**/*.{test,spec}.{ts,tsx}`.
3. **Developer** makes the tests pass. May read tests but never create,
   modify, or delete them. Implements only what the tests cover.
4. **Reviewer** verifies: tests ⊆ spec (current milestone only), code ⊆ tests,
   `turbo run lint check-types test` green. Findings route back to the
   responsible role. One commit per milestone after the gate passes.
