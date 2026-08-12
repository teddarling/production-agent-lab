# Milestone F — Graph visualization (Graph tab)

This spec is self-contained: the tester and developer read only this document
plus the current code. It builds on the code as it exists on
`feat/workbench-claude` today (workbench shell, provider config, BYOK drawer,
demo mode are done; the Graph tab currently renders only an `EmptyState`).

Governing constraints (from `docs/plan/claude-execution-plan.md` and
`AGENTS.md`): `@repo/contracts` is frozen; reusable presentational pieces live
in `packages/ai` (`@repo/ai`); app composition lives in `apps/web`; functional
TypeScript with pure derivation functions; Vitest + Testing Library in jsdom;
`pnpm` only; no new dependencies are needed for this milestone.

---

## 1. Scope

Milestone F delivers the **Graph tab** of the workbench:

- A **static workflow topology** (no editing): Intake → [AI Architect,
  Automation Architect, Integration Architect] in parallel → Synthesis →
  Approval Gate.
- **Per-node states** — `waiting`, `running`, `completed`, `failed`,
  `approval` — derived **purely from `TraceEvent[]`** by a pure function with
  no React and no IO.
- **Per-node durations** when available (from `agent.completed` events),
  formatted human-readably.
- A **fallback marker** on any node that emitted at least one
  `model.fallback` event (the recorded demo has exactly one, on the
  Automation Architect).
- **Live wiring**: during demo playback the graph animates through node
  states as trace events are revealed; after any resolved run (demo or live)
  the graph reflects the result's full trace. The tab keeps its existing
  empty state when no trace is visible.

### Out of scope (belongs to other milestones or nobody in v0.1)

- **Trace tab** — chronological event list, interleaving, fallback sequence
  rendering (Milestone G). This milestone must not touch the Trace tab.
- **Evals tab** — score bars, baseline/delta, failures list (Milestone H).
- **Architecture tab** — stays `EmptyState` in this milestone.
- **README/docs rewrites** (Milestone I).
- Graph **editing**, drag/drop, zoom/pan, minimaps, node inspection
  popovers/drawers.
- **External graph libraries** (react-flow, dagre, d3, elkjs, …). The
  topology is a fixed 4-stage pipeline; CSS layout is sufficient and keeps
  the bundle honest.
- Parsing `TraceEvent.data` payloads (e.g. provider/model info). The
  fallback marker is derived from `event.type` and `event.node` alone. Model
  info display belongs to the Trace tab (G).
- Streaming trace events from live runs. The v0.1 live path resolves in a
  single response; only demo playback reveals events over time.
- Any change to `packages/contracts` (frozen), `packages/demo-data`, the API
  route, the run state machine, demo playback timing, or persistence of any
  kind.

---

## 2. File inventory

### Create — `packages/ai` (reusable presentational)

| File | Role |
| --- | --- |
| `packages/ai/src/lib/format.ts` | Pure `formatDurationMs(ms: number): string` helper. Generic (Trace and Evals milestones can reuse it), so it lives in the shared package. Exported via the existing `./lib/*` export map as `@repo/ai/lib/format`. |
| `packages/ai/src/components/graph-node.tsx` | `GraphNode` — a presentational workflow-node card: name, optional description, `StatusPill` status, optional preformatted duration, optional badge. Knows nothing about traces, contracts, or the workbench. Imported as `@repo/ai/components/graph-node`. |

### Create — `apps/web` (composition and pure app logic)

| File | Role |
| --- | --- |
| `apps/web/lib/workflow-graph.ts` | Pure module: the static topology (`workflowStages`, node ids/names/descriptions) and `deriveNodeStates(trace)` mapping `TraceEvent[]` → per-node runtime state. No React, no IO. |
| `apps/web/lib/visible-trace.ts` | Pure selector `selectVisibleTrace(run, demo, recordedTrace)` — the single answer to "which trace feeds the result tabs right now". Reuses `revealedEvents` from `lib/demo-playback.ts` and `selectLatestResult` from `lib/run-machine.ts`. |
| `apps/web/components/workbench/workflow-graph.tsx` | `WorkflowGraph` client component: composes the topology + derived states into stage columns with connectors, rendering one `GraphNode` per node. |

### Modify — `apps/web`

| File | Change |
| --- | --- |
| `apps/web/lib/workbench-content.ts` | Add a `graph` copy block (exact strings in §3.4) and extend the `WorkbenchContent` interface accordingly. No existing strings change. |
| `apps/web/components/workbench/result-tabs.tsx` | Add a required `trace: ReadonlyArray<TraceEvent>` prop. The `graph` tab renders `<WorkflowGraph trace={trace} />` when `trace.length > 0`, else the existing `EmptyState` for that tab. All other tabs unchanged. |
| `apps/web/components/workbench/workbench.tsx` | Compute `selectVisibleTrace(state, demo.state, roofingDemoRun.result.trace)` and pass it to `ResultTabs`. No other behavior changes. |

**Placement rationale**: `GraphNode` and `formatDurationMs` are reusable and
scenario-agnostic → `@repo/ai`. The topology (node ids matching this
scenario's trace), the derivation over `TraceEvent[]`, and the tab wiring are
app-specific composition → `apps/web`.

No new dependencies. No changes to `packages/contracts` (frozen),
`packages/demo-data`, `apps/web/lib/schemas.ts`, or any API code.

---

## 3. Behavior

### 3.1 Data flow

```
roofingDemoRun.result.trace ─┐ (during demo playback: revealed prefix)
                             ├─ selectVisibleTrace ─→ ResultTabs.trace
selectLatestResult(state)  ──┘ (after any resolved run: full result.trace)
                                         │
                              Graph tab: trace.length > 0
                                 ├─ yes → WorkflowGraph → deriveNodeStates(trace) → GraphNode ×6
                                 └─ no  → EmptyState ("No workflow graph yet", existing copy)
```

`selectVisibleTrace(run: RunState, demo: DemoState, recorded: ReadonlyArray<TraceEvent>)`:

1. If `demo.phase === "playing"` → `revealedEvents(recorded, demo)` (the
   first `demo.revealed` events of the recorded trace).
2. Otherwise → `selectLatestResult(run)?.trace ?? []`.

Consequences, stated so tests can rely on them:

- Before any run: run state `idle`, demo `idle` → `[]` → Graph tab shows the
  existing empty state ("No workflow graph yet").
- Clicking **Try Recorded Demo**: demo enters `playing` with `revealed: 1`
  and the graph immediately renders with the first event visible; nodes step
  through states as playback reveals events. When playback finishes the run
  state resolves to `completed` with the recorded result, so the graph shows
  the full trace (all nodes completed).
- A live run against the v0.1 stub fails with an error envelope and **no
  result**, so the graph keeps/returns to the empty state. If a future
  runtime returns a failed `AgentRunResult` *with* a trace, the failed run's
  trace renders (see `run.failed` rule below) — the failed `RunState` already
  carries an optional `result`.

### 3.2 Topology and node-state derivation (pure, in `apps/web/lib/workflow-graph.ts`)

Node ids must match the recorded trace exactly:

```ts
export type WorkflowNodeId =
  | "intake"
  | "ai-architect"
  | "automation-architect"
  | "integration-architect"
  | "synthesis"
  | "approval";
```

Topology — four stages, in order; only stage 2 is parallel:

| Stage | `parallel` | Nodes (in order) |
| --- | --- | --- |
| 1 | false | `intake` |
| 2 | true | `ai-architect`, `automation-architect`, `integration-architect` |
| 3 | false | `synthesis` |
| 4 | false | `approval` |

Exported shape (exact field names; keep it boring):

```ts
export interface WorkflowNode {
  readonly id: WorkflowNodeId;
  readonly name: string;
  readonly description: string;
}
export interface WorkflowStage {
  readonly id: string;                       // e.g. "stage-intake"
  readonly parallel: boolean;
  readonly nodes: ReadonlyArray<WorkflowNode>;
}
export const workflowStages: ReadonlyArray<WorkflowStage>;
```

Node display copy (exact):

| id | name | description |
| --- | --- | --- |
| `intake` | Intake | Normalizes the client brief into structured requirements. |
| `ai-architect` | AI Architect | Designs the agent and model workflow. |
| `automation-architect` | Automation Architect | Designs the business process automations. |
| `integration-architect` | Integration Architect | Plans integrations with existing systems. |
| `synthesis` | Synthesis | Merges the three plans into one architecture. |
| `approval` | Approval Gate | Human sign-off before the plan is delivered. |

Derivation:

```ts
export type WorkflowNodeStatus =
  | "waiting" | "running" | "completed" | "failed" | "approval";

export interface WorkflowNodeState {
  readonly status: WorkflowNodeStatus;
  readonly durationMs?: number;
  readonly fallbackCount: number;
}

export function deriveNodeStates(
  trace: ReadonlyArray<TraceEvent>,
): Readonly<Record<WorkflowNodeId, WorkflowNodeState>>;
```

Rules — a single left-to-right fold over the trace (recorded traces are
chronological); later events override earlier status; the result always
contains **all six node ids**:

1. Every node starts as `{ status: "waiting", fallbackCount: 0 }` with no
   `durationMs`.
2. Events whose `node` is missing or is not one of the six
   `WorkflowNodeId`s never change per-node state (and must never throw) —
   except rule 7.
3. `agent.started` (known node) → `status: "running"`.
4. `agent.completed` (known node) → `status: "completed"`,
   `durationMs: event.durationMs` (may be `undefined`; copy it as-is).
5. `approval.required` (known node) → `status: "approval"`.
6. `model.fallback` (known node) → `fallbackCount + 1`; status unchanged.
7. `run.completed` (node irrelevant) → every node currently in
   `"approval"` becomes `"completed"` (the human approved; the gate cleared).
   Its `durationMs` stays unset.
8. `run.failed` **with** a known `node` → that node becomes `"failed"`.
   `run.failed` without a node changes nothing here (run-level failure is
   surfaced by the existing status pill next to the Run button).
9. All other event types (`run.started`, `workflow.started`,
   `model.request`, `model.response`, `tool.started`, `tool.completed`) do
   not change node state.

Use an exhaustive `switch` over `TraceEventType` (with explicit no-op cases)
so a contract change fails typecheck rather than silently misrendering.

### 3.3 Duration formatting (`packages/ai/src/lib/format.ts`)

`formatDurationMs(ms: number): string` — exact rules:

| Input | Rule | Examples |
| --- | --- | --- |
| not finite, or `< 0` | clamp to `0 ms` | `NaN` → `"0 ms"`, `-5` → `"0 ms"` |
| `0 ≤ ms < 1000` | `` `${Math.round(ms)} ms` `` | `0` → `"0 ms"`, `412` → `"412 ms"`, `999` → `"999 ms"` |
| `1000 ≤ ms < 60000` | `` `${(ms / 1000).toFixed(1)} s` `` | `1000` → `"1.0 s"`, `2668` → `"2.7 s"`, `8884` → `"8.9 s"`, `59900` → `"59.9 s"` |
| `ms ≥ 60000` | `` `${minutes}m ${seconds}s` `` with `minutes = Math.floor(ms / 60000)`, `seconds = Math.floor((ms % 60000) / 1000)` | `60000` → `"1m 0s"`, `77052` → `"1m 17s"` |

(Testers: avoid asserting inputs like `7150` whose `.x5` second boundary is
float-rounding sensitive; the examples above are all unambiguous.)

### 3.4 Components and exact copy

#### `GraphNode` (`@repo/ai/components/graph-node`)

```ts
interface GraphNodeProps extends React.ComponentProps<"div"> {
  name: string;
  description?: string;
  status: StatusPillStatus;   // from @repo/ai/components/status-pill
  statusLabel?: string;       // overrides the pill's default label
  duration?: string;          // preformatted, e.g. "2.7 s"
  badge?: string;             // e.g. "Fallback"
}
```

Rendering contract (what tests may rely on):

- Root element has `role="group"`, `aria-label={name}`,
  `data-slot="graph-node"`, and `data-status={status}`.
- The node `name` is rendered as visible text; the `StatusPill` is rendered
  with `status` and `label={statusLabel}` (so it falls back to the pill's
  default labels: Waiting / Running / Completed / Failed / Approval).
- `description`, `duration`, and `badge` render as visible text only when
  provided; when omitted, that text must not appear. The badge uses the
  existing `Badge` component (`@repo/ai/components/badge`, `outline`
  variant) with an amber accent (§4).
- No timers, no effects, no state — a pure presentational component,
  sync-renderable in jsdom.

#### `WorkflowGraph` (`apps/web/components/workbench/workflow-graph.tsx`)

Client component. Props: `{ trace: ReadonlyArray<TraceEvent> }`.

- Calls `deriveNodeStates(trace)` and renders `workflowStages` in order:
  one column per stage, one `GraphNode` per node.
- Root is a `<section aria-label="Workflow graph">` (copy from
  `workbenchContent.graph.regionLabel`), so it is queryable as
  `getByRole("region", { name: "Workflow graph" })`.
- Contains a visually hidden (`sr-only`) paragraph with the topology summary
  copy (below) for screen readers.
- The parallel stage renders the caption **"Runs in parallel"** exactly once
  (visible text). Non-parallel stages render no caption.
- Per node: `name` and `description` from the topology; `status` from the
  derived state; `duration` = `formatDurationMs(durationMs)` only when
  `durationMs` is present; `badge` = `"Fallback"` only when
  `fallbackCount > 0`; `statusLabel` = `"Needs approval"` only when the
  derived status is `"approval"` (all other statuses use pill defaults).
- Connectors between stages are purely decorative `aria-hidden="true"`
  elements (no text content that could pollute queries).
- No timers, no effects — renders synchronously from props.

#### Copy block added to `workbenchContent` (`apps/web/lib/workbench-content.ts`)

```ts
graph: {
  regionLabel: "Workflow graph",
  topologySummary:
    "Intake fans out to three architects in parallel; Synthesis merges their plans and hands off to the Approval Gate.",
  parallelCaption: "Runs in parallel",
  fallbackBadge: "Fallback",
  approvalStatusLabel: "Needs approval",
},
```

Extend the `WorkbenchContent` interface with the matching readonly `graph`
member. The Graph tab's existing empty-state copy is unchanged:
title **"No workflow graph yet"**, description **"Run the system to
visualize the agent workflow topology."**

#### `ResultTabs` change

`ResultTabsProps` becomes `{ result?: AgentRunResult; trace: ReadonlyArray<TraceEvent> }`.
For the `graph` tab: `trace.length > 0` → `<WorkflowGraph trace={trace} />`,
else the existing `EmptyState`. The `json` tab and all other tabs are
untouched.

#### `Workbench` change

```tsx
const visibleTrace = selectVisibleTrace(
  state,
  demo.state,
  roofingDemoRun.result.trace,
);
// ...
<ResultTabs result={selectLatestResult(state)} trace={visibleTrace} />
```

### 3.5 Contract types and boundary validation

- Types consumed from `@repo/contracts`: `TraceEvent`, `TraceEventType`
  (derivation and component props), `AgentRunResult` (existing
  `ResultTabs`/`run-machine` surfaces). No parallel shapes: node states are a
  *derived view*, not a new contract.
- **No new Zod schemas and no `apps/web/lib/schemas.ts` changes.** Every
  trace that reaches the graph is already trusted at its boundary: live-run
  responses are parsed by `agentRunResultSchema` in `lib/run-client.ts`, and
  the recorded demo trace is typechecked against `@repo/contracts` at
  compile time in `packages/demo-data`. `TraceEvent.data` is never read, so
  no payload validation is needed.
- **No Effect usage**: this milestone has no effectful boundary (no IO, no
  route changes). Everything new is pure functions + idiomatic React,
  matching the plan's rule that the React tree stays plain React.

### 3.6 Recorded trace reference (for exact test fixtures)

`roofingDemoRun.result.trace` (from `@repo/demo-data`) has 26 events. Index
table (offset ms → type / node / durationMs):

| idx | type | node | durationMs |
| --- | --- | --- | --- |
| 0 | run.started | — | — |
| 1 | workflow.started | — | — |
| 2 | agent.started | intake | — |
| 3 | model.request | intake | — |
| 4 | model.response | intake | 2633 |
| 5 | agent.completed | intake | 2668 |
| 6 | agent.started | ai-architect | — |
| 7 | model.request | ai-architect | — |
| 8 | agent.started | automation-architect | — |
| 9 | model.request | automation-architect | — |
| 10 | agent.started | integration-architect | — |
| 11 | model.request | integration-architect | — |
| 12 | model.fallback | automation-architect | — |
| 13 | model.request | automation-architect | — |
| 14 | model.response | ai-architect | 7116 |
| 15 | agent.completed | ai-architect | 7150 |
| 16 | model.response | integration-architect | 7634 |
| 17 | agent.completed | integration-architect | 7668 |
| 18 | model.response | automation-architect | 7489 |
| 19 | agent.completed | automation-architect | 8884 |
| 20 | agent.started | synthesis | — |
| 21 | model.request | synthesis | — |
| 22 | model.response | synthesis | 5215 |
| 23 | agent.completed | synthesis | 5267 |
| 24 | approval.required | approval | — |
| 25 | run.completed | — | 17052 |

Useful prefixes: `trace.slice(0, 12)` (three architects running),
`trace.slice(0, 13)` (fallback recorded), `trace.slice(0, 25)` (approval
pending), full trace (approved → everything completed).

---

## 4. Design direction

References distilled (21st.dev): **AI Agent Pipeline** (monolythdev) — a
request flowing through stages that fan out into parallel workers, with a
quiet technical-instrument tone; **N8N Workflow Block** — node cards joined
by thin connectors whose borders carry the execution state; **AI Task List /
Task Steps** (educalvolpz, ddoemonn) — status-driven rows that transition in
place (pending → active → done/failed) with restrained motion and
reduced-motion respect. The direction below is complete on its own; no
external assets, fonts, images, or CDN references.

**Layout.** The graph reads left-to-right as a pipeline on desktop and
top-to-bottom on small screens. Root: `section` with
`flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0`, padded `p-4`,
on a `rounded-lg border border-border` panel. Optional canvas texture: a
pure-CSS dot grid,
`bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]`
— tokens only, works in both themes. Each stage is a
`flex flex-col gap-3` column with `lg:flex-1`(max `lg:max-w-60`); the
parallel stage stacks its three nodes vertically. Connectors between stages:
`aria-hidden` flex elements — on `lg` a horizontal `h-px w-8 bg-border`
rule (grow `lg:flex-1 lg:min-w-6`), on mobile a vertical `w-px h-6
bg-border mx-auto` — with a 6px square rotated 45° (`size-1.5 rotate-45
border-t border-r border-border`) as the arrowhead. No icon dependency.

**Node card hierarchy.** `rounded-lg border bg-card p-3 shadow-xs
transition-colors duration-300`. Header row: node name `text-sm font-medium
text-card-foreground` on the left, `StatusPill` on the right
(`flex items-start justify-between gap-2`). Description: `mt-1 text-xs
leading-relaxed text-muted-foreground`. Footer (only when duration or badge
present): `mt-2 flex items-center justify-between gap-2`; duration in
`font-mono text-xs tabular-nums text-muted-foreground`; fallback `Badge`
variant `outline` with `border-amber-500/40 text-amber-600
dark:text-amber-400`.

**State encoding** — via the `data-status` attribute on the card so styling
stays declarative and testable; accents match the existing `StatusPill` and
`DemoPanel` palette exactly (amber = running/fallback, emerald = completed,
sky = approval, `destructive` = failed):

- `waiting`: default `border-border`; dim the whole card with
  `data-[status=waiting]:opacity-60` so untouched nodes recede.
- `running`: `data-[status=running]:border-amber-500/40`; the pill's pulsing
  dot (already `animate-pulse`) is the only motion.
- `completed`: `data-[status=completed]:border-emerald-500/30`.
- `failed`: `data-[status=failed]:border-destructive/40`.
- `approval`: `data-[status=approval]:border-sky-500/40`.

**Captions.** The parallel-stage caption ("Runs in parallel") is a micro
label: `text-[10px] font-semibold uppercase tracking-wider
text-muted-foreground`.

**Tone and motion.** Technical instrument panel, dense but calm: numbers in
mono with `tabular-nums`, color used only to encode state, both themes free
via tokens (no hard-coded light/dark colors beyond the shared
amber/emerald/sky accents already used elsewhere). Motion is limited to
`transition-colors` on cards and the pill's existing pulse — no new
keyframes, nothing that needs `prefers-reduced-motion` overrides.

---

## 5. Acceptance criteria

Every criterion is independently verifiable with Vitest + Testing Library in
jsdom using semantic queries (roles, accessible names, visible text) and
plain assertions on pure functions. No browser, network, screenshots, or
pixel comparisons. "The recorded trace" means `roofingDemoRun.result.trace`
imported from `@repo/demo-data` (index table in §3.6).

**Pure topology and derivation (`apps/web/lib/workflow-graph.ts`)**

- **AC1** `workflowStages` has exactly 4 stages in pipeline order. Stage 1
  contains node `intake`; stage 2 has `parallel: true` and exactly the nodes
  `ai-architect`, `automation-architect`, `integration-architect` in that
  order; stages 3 and 4 contain `synthesis` and `approval` respectively;
  stages 1, 3, 4 have `parallel: false`. Node names are exactly: Intake, AI
  Architect, Automation Architect, Integration Architect, Synthesis,
  Approval Gate.
- **AC2** `deriveNodeStates([])` returns an entry for **all six** node ids,
  each `{ status: "waiting", fallbackCount: 0 }` with `durationMs`
  undefined.
- **AC3** `deriveNodeStates(trace.slice(0, 12))` yields: `intake`
  `{ status: "completed", durationMs: 2668 }`; `ai-architect`,
  `automation-architect`, `integration-architect` all `status: "running"`;
  `synthesis` and `approval` `status: "waiting"`; every `fallbackCount` is 0.
- **AC4** `deriveNodeStates(trace.slice(0, 13))` yields
  `automation-architect` `{ status: "running", fallbackCount: 1 }`; all
  other nodes keep `fallbackCount: 0`.
- **AC5** `deriveNodeStates(trace.slice(0, 25))` yields `approval`
  `status: "approval"` and `synthesis`
  `{ status: "completed", durationMs: 5267 }`.
- **AC6** `deriveNodeStates(trace)` (full trace) yields all six nodes
  `status: "completed"`; `automation-architect` has `durationMs: 8884` and
  `fallbackCount: 1`; `approval` has `durationMs` undefined.
- **AC7** With a synthetic trace `[agent.started(node: "intake"),
  run.failed(node: "intake")]`, `intake` is `status: "failed"` and the other
  five nodes stay `waiting`. A `run.failed` event **without** a `node`
  changes no node's status.
- **AC8** Per-node events with an unknown `node` (e.g. `"mystery"`) or with
  no `node` neither throw nor change any known node's state: appending
  `agent.started`, `agent.completed`, `model.fallback`, and
  `approval.required` events with node `"mystery"` (or no node) to any trace
  leaves `deriveNodeStates`'s output deep-equal to the output without them.
  (Do not use `run.completed`/`run.failed` in this fixture — rule 7 acts
  regardless of node, and rule 8 is covered by AC7.)

**Shared helpers and presentational component (`packages/ai`)**

- **AC9** `formatDurationMs` returns exactly: `"0 ms"` for `0`, `-5`, and
  `NaN`; `"412 ms"` for `412`; `"999 ms"` for `999`; `"1.0 s"` for `1000`;
  `"2.7 s"` for `2668`; `"8.9 s"` for `8884`; `"59.9 s"` for `59900`;
  `"1m 0s"` for `60000`; `"1m 17s"` for `77052`.
- **AC10** `GraphNode` rendered with
  `{ name: "Intake", description: "Reads the brief.", status: "completed", duration: "2.7 s", badge: "Fallback" }`
  exposes a `group` role with accessible name "Intake" whose root element
  has `data-status="completed"`, and shows the visible texts "Completed"
  (pill default), "Reads the brief.", "2.7 s", and "Fallback". Rendered with
  only `{ name: "Synthesis", status: "approval", statusLabel: "Needs approval" }`
  it shows "Needs approval", does not show the default "Approval" label
  text, and renders no duration or badge text.

**Graph composition (`apps/web/components/workbench/workflow-graph.tsx`)**

- **AC11** `<WorkflowGraph trace={fullTrace} />` renders a `region` with
  accessible name "Workflow graph" containing exactly six `group` roles
  named Intake, AI Architect, Automation Architect, Integration Architect,
  Synthesis, and Approval Gate; each of the six groups contains the text
  "Completed"; the Intake group contains "2.7 s"; the Automation Architect
  group contains "8.9 s" and "Fallback"; no other group contains
  "Fallback".
- **AC12** `<WorkflowGraph trace={trace.slice(0, 13)} />`: the Automation
  Architect group contains "Running" and "Fallback"; the Synthesis group
  contains "Waiting" and no duration text; the Intake group contains
  "Completed" and "2.7 s".
- **AC13** `<WorkflowGraph trace={trace.slice(0, 25)} />`: the Approval Gate
  group contains "Needs approval".
- **AC14** With any trace (use the full recorded trace):
  the visible caption "Runs in parallel" appears exactly once, and the
  topology summary text ("Intake fans out to three architects in parallel;
  Synthesis merges their plans and hands off to the Approval Gate.") is in
  the document.

**Wiring (`apps/web`)**

- **AC15** `ResultTabs` rendered with `trace={[]}` (and no `result`) shows
  the empty-state title "No workflow graph yet" and no "Workflow graph"
  region; rendered with `trace={fullTrace}` it shows the "Workflow graph"
  region and not that empty-state title. (The Graph tab is the default
  active tab, so no tab clicking is required.)
- **AC16** `selectVisibleTrace`: with demo
  `{ phase: "playing", revealed: 5, total: 26 }` it returns exactly the
  first 5 recorded events regardless of run state; with demo
  `{ phase: "done" }` and run state
  `{ phase: "completed", result: roofingDemoRun.result }` it returns the
  full recorded trace; with run `{ phase: "idle" }` and demo
  `{ phase: "idle" }` it returns an empty array.
- **AC17** Workbench integration (fake timers): render `<Workbench />`,
  click "Try Recorded Demo" — the "Workflow graph" region appears and
  contains a group named "Intake". After advancing timers past the full
  playback window plus hold (6000 + 400 ms, wrapped in `act`), the Approval
  Gate group contains "Completed".

---

## 6. Test guidance

All test files must match `**/*.{test,spec}.{ts,tsx}` and import
`describe/it/expect` (and `vi` where needed) from `vitest` explicitly — no
globals. Both packages already ship jsdom + Testing Library + jest-dom via
their `vitest.setup.ts`. Every component under test is a sync-renderable
client component (no async server components anywhere in scope).

Create:

| Test file | Covers | Imports |
| --- | --- | --- |
| `packages/ai/src/lib/format.test.ts` | AC9 | `formatDurationMs` from `@repo/ai/lib/format` (the package vitest config aliases `@repo/ai` → `src`) |
| `packages/ai/src/components/graph-node.test.tsx` | AC10 | `GraphNode` from `@repo/ai/components/graph-node`; `render, screen, within` from `@testing-library/react` |
| `apps/web/lib/workflow-graph.test.ts` | AC1–AC8 | `workflowStages`, `deriveNodeStates` from `@/lib/workflow-graph`; `roofingDemoRun` from `@repo/demo-data`; `TraceEvent` type from `@repo/contracts` for synthetic fixtures |
| `apps/web/lib/visible-trace.test.ts` | AC16 | `selectVisibleTrace` from `@/lib/visible-trace`; `RunState` from `@/lib/run-machine`; `DemoState` from `@/lib/demo-playback`; `roofingDemoRun` from `@repo/demo-data` |
| `apps/web/components/workbench/workflow-graph.test.tsx` | AC11–AC14 | `WorkflowGraph` from `@/components/workbench/workflow-graph`; `roofingDemoRun` from `@repo/demo-data` |
| `apps/web/components/workbench/result-tabs.test.tsx` | AC15 | `ResultTabs` from `@/components/workbench/result-tabs`; `roofingDemoRun` from `@repo/demo-data` |
| `apps/web/app/workbench/graph-playback.test.tsx` | AC17 | `Workbench` from `@/components/workbench/workbench` |

Practical notes:

- Query nodes semantically: `screen.getByRole("group", { name: "Intake" })`,
  then scope with `within(node).getByText("Completed")`. The graph region is
  `screen.getByRole("region", { name: "Workflow graph" })`.
- Synthetic `TraceEvent` fixtures for AC7/AC8 need only
  `{ id, timestamp, type, label }` plus an optional `node` — use any valid
  ISO timestamps; derivation never parses them.
- For AC17 follow the established pattern in
  `apps/web/app/workbench/demo-mode.test.tsx`: `vi.useFakeTimers()` in
  `beforeEach` (restore real timers in `afterEach`), drive the button with
  `fireEvent.click` (or `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`),
  and wrap `vi.advanceTimersByTime(6400)` in `act(...)`. Playback reveals
  events over `DEMO_PLAYBACK_WINDOW_MS = 6000` plus
  `DEMO_COMPLETE_HOLD_MS = 400`.
- Multiple nodes legitimately show the same pill text (e.g. several
  "Waiting" or "Completed") — always assert within a node's `group`, or use
  `getAllBy*` when counting across the graph.
- Do not assert Tailwind class names, colors, or layout geometry; the
  `data-status` attribute (AC10) is the styling hook and the only
  presentational attribute tests should touch.
- Avoid asserting formatted durations for inputs at `.x5` second boundaries
  (float rounding); the values pinned in AC9/AC11 are unambiguous.
