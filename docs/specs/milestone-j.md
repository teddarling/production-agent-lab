# Milestone J — Live runtime integration

The runtime lane has merged. `@repo/contracts` is now Zod-first (schemas are
authoritative, types are `z.infer`, `AgentRunResult` is a strict discriminated
union, `TraceEventType` includes `model.error`), and three runtime packages
exist as consumable dependencies: `@repo/mastra-runtime` (the
`createSolutionArchitectRunner` facade, `Promise<AgentRunResult>`),
`@repo/model-registry` (providers, strategy chains, BYOK credential
resolution), and `@repo/evals`. This milestone adopts the evolved contract
everywhere it is red today, wires the real runtime behind the existing
`RuntimeAdapter` seam, surfaces `proposedActions` in the approval state, and
updates README/docs to the new truth.

Everything in this spec is verifiable with Vitest + Testing Library in jsdom.
No test may perform network IO or invoke the real Mastra runner — live-path
tests always use fake runners/adapters or `vi.mock`.

---

## 1. Scope

1. **Contract adoption.** Retire `apps/web/lib/schemas.ts` (delete the file);
   boundary validation imports schemas directly from `@repo/contracts`
   (`AgentRunRequestSchema`, `AgentRunResultSchema`, …). The app-local
   `ApiErrorEnvelope` in `apps/web/lib/api-error.ts` stays app-local and
   unchanged. Fix discriminated-union narrowing in the run machine, run
   client, and their consumers. Handle the new `model.error` event in the
   trace-viewer tone map and the graph derivation, and teach the two tolerant
   `TraceEvent.data` readers the live runner's payload shapes.
2. **Demo-data strictness.** Make `@repo/demo-data`'s recorded run satisfy the
   strict `AgentRunResultSchema` / `EvalSummarySchema` (typecheck is currently
   red on `roofing-run.ts`), proven by parsing it in tests.
3. **Live runtime adapter.** A new adapter in `apps/web/lib/runtime/` builds
   on `@repo/mastra-runtime`'s runner and executes the validated
   `AgentRunRequest`. BYOK request credentials pass through; server env vars
   work via the runner's default ambient environment. The route keeps its
   Effect pipeline and error envelope. The stub adapter remains **only as a
   test double**.
4. **Approval surface.** `approval_required` results carry typed
   `proposedActions`; render them minimally in the existing approval UI state
   (type + description + optional integration). No approve/reject workflow.
5. **Docs truth.** README capabilities table gains real "Live" rows, stub
   language is removed, the package map gains the three runtime packages,
   `docs/architecture.md` reflects the runner in the request lifecycle and
   describes the contracts as Zod-first, `docs/security.md` describes the live
   credential path.

### Out of scope (belongs to other milestones or lanes)

- Any change to `packages/contracts`, `packages/model-registry`,
  `packages/mastra-runtime`, `packages/evals`, or `.github/` — those are the
  runtime lane's, frozen for us. If something in them blocks integration,
  report the blocker; do not patch.
- New `@repo/ui` components (this milestone composes existing primitives;
  `packages/ui` is untouched).
- Approve/reject actions, approval persistence, or resuming a paused run —
  the approval UI is read-only in v0.1.
- Streaming trace events during live runs (roadmap).
- New recorded scenarios or a recorded `approval_required` demo run
  (Milestone E owns recorded data content; the existing completed run stays).
- Landing page (A), provider config options (C), BYOK drawer (D), demo
  playback mechanics (E), graph topology/layout (F), trace list layout (G),
  eval panel layout (H) — all only touched where the contract forces it.
- Live in-app eval scoring. Live runs carry no `EvalSummary`; the Evals tab
  still shows the recorded summary only while the recorded run is the latest
  result (`selectVisibleEvalSummary` is unchanged).
- Rendering the Architecture tab (still an `EmptyState` placeholder; no
  milestone has specced it).

---

## 2. File inventory

Placement rule: reusable presentational pieces live in `packages/ui`
(`@repo/ui`); pages, composition, and contract-typed logic live in
`apps/web`. **This milestone adds no `@repo/ui` components** — the approval
surface is app composition over existing primitives (chips echo the
`TraceRow` node-chip recipe; the pill is the existing `StatusPill`).

### Create

| File | Role |
| --- | --- |
| `apps/web/lib/runtime/live-adapter.ts` | The live `RuntimeAdapter`: wraps a `RunSolutionArchitect` runner in `Effect.tryPromise`. Exports `createLiveRuntimeAdapter(run?: RunSolutionArchitect): RuntimeAdapter` (default runner: `runSolutionArchitect` from `@repo/mastra-runtime`) and `liveRuntimeAdapter: RuntimeAdapter`. |
| `apps/web/lib/runtime/handle-run.ts` | The route body, extracted so tests can drive it with a fake adapter: `handleRunRequest(adapter: RuntimeAdapter, request: Request): Promise<Response>` plus the exported constant `INVALID_JSON_MESSAGE = "Request body is not valid JSON."`. Contains the exact Effect pipeline currently in `route.ts` (JSON parse → `runAgent` → 200 result / 400 `invalid_request` / 500 `internal_error` envelope). |
| `apps/web/components/workbench/proposed-actions.tsx` | `ProposedActionsPanel({ actions }: { actions: ReadonlyArray<ProposedAction> })` — read-only approval surface (section 3.4). |
| `docs/specs/milestone-j.md` | This spec. |

### Modify

| File | Change |
| --- | --- |
| `apps/web/app/api/agent/run/route.ts` | Becomes a thin binding: `export const POST = (request: Request): Promise<Response> => handleRunRequest(liveRuntimeAdapter, request);`. Route modules must export only Next-recognized names. |
| `apps/web/lib/runtime/run-agent.ts` | `decodeAgentRunRequest` parses with `AgentRunRequestSchema` from `@repo/contracts` (drop the `@/lib/schemas` import). `INVALID_REQUEST_MESSAGE` and the issue-to-detail mapping stay as they are. |
| `apps/web/lib/run-client.ts` | Parse the 200 body with `AgentRunResultSchema` from `@repo/contracts` instead of the retired mirror. Everything else unchanged. |
| `apps/web/lib/run-machine.ts` | Narrow the state union (section 3.2): `completed` carries `CompletedAgentRunResult`, `approval` carries `ApprovalRequiredAgentRunResult`, `failed` carries `result?: FailedAgentRunResult`. `resolveRun` uses `result.error` directly (it is required now — remove the `?? workbenchContent.errors.unknown` fallback; the `errors.unknown` copy entry may stay). |
| `apps/web/lib/trace-view.ts` | `eventTone` gains `case "model.error": return "failure"`. Tolerant readers extended (section 3.3). |
| `apps/web/lib/workflow-graph.ts` | `deriveNodeStates` handles `model.error` (no status change) and the live runner's node ids via an alias map; `approval.required` always patches the `approval` node (section 3.3). |
| `apps/web/components/workbench/brief-form.tsx` | Renders `ProposedActionsPanel` when `state.phase === "approval"` (below the controls, sibling of the failed alert). |
| `apps/web/lib/workbench-content.ts` | New `approval` copy block (exact strings in section 3.4). |
| `apps/web/package.json` | Add `"@repo/mastra-runtime": "workspace:*"` to `dependencies`; run `pnpm install`. |
| `apps/web/next.config.js` | Add `serverExternalPackages: ["@mastra/core"]` so `next build` does not try to bundle Mastra into the route. If `turbo run build --filter=web` passes without it, it may be omitted — verify. |
| `packages/demo-data/src/roofing-run.ts` | `RecordedEvent.data` becomes `TraceEvent["data"]` (i.e. `JsonValue`) instead of `unknown` — this is the current typecheck red. No data values change. |
| `README.md` | New truth (section 3.5). |
| `docs/architecture.md` | New truth (section 3.5). |
| `docs/security.md` | New truth (section 3.5). |

### Delete

| File | Why |
| --- | --- |
| `apps/web/lib/schemas.ts` | The local Zod mirror is retired; `@repo/contracts` exports the authoritative schemas. (It is also currently red: the mirrored shapes no longer satisfy the union types.) |

### Unchanged on purpose

`apps/web/lib/runtime/adapter.ts` (the seam), `apps/web/lib/runtime/stub-adapter.ts`
(kept as a test double, exports `RUNTIME_NOT_INTEGRATED_CODE` /
`RUNTIME_NOT_INTEGRATED_MESSAGE` / `stubRuntimeAdapter`; its header comment may
be reworded to say "test double"), `apps/web/lib/api-error.ts`,
`apps/web/lib/eval-view.ts`, `apps/web/lib/visible-trace.ts`, demo playback,
credentials, provider-config, all of `packages/ui`, and the runtime-lane
packages.

---

## 3. Behavior

### 3.1 Boundary validation — which `@repo/contracts` symbols are used where

| Symbol (from `@repo/contracts`) | Used in |
| --- | --- |
| `AgentRunRequestSchema` | `apps/web/lib/runtime/run-agent.ts` (`decodeAgentRunRequest`) |
| `AgentRunResultSchema` | `apps/web/lib/run-client.ts` (response parsing); tests (route body proof, demo-run proof) |
| `EvalSummarySchema` | `packages/demo-data` test (parse proof) |
| `AgentRunRequest`, `AgentRunResult` types | adapter seam, run pipeline, run client, run machine (unchanged usage) |
| `CompletedAgentRunResult`, `ApprovalRequiredAgentRunResult`, `FailedAgentRunResult` | `apps/web/lib/run-machine.ts` state union |
| `ProposedAction` type | `apps/web/components/workbench/proposed-actions.tsx` props |
| `TraceEvent`, `TraceEventType`, `TRACE_EVENT_TYPES` | trace view, workflow graph, tests (exhaustiveness iteration) |
| `RunSolutionArchitect` type, `runSolutionArchitect` (from `@repo/mastra-runtime`) | `apps/web/lib/runtime/live-adapter.ts` |

Adopting `AgentRunRequestSchema` changes request semantics, deliberately:
blank/whitespace briefs are rejected (`trim().min(1)`), briefs over 20,000
chars are rejected, unknown keys are rejected (`.strict()`), blank credential
strings are rejected, and `modelOverride` without `providerOverride` is
rejected (custom issue at path `providerOverride`). Failures still surface as
`InvalidRequestError` with `INVALID_REQUEST_MESSAGE`
("Request body is not a valid AgentRunRequest.") and non-empty `details`.

Local Zod remains only for shapes the contract does not model: the
`ApiErrorEnvelope` (`apps/web/lib/api-error.ts`) and the tolerant
`TraceEvent.data` readers inside `apps/web/lib/trace-view.ts`.

### 3.2 Run state machine

```ts
export type RunState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "completed"; result: CompletedAgentRunResult }
  | { phase: "approval"; result: ApprovalRequiredAgentRunResult }
  | { phase: "failed"; result?: FailedAgentRunResult; error: RunFailure };
```

`resolveRun` switches on `result.status` (already narrowing correctly under
the union). Failed runs set `error: result.error` — no fallback needed, the
contract requires it. `RUN_ERRORED` still produces `failed` without a
`result`. `selectLatestResult` keeps its `AgentRunResult | undefined`
signature. `RunAction` and the reducer transitions are otherwise unchanged.
Consequence: in the `approval` phase, `state.result.proposedActions` is typed
`ProposedAction[]` with no casts anywhere.

### 3.3 Trace view and graph derivation for live traces

The live runner emits payload shapes the recorded run does not (all events
below verified against `@repo/mastra-runtime` source; do not modify it):

- Runner-level model events (`model.request`, `model.response`,
  `model.error`) carry **no `node`** and data
  `{ attempt, providerId, modelId, selectionSource, errorCode? }`.
- Runner-level `model.fallback` carries data
  `{ attempt, providerId, modelId, selectionSource, errorCode, nextProviderId, nextModelId }`.
- Inner workflow events use node ids `intake-agent`, `ai-architect`,
  `automation-architect`, `integration-architect`, `solution-architect`
  (synthesis), and `solution-architect-workflow` for `workflow.started` /
  `approval.required`. Runner-level `run.failed` has no node.

**`trace-view.ts` changes** (tolerant local Zod; malformed data degrades the
row, never throws):

1. `eventTone("model.error")` → `"failure"`. The switch stays exhaustive over
   `TraceEventType`.
2. Model chip: shown for `model.request`, `model.response`, **and**
   `model.error`. The reader is a union normalized to `{ provider, model }`:
   `{ provider: string, model: string }` (recorded shape) or
   `{ providerId: string, modelId: string }` (runner shape). Chip text stays
   `` `${provider} · ${model}` `` — e.g. `anthropic · claude-opus-4-5`.
3. Fallback detail: a union of the recorded shape
   `{ from: modelInfo, to: modelInfo, reason?, status? }` (rendering exactly
   as today) and the runner shape
   `{ providerId, modelId, nextProviderId, nextModelId, errorCode? }`,
   rendered as `` `${errorCode} · ${providerId} ${modelId} → ${nextProviderId} ${nextModelId}` ``
   (route only, without the `errorCode · ` prefix, when `errorCode` is
   absent). The `Fallback` badge behavior is unchanged.

**`workflow-graph.ts` changes:**

1. Node id resolution: a graph `WorkflowNodeId` matches directly, or through
   the alias map `{ "intake-agent": "intake", "solution-architect": "synthesis" }`.
   Unknown/missing nodes remain ignored.
2. `approval.required` always patches the `approval` node to status
   `"approval"`, regardless of the event's `node` (the topology has exactly
   one gate; the live runner tags this event with the workflow id).
3. `model.error` is added to the ignored case group — it never changes a
   node's status (a fallback may follow; only `run.failed` is terminal).
4. Everything else (fallback counting, `run.completed` clearing pending
   gates, always returning all six node entries) is unchanged.

### 3.4 Live adapter, route, and the approval surface

**`live-adapter.ts`** (Effect only at this boundary; components stay plain
React):

```ts
export const createLiveRuntimeAdapter = (
  run: RunSolutionArchitect = runSolutionArchitect,
): RuntimeAdapter => ({
  run: (request) =>
    Effect.tryPromise({
      try: () => run(request),
      catch: () => new RuntimeError({ message: LIVE_RUNTIME_FAILURE_MESSAGE }),
    }),
});

export const liveRuntimeAdapter: RuntimeAdapter = createLiveRuntimeAdapter();
```

with `export const LIVE_RUNTIME_FAILURE_MESSAGE = "The agent runtime failed unexpectedly."`.
The runner itself never rejects by design (failures come back as
`status: "failed"` results — e.g. `NO_AVAILABLE_MODELS` when no credential is
configured, `ALL_MODELS_FAILED` after exhausting the chain); `tryPromise` is
defense in depth, and the fixed message guarantees no brief or credential can
leak into a 500 envelope. BYOK credentials ride inside the validated
`AgentRunRequest` untouched; server env vars (`OPENAI_API_KEY`,
`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `XAI_API_KEY`,
`OPENROUTER_API_KEY`) work because the default runner resolves the ambient
environment when no request credential covers a provider (request credential
wins per provider).

**Route:** `handleRunRequest` preserves today's semantics exactly — a run
that executes and fails is a `200` with a failed `AgentRunResult`; non-2xx is
always the `ApiErrorEnvelope` (`400 invalid_request` with optional `details`,
`500 internal_error`). `POST` binds `liveRuntimeAdapter`.

**Approval surface.** New copy in `workbenchContent` (exact strings — tests
read these from the module, not literals):

```ts
approval: {
  regionLabel: "Approval gate",
  heading: "Awaiting approval",
  description:
    "This run paused at the approval gate. Nothing reaches an external system until these actions are approved.",
  listLabel: "Proposed actions",
  integrationPrefix: "via",
},
```

`ProposedActionsPanel({ actions })` renders:

- `<section aria-label={approval.regionLabel}>` (role `region`, accessible
  name "Approval gate").
- Header row: visible heading (`<h3>`) "Awaiting approval" and a count
  `` `${n} proposed action${n === 1 ? "" : "s"}` `` (e.g. "2 proposed
  actions").
- The description paragraph.
- `<ul aria-label={approval.listLabel}>` (accessible name "Proposed
  actions"), one `<li>` per action showing: the raw `action.type` id in a
  mono chip (e.g. `send_sms`), `action.description` as body text, and — only
  when `action.integration` is present — `` `${integrationPrefix} ${action.integration}` ``
  (e.g. "via Twilio") in muted text.

No buttons. `BriefForm` renders `<ProposedActionsPanel actions={state.result.proposedActions} />`
if and only if `state.phase === "approval"`; the existing status pill
("Approval required") continues to show via `statusView`. All other phases
render no "Approval gate" region. Data flow: route → `executeRun` parses with
`AgentRunResultSchema` → `RUN_RESOLVED` → reducer `approval` phase →
`BriefForm` → panel. The demo path is unaffected (the recorded run is
`completed`).

### 3.5 README and docs — the new truth

`README.md` (keep the existing H2 order and every currently asserted stable
token — hero lines, mermaid topology labels, eval numbers, provider/strategy
names, BYOK notice, `docs/…` links):

- Capabilities table: header row `| Capability | Status | Notes |`. These
  seven rows read **Live**: Multi-agent orchestration, Multi-provider
  routing, Model fallback, Structured outputs, Tool execution, Human
  approval, Tracing. Automated evals and Regression testing stay recorded /
  CLI-driven (via `@repo/evals`), stated honestly.
- Remove all stub language: the words `runtime_not_integrated` and `stub` (any
  casing) must not appear anywhere in the README. The important-callout and
  the "Example workflow" closing paragraph are rewritten: **Run System**
  executes the Mastra workflow via `@repo/mastra-runtime`; with no key
  configured it returns a well-formed failed result with error code
  `NO_AVAILABLE_MODELS` — bring a key in the settings drawer (or set server
  env vars) for a full live run.
- Project structure gains `packages/mastra-runtime`, `packages/model-registry`,
  and `packages/evals` lines (`@repo/…`, owned by the runtime lane).
- Running locally: mention the optional server env vars, naming at least
  `ANTHROPIC_API_KEY` (BYOK in the UI remains the zero-config path).
- Design decisions: the "Types-only frozen contract" bullet becomes a
  **Zod-first** contract bullet — `@repo/contracts` exports the schemas, the
  app parses at its boundaries with them, and the retired local mirror is
  gone. Roadmap: the runtime-integration item is done — remove or restate it
  as shipped.

`docs/architecture.md` (keep the exact H2 skeleton: System overview / Request
lifecycle / Workflow topology / Contract boundary / Client state / Package
map / Testing strategy):

- System overview + package map add the three runtime packages.
- Request lifecycle: the adapter is `apps/web/lib/runtime/live-adapter.ts`
  building on `createSolutionArchitectRunner` from `@repo/mastra-runtime`;
  `@repo/model-registry` resolves the strategy chain and credentials
  (request credential over environment, per provider). Mention `model.error`
  → `model.fallback` sequences on live runs. The stub is described only as a
  test double.
- Contract boundary: described as **Zod-first** — name
  `AgentRunRequestSchema` and `AgentRunResultSchema` as the parse points. The
  strings `runtime_not_integrated`, `apps/web/lib/schemas.ts`, and
  `types-only` must not appear anywhere in the file.

`docs/security.md` (keep the exact H2 skeleton and both verbatim copy quotes):

- "Trace and log hygiene" and/or "Key lifecycle" updated for the live path:
  name `apps/web/lib/runtime/live-adapter.ts` and state that
  `@repo/model-registry` uses a key only to construct the provider client for
  the request — request credentials take precedence over server environment
  variables, and neither ever appears in `TraceEvent` data, responses, or
  logs. The word `stub` (any casing) must not appear anywhere in the file.

---

## 4. Design direction

References reviewed (21st.dev, adapted — nothing is installed, no external
assets/CDNs/fonts): the **Agent Elements** tool-call cards ("Plan Tool",
"Edit Tool", "Bash Tool" — bordered cards with a compact header row, a
state-driven pill, and an approval footer) and the **human-in-the-loop
Approval Card** pattern. Distilled direction for the one new surface, the
proposed-actions panel, in this repo's shadcn/Tailwind v4 token idiom:

- **A quiet card, not an alert.** Approval is a designed pause, not an error:
  `rounded-lg border border-sky-500/40 bg-sky-500/5 p-4 mt-4`, echoing the
  existing sky "approval" accent (`StatusPill`, `GraphNode`
  `data-[status=approval]`). Contrast with the failed alert's destructive
  palette. Both themes come free via tokens — no raw hex, no new colors.
- **Hierarchy in three steps.** (1) A micro-heading in the workbench's
  established label voice: `text-xs font-semibold tracking-wider uppercase`
  in `text-sky-600 dark:text-sky-400`, with a right-aligned mono count
  (`font-mono text-xs tabular-nums text-muted-foreground`) on the same
  baseline (`flex flex-wrap items-baseline justify-between gap-2`). (2) One
  muted explainer line `mt-1 text-sm text-muted-foreground`. (3) The list.
- **Rows read like trace rows.** `ul` with `mt-3 divide-y divide-border`;
  each `li` is `flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2`. The
  action type is the same chip recipe as the trace node chip —
  `rounded-sm border border-border bg-muted px-1 font-mono text-[11px] text-muted-foreground`
  — so `send_sms` reads as data, the description
  (`text-sm text-foreground`) reads as prose, and the integration
  (`text-xs text-muted-foreground`) trails as metadata ("via Twilio"). Dense,
  technical, scannable; no icons, no buttons, no motion.
- **Placement.** Directly under the brief controls inside the `BriefForm`
  section, where the failed alert lives — run outcome commentary belongs next
  to the run trigger, while tabs below stay pure result surfaces.

Everything else this milestone touches (trace rows, graph nodes, docs) keeps
its existing visual system; live-trace support reuses the exact existing
chip/badge/detail treatments.

---

## 5. Acceptance criteria

Each is independently verifiable in jsdom with Vitest (+ Testing Library,
semantic queries). "Fake runner" means a plain `async` function satisfying
`RunSolutionArchitect`; "fake adapter" means an object satisfying
`RuntimeAdapter` built on `Effect.succeed` / `Effect.fail`.

**AC1 — mirror retired.** `apps/web/lib/schemas.ts` does not exist
(`node:fs` `existsSync` is `false` from a test). Boundary code compiles
against `@repo/contracts` schemas (enforced by the typecheck gate).

**AC2 — request decoding uses the contract schema.**
`decodeAgentRunRequest` (a) succeeds for
`{ brief: "Peak Ridge Roofing needs an intake workflow.", strategy: "balanced" }`;
and fails with `InvalidRequestError`, message
`"Request body is not a valid AgentRunRequest."`, and at least one detail
string for (b) `{ brief: "   ", strategy: "balanced" }`, (c)
`{ brief: "x", strategy: "balanced", modelOverride: "gpt-5.1" }` (no
`providerOverride`), and (d) a valid body plus an unknown extra key.
(Verify via `Effect.runPromiseExit` / `Effect.runSyncExit`.)

**AC3 — response parsing uses the contract schema.** With `globalThis.fetch`
stubbed: (a) an `ok` response whose body is
`{ id, status: "completed", usage, trace }` **without** `output` yields
`RUN_ERRORED` with `workbenchContent.errors.invalidResponse`; (b) an `ok`
response carrying a strict-valid `approval_required` result (with
`proposedActions`) yields `RUN_RESOLVED` whose `result.status` is
`"approval_required"` and whose `proposedActions` deep-equal the payload.

**AC4 — narrowed run machine.** From `{ phase: "running" }`: (a)
`RUN_RESOLVED` with an `approval_required` result → `phase === "approval"`
and `state.result.proposedActions` (accessed without casts after the phase
check) deep-equals the input actions; (b) `RUN_RESOLVED` with a `failed`
result → `phase === "failed"`, `state.error` deep-equals the result's
`error`, and `selectLatestResult(state)?.id` is the result id.

**AC5 — tone map total over the evolved event set.** For every member of
`TRACE_EVENT_TYPES` (imported from `@repo/contracts`), `eventTone(type)` is
one of `"neutral" | "success" | "fallback" | "approval" | "failure"`, and
`eventTone("model.error") === "failure"`.

**AC6 — model chip for both payload shapes.** `toTraceRows`: (a) a
`model.request` event with data `{ provider: "anthropic", model: "claude-opus-4-5" }`
yields `model === "anthropic · claude-opus-4-5"`; (b) a `model.error` event
with data `{ attempt: 1, providerId: "anthropic", modelId: "claude-opus-4-5", selectionSource: "strategy", errorCode: "AGENT_EXECUTION_FAILED" }`
yields the same `model` string and `tone === "failure"`; (c) a `model.error`
event with non-object data yields no `model` and does not throw.

**AC7 — fallback rows for both payload shapes.** `toTraceRows`: (a) the
recorded shape (`{ from, to, reason: "rate_limit", status: 429 }`) still
yields badge `"Fallback"` and detail
`"429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1"`; (b) the
runner shape `{ attempt: 1, providerId: "anthropic", modelId: "claude-opus-4-5", selectionSource: "strategy", errorCode: "AGENT_EXECUTION_FAILED", nextProviderId: "openai", nextModelId: "gpt-5.1" }`
yields badge `"Fallback"` and detail
`"AGENT_EXECUTION_FAILED · anthropic claude-opus-4-5 → openai gpt-5.1"`.

**AC8 — graph derivation handles live traces.** `deriveNodeStates`: (a)
after `agent.started` on node `x` followed by `model.error` (any node or
none), node `x` is still `"running"`; (b) `agent.started` with node
`"intake-agent"` marks `intake` running, and `agent.completed` with node
`"solution-architect"` and `durationMs` marks `synthesis` completed with that
duration; (c) an `approval.required` event with node
`"solution-architect-workflow"` marks the `approval` node `"approval"`.

**AC9 — recorded run passes the strict contract.** In `packages/demo-data`
tests: `AgentRunResultSchema.parse(roofingDemoRun.result)` succeeds and the
parsed status is `"completed"`; `EvalSummarySchema.parse(roofingDemoRun.evalSummary)`
succeeds. (Both schemas imported from `@repo/contracts`.)

**AC10 — live adapter delegates.** `createLiveRuntimeAdapter(fakeRunner)`:
`Effect.runPromise(adapter.run(request))` resolves to exactly the fake's
`AgentRunResult`, and the fake was called once with the same request object —
including `credentials` — unmodified.

**AC11 — live adapter failure channel is safe.** With a fake runner that
rejects (`new Error("boom " + brief)`), `adapter.run(request)` fails with a
`RuntimeError` (tagged `"RuntimeError"`) whose message is
`LIVE_RUNTIME_FAILURE_MESSAGE` and contains neither the brief text nor any
credential value. (Verify via `Effect.runPromiseExit`.)

**AC12 — route body semantics with a fake adapter.** `handleRunRequest`:
(a) a valid body against a fake adapter succeeding with an
`approval_required` result → `200`, and the JSON body parses with
`AgentRunResultSchema` with `proposedActions` intact; (b) non-JSON body →
`400` with envelope `{ error: { code: "invalid_request", message: "Request body is not valid JSON." } }`;
(c) schema-invalid body → `400`, code `invalid_request`, message
`"Request body is not a valid AgentRunRequest."`, non-empty `details`;
(d) a fake adapter failing with `RuntimeError` → `500`, code
`"internal_error"`; (e) for a valid body carrying credentials against a fake
succeeding adapter, the full response text contains no credential value.

**AC13 — POST is wired to the live adapter.** In a test that mocks
`@/lib/runtime/live-adapter` (`vi.mock`) so `liveRuntimeAdapter` is a fake
returning a canned completed result with a known id: `POST` with a valid
body responds `200` and the body's `id` is that known id. In the same file,
`POST` with an invalid body still responds `400`. (This fails if the route
still binds the stub.)

**AC14 — ProposedActionsPanel renders the actions.** Rendering the panel
with two actions — one with `integration: "Twilio"`, one without — shows:
a region named `workbenchContent.approval.regionLabel` ("Approval gate");
the heading text "Awaiting approval"; the count text "2 proposed actions";
a list named "Proposed actions" with exactly 2 listitems; the raw type ids
(e.g. `send_sms`, `change_crm_opportunity`) and both descriptions as text;
"via Twilio" exactly once. With a single action the count reads
"1 proposed action".

**AC15 — approval state shows the panel, others do not.** `BriefForm` with
`state = { phase: "approval", result }` (an `ApprovalRequiredAgentRunResult`
with two actions) shows the "Approval gate" region, both action
descriptions, and a status of "Approval required". With each of the `idle`,
`running`, `completed`, and `failed` states, no "Approval gate" region is in
the document.

**AC16 — client flow end to end.** Rendering `Workbench` with
`globalThis.fetch` stubbed to resolve `200` with a strict-valid
`approval_required` result: after typing a brief and clicking
"Run System", the status shows "Approval required" and the "Approval gate"
region lists every `proposedActions` description from the stubbed payload.

**AC17 — README truth.** `README.md`: (a) for each of Multi-agent
orchestration, Multi-provider routing, Model fallback, Structured outputs,
Tool execution, Human approval, Tracing, a table row matches
`/\| <name>\s*\|\s*Live\b/`; (b) contains `@repo/mastra-runtime`,
`@repo/model-registry`, `@repo/evals`, `packages/mastra-runtime`,
`packages/model-registry`, `packages/evals`, `NO_AVAILABLE_MODELS`,
`Zod-first`, and `ANTHROPIC_API_KEY`; (c) does not contain
`runtime_not_integrated` and does not match `/stub/i`; (d) the existing H2
section order and hero lines from Milestone I are unchanged.

**AC18 — architecture.md truth.** Same H2 skeleton as before (System
overview, Request lifecycle, Workflow topology, Contract boundary, Client
state, Package map, Testing strategy); contains
`createSolutionArchitectRunner`, `@repo/mastra-runtime`,
`@repo/model-registry`, `AgentRunRequestSchema`, `AgentRunResultSchema`,
`model.error`, `Zod-first`, and `live-adapter`; does not contain
`runtime_not_integrated`, `apps/web/lib/schemas.ts`, or `types-only`; still
contains the topology labels, `model.fallback`, `RuntimeAdapter`,
`ApiErrorEnvelope`, and `POST /api/agent/run`.

**AC19 — security.md truth.** Same H2 skeleton as before; still contains
`workbenchContent.settings.persistenceNotice` and
`workbenchContent.settings.description` verbatim plus `ProviderCredentials`,
`credentials`, `localStorage`, `cookies`, `TraceEvent`, `ApiErrorEnvelope`,
and the issues URL; additionally contains `live-adapter.ts` and
`@repo/model-registry`; does not match `/stub/i`.

---

## 6. Test guidance

Vitest + Testing Library, jsdom (`apps/web/vitest.config.mts` already sets
environment, `@` alias, and the `**/*.{test,spec}.{ts,tsx}` include;
`packages/demo-data` runs in `node` env with `src/**/*.{test,spec}.ts`).
Import `describe/it/expect/vi` from `vitest` explicitly. All components under
test are client components — sync-renderable in jsdom. Use semantic queries
(`getByRole` with `name`, `getByText`, `getByLabelText`); no test ids, no
snapshots, no network, no real timers needed for these ACs.

**Hard rule:** never invoke the real runner. Do not import
`@repo/mastra-runtime` in tests except for its *types*; never call `POST`
with a schema-valid body unless `@/lib/runtime/live-adapter` is mocked
(AC13) — an unmocked valid `POST` would execute the live runner and, on a
machine with provider env keys, perform real model calls.

### New test files

| File | Covers | Key imports |
| --- | --- | --- |
| `apps/web/lib/runtime/live-adapter.test.ts` | AC10, AC11 | `createLiveRuntimeAdapter`, `LIVE_RUNTIME_FAILURE_MESSAGE` from `@/lib/runtime/live-adapter`; `RuntimeError` from `@/lib/runtime/adapter`; `Effect`, `Exit`, `Cause` from `effect`; types from `@repo/contracts`; `type RunSolutionArchitect` from `@repo/mastra-runtime` (type-only) |
| `apps/web/lib/runtime/handle-run.test.ts` | AC12 | `handleRunRequest`, `INVALID_JSON_MESSAGE` from `@/lib/runtime/handle-run`; `stubRuntimeAdapter` may serve as one fake; `AgentRunResultSchema` from `@repo/contracts`; `apiErrorEnvelopeSchema` from `@/lib/api-error`; `Effect` from `effect` for fake adapters |
| `apps/web/app/api/agent/run/route-wiring.test.ts` | AC13 | `vi.mock("@/lib/runtime/live-adapter", …)` **before** importing `POST` from `@/app/api/agent/run/route`; the mock's `liveRuntimeAdapter.run` returns `Effect.succeed(cannedResult)` |
| `apps/web/components/workbench/proposed-actions.test.tsx` | AC14 | `ProposedActionsPanel` from `@/components/workbench/proposed-actions`; `workbenchContent` from `@/lib/workbench-content`; `render/screen` from `@testing-library/react`; `type ProposedAction` from `@repo/contracts` |
| `apps/web/app/workbench/approval-surface.test.tsx` | AC16 (and AC15 if preferred here) | `Workbench` from `@/components/workbench/workbench`; stub `globalThis.fetch` via `vi.stubGlobal`; `userEvent` from `@testing-library/user-event` |
| `apps/web/lib/schemas-retired.test.ts` | AC1 | `existsSync` from `node:fs`, `path` — assert the file is gone |

AC2 fits in the existing `run-agent`-adjacent coverage or a new
`apps/web/lib/runtime/run-agent.test.ts`; AC5–AC7 extend
`apps/web/lib/trace-view.test.ts`; AC8 extends
`apps/web/lib/workflow-graph.test.ts`; AC3 extends
`apps/web/lib/run-client.test.ts`; AC4 extends
`apps/web/lib/run-machine.test.ts`; AC9 extends
`packages/demo-data/src/index.test.ts`; AC15 extends the brief-form coverage
inside `apps/web/app/workbench/page.test.tsx` or the new approval-surface
file; AC17 rewrites parts of `apps/web/readme.test.ts`; AC18/AC19 rewrite
parts of `apps/web/docs.test.ts`.

### Existing test files that MUST be updated (they are red today or assert the old truth)

| File | Why / what |
| --- | --- |
| `apps/web/lib/run-machine.test.ts` | Fixture literals must be strict union members (a `completed` fixture needs a real `output`; a `failed` fixture needs `error` and no `output`); drop `result.error` access on non-failed states. Add AC4. |
| `apps/web/lib/run-client.test.ts` | Import `AgentRunResultSchema` from `@repo/contracts` (not `@/lib/schemas`); fixtures must be strict-valid. Add AC3. |
| `apps/web/lib/runtime/stub-adapter.test.ts` | Import switch; narrow with `if (result.status !== "failed") throw …` before touching `error`; `output` does not exist on the failed member — assert via the discriminant instead. The stub is now described as a test double; its behavior is unchanged. |
| `apps/web/app/api/agent/run/route.test.ts` | Import switch to `AgentRunResultSchema`. The two AC17 (Milestone B) tests that `POST` a valid body must be reworked: point them at `handleRunRequest(stubRuntimeAdapter, …)` (same assertions) or fold them into `handle-run.test.ts`; the credentials-no-echo test likewise must not go through the unmocked live route. The invalid-body `POST` tests stay as-is. |
| `apps/web/app/workbench/page.test.tsx` | Result fixtures must be strict union members. The recorded run's output is reusable: narrow `roofingDemoRun.result` on `status === "completed"` and borrow its `output`. |
| `apps/web/lib/trace-view.test.ts` | The `data: unknown`-typed fixture no longer compiles — type event fixtures as `TraceEvent` (data is `JsonValue`). Add AC5–AC7 cases. |
| `apps/web/lib/demo-run.test.ts` | Imports `agentRunResultSchema`/`evalSummarySchema` from the retired mirror — switch to `AgentRunResultSchema`/`EvalSummarySchema` from `@repo/contracts`. |
| `apps/web/lib/provider-config.test.ts` | `agentRunRequestSchema` → `AgentRunRequestSchema` from `@repo/contracts`. |
| `apps/web/lib/credentials.test.ts` | `providerCredentialsSchema` → `ProviderCredentialsSchema` from `@repo/contracts` (it rejects blank strings; `toProviderCredentials` already drops blanks, so behavior assertions hold). |
| `packages/demo-data/src/index.test.ts` | Narrow before member access: `if (roofingDemoRun.result.status !== "completed") throw …` replaces the `output`/`error` optional access (currently red). Add AC9. |
| `apps/web/readme.test.ts` | Rewrite the stub-honesty test to its inverse (README must NOT contain `RUNTIME_NOT_INTEGRATED_CODE`, must not match `/stub/i`); extend the project-structure and capability assertions per AC17. Keep all other assertions. |
| `apps/web/docs.test.ts` | Update token lists per AC18/AC19: remove the expectations for `runtime_not_integrated` and `apps/web/lib/schemas.ts` / `satisfies z.ZodType`, add the new-truth tokens. Keep both H2 skeleton assertions unchanged. |

### Shared fixture recipes (define inside test files; testers may only create test files)

- **Valid `SolutionArchitecture`:** borrow from the recorded run —
  `const recorded = roofingDemoRun.result; if (recorded.status !== "completed") throw new Error("fixture"); const output = recorded.output;`
- **Strict `approval_required` fixture:**
  `{ id: "run-appr-1", status: "approval_required", output, usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15, durationMs: 100 }, trace: [], proposedActions: [ { id: "act-1", type: "send_sms", description: "Send the customer a follow-up SMS with the estimate link.", integration: "Twilio" }, { id: "act-2", type: "change_crm_opportunity", description: "Move the JobNimbus opportunity to Estimate Sent." } ] }`
  — parse it with `AgentRunResultSchema` inside the test to prove validity
  before using it.
- **Fake runner:** `const calls: AgentRunRequest[] = []; const fake: RunSolutionArchitect = async (request) => { calls.push(request); return result; };`
- **Trace timestamps** must be ISO 8601 with offset/Z (the contract enforces
  `z.iso.datetime({ offset: true })`), e.g. `"2026-08-05T14:03:12.000Z"`.

### Developer notes (not ACs, but required for the gates)

- Quality gates: `turbo run lint check-types test` workspace-green plus
  `turbo run build --filter=web`. The current tree fails `check-types` in
  `web` and `@repo/demo-data`; this milestone must end green.
- Add the `@repo/mastra-runtime` workspace dependency before importing it,
  then `pnpm install`. Do not modify any runtime-lane package; if its exports
  do not match this spec, report the blocker.
- Lint: after narrowing, remove the now-impossible `result.error ?? …`
  branch in `run-machine.ts` (`no-unnecessary-condition` would flag it).
- The Effect boundary stays server-side only; `ProposedActionsPanel`,
  `BriefForm`, and `Workbench` remain plain React.
