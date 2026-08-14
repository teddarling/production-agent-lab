# Milestone B — Workbench shell (`/workbench`) + `POST /api/agent/run`

Spec owner: Planner. Audience: Tester (writes failing tests from this document
alone) and Developer (makes them pass). This document plus the current code
state is the entire input for this milestone — it must be read as
self-contained.

Governing constraints (from `docs/plan/claude-execution-plan.md` and
`AGENTS.md`): `packages/contracts` is FROZEN and read-only; runtime-facing data
crosses boundaries as `@repo/contracts` types validated by the Zod schemas in
`apps/web/lib/schemas.ts`; Effect at effectful boundaries (API route, parsing
pipeline) with typed errors, idiomatic React in the tree; reusable
presentational pieces in `@repo/ui`, composition in `apps/web`; no persistence
of anything user-entered; no credentials in logs, traces, or responses; pnpm
only; no new external assets, fonts, images, or CDN references.

---

## 1. Scope

Milestone B delivers the workbench application shell and the run API:

1. **`/workbench` page** — full-viewport app frame: header bar; left
   configuration rail (Scenario, Strategy, Provider, Model); main column with
   Client Brief textarea + "Run System" button + run status; bottom tab strip
   with five tabs: Graph | Trace | Architecture | Evals | JSON.
2. **Scenario v0.1** — a single scenario, "Agency Solution Architect", with a
   prefillable roofing-company example brief (exact copy in §3.1).
3. **`POST /api/agent/run`** — parses the body with `agentRunRequestSchema`,
   runs an Effect pipeline against a `RuntimeAdapter` interface. The v0.1
   adapter is a typed stub that returns a structured `runtime_not_integrated`
   **failed `AgentRunResult`**. Boundary errors return a typed error envelope.
4. **Client run state machine** — a pure reducer over
   `idle → running → completed | failed | approval`, driving the status pill,
   failure alert, and button enablement.
5. **Live JSON tab** — after any run that produced an `AgentRunResult`, the
   JSON tab renders the pretty-printed payload. (This is the one tab whose real
   content ships in B; with the stub adapter, the failed-run payload is the
   demonstrable end-to-end path.)
6. **New `@repo/ui` primitives** — `tabs`, `label`, `textarea`,
   `native-select`, `status-pill`, `empty-state` (reused by milestones C–H).

### Out of scope (belongs to other milestones)

- **Milestone C — Provider configuration**: the "Custom" strategy option,
  Primary/Fallback 1/Fallback 2 provider+model pickers, the typed model config
  module, and sending `providerOverride`/`modelOverride`. In B the Provider and
  Model controls are visible but disabled "Auto" placeholders, and the request
  never includes overrides.
- **Milestone D — BYOK settings drawer**: any UI that collects API keys. In B
  `credentials` exists only as a pass-through field in the schemas and route;
  no UI reads or writes it.
- **Milestone E — Demo mode**: recorded runs, "Try Recorded Demo", timed
  playback, "Run Live With Your API Key", and any change to
  `packages/demo-data` (that package is not touched in B). Detailed rendering
  of the **Architecture** tab also waits for E, when real
  `SolutionArchitecture` data first exists — in B that tab is an empty state.
- **Milestone F — Graph tab content**: node states/durations derived from
  `TraceEvent[]`. B ships the tab with an empty state only.
- **Milestone G — Trace tab content**: the chronological event list. Empty
  state only in B (even though the stub result contains two trace events —
  rendering them is G's job).
- **Milestone H — Evals tab content**: score bars, baseline/delta, failures.
  Empty state only in B.
- **Milestone I**: README/docs changes.
- Also out of scope: real runtime integration (other team), streaming
  responses, run history/persistence, theming toggle UI, changes to the
  landing page, changes to `packages/contracts`, `packages/demo-data`, or any
  runtime-lane package.

**No dependency changes are needed.** `apps/web` already has `effect`, `zod`,
`@repo/contracts`, `@repo/ui`, and the test stack; `packages/ui` already has
`radix-ui` and `lucide-react`. Do not edit any `package.json` or the catalog.

---

## 2. File inventory

All files are **new**; no existing file is modified in this milestone.

### `packages/ui` — reusable presentational primitives

| File | Role |
| --- | --- |
| `packages/ui/src/components/tabs.tsx` | Standard shadcn/ui (new-york) `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` built on `import { Tabs as TabsPrimitive } from "radix-ui"`. Exposes proper `tablist`/`tab`/`tabpanel` semantics. |
| `packages/ui/src/components/label.tsx` | Standard shadcn/ui `Label` on `radix-ui`'s Label primitive. |
| `packages/ui/src/components/textarea.tsx` | Standard shadcn/ui `Textarea` (`React.ComponentProps<"textarea">`, token-styled). |
| `packages/ui/src/components/native-select.tsx` | Styled **native** `<select>` (`NativeSelect`) — wrapper `div.relative` + `select` with `appearance-none` and a `lucide-react` `ChevronDown` icon (`aria-hidden`, `pointer-events-none`). Native select is chosen over Radix Select deliberately: it is fully keyboard/AT accessible and reliably testable in jsdom with `userEvent.selectOptions`. Spreads `React.ComponentProps<"select">`. |
| `packages/ui/src/components/status-pill.tsx` | `StatusPill` — run/node status pill (§3.6). Reused later by graph nodes (F) and trace rows (G). |
| `packages/ui/src/components/empty-state.tsx` | `EmptyState` — quiet dashed placeholder panel with `title` + `description` (§3.6). Reused by every not-yet-populated tab. |

These are presentational only: no fetch, no Effect, no app copy — all text
arrives via props (except `StatusPill` default labels).

### `apps/web` — composition, state, boundary

| File | Role |
| --- | --- |
| `apps/web/lib/workbench-content.ts` | Single source of truth for all workbench copy, scenario definition, strategy options, tab definitions, and client-side error copy (§3.1). Pure data, no React — mirrors the existing `landing-content.ts` pattern. |
| `apps/web/lib/api-error.ts` | App-local API error envelope type + Zod schema (§3.5). Deliberately **not** in `schemas.ts`, which mirrors frozen contract types only. |
| `apps/web/lib/run-machine.ts` | Pure client run state machine: `RunState`, `RunAction`, `runReducer`, `selectLatestResult` (§3.3). No React, no IO. |
| `apps/web/lib/run-client.ts` | `executeRun(request: AgentRunRequest): Promise<RunCompletion>` — the client boundary. Calls global `fetch`, validates the response with `agentRunResultSchema` / `apiErrorEnvelopeSchema`, never throws (§3.4). Plain async function by design: the React tree stays idiomatic; server-side boundaries use Effect. |
| `apps/web/lib/runtime/adapter.ts` | `RuntimeAdapter` interface + `RuntimeError` tagged error — the seam the real Mastra runtime will implement later (§3.5). |
| `apps/web/lib/runtime/stub-adapter.ts` | `stubRuntimeAdapter` — v0.1 adapter returning a structured `runtime_not_integrated` failed `AgentRunResult`; exports the pinned code/message constants (§3.5). |
| `apps/web/lib/runtime/run-agent.ts` | Effect pipeline: `InvalidRequestError` tagged error, `decodeAgentRunRequest(body: unknown)`, and `runAgent(adapter, body)` composing decode → `adapter.run` (§3.5). |
| `apps/web/app/api/agent/run/route.ts` | `POST` route handler: reads JSON, runs `runAgent` with the stub adapter via `Effect.runPromise`, maps tagged errors to the envelope. Returns standard `Response.json(...)` (§3.5). |
| `apps/web/app/workbench/page.tsx` | Server component (synchronous): exports `metadata` and renders `<Workbench />`. No data fetching. |
| `apps/web/components/workbench/workbench.tsx` | `"use client"` root: owns `useReducer(runReducer, …)`, brief + strategy state, the run handler; composes header, config panel, brief form, result tabs. |
| `apps/web/components/workbench/workbench-header.tsx` | Header bar (§3.2). |
| `apps/web/components/workbench/config-panel.tsx` | Left configuration rail: Scenario/Strategy/Provider/Model fields (§3.2). Props-driven; no fetch. |
| `apps/web/components/workbench/brief-form.tsx` | Client-brief textarea, "Use example brief", "Run System", status pill region, failure alert (§3.3). Props-driven; no fetch. |
| `apps/web/components/workbench/result-tabs.tsx` | Bottom tab strip + panels; renders `EmptyState`s and the JSON payload view (§3.4). Props-driven. |

Placement rule applied: everything under `packages/ui` is generic and
app-agnostic; everything carrying workbench copy, state, contracts, or IO
lives in `apps/web`.

### Test files (created by the Tester — see §6)

`packages/ui/src/components/status-pill.test.tsx`,
`packages/ui/src/components/empty-state.test.tsx`,
`apps/web/lib/workbench-content.test.ts`,
`apps/web/lib/run-machine.test.ts`,
`apps/web/lib/run-client.test.ts`,
`apps/web/lib/runtime/stub-adapter.test.ts`,
`apps/web/app/api/agent/run/route.test.ts`,
`apps/web/app/workbench/page.test.tsx`.

---

## 3. Behavior

### 3.1 Copy — `apps/web/lib/workbench-content.ts` (exact strings)

Export a single `workbenchContent` object (`as const`-style readonly data,
typed like `landing-content.ts`). Every user-facing string below is pinned
verbatim; tests assert these exact strings.

Top-level:

| Key | Value |
| --- | --- |
| `metadataTitle` | `Workbench — Production Agent Lab` |
| `metadataDescription` | `Configure and run the multi-agent system, then inspect the run as a graph, trace, architecture, evals, and raw JSON.` |
| `wordmark` | `production-agent-lab` |
| `pageTitle` | `Workbench` |
| `repoUrl` | `https://github.com/teddarling/production-agent-lab` |

`configuration`:

| Key | Value |
| --- | --- |
| `heading` | `Configuration` |
| `scenarioLabel` | `Scenario` |
| `strategyLabel` | `Strategy` |
| `providerLabel` | `Provider` |
| `modelLabel` | `Model` |
| `autoOptionLabel` | `Auto — strategy default` |
| `overridesHint` | `Provider and model overrides unlock with the Custom strategy.` |

`scenario` (one scenario in v0.1):

| Key | Value |
| --- | --- |
| `id` | `agency-solution-architect` |
| `name` | `Agency Solution Architect` |
| `exampleBrief` | the exact paragraph below |

```
Peak Ridge Roofing is a 45-person residential roofing company in the Denver metro area. Leads arrive by phone, a website form, and referrals, and are tracked in a shared spreadsheet. Estimates are written by hand from roof measurements, take three to five days to turn around, and vary between estimators. They want an AI-assisted intake and quoting workflow that captures every lead, drafts consistent estimates from measurements and current material pricing, routes each estimate to the owner for approval, and follows up with the customer automatically. They already use QuickBooks for accounting and JobNimbus as a lightweight CRM, and both must stay.
```

(The brief is a single paragraph with no trailing newline.)

`strategies` — array, in this order, `value` typed as `ModelStrategy`:

| `value` | `label` |
| --- | --- |
| `quality` | `Quality` |
| `balanced` | `Balanced` |
| `fast` | `Fast` |

`brief`:

| Key | Value |
| --- | --- |
| `label` | `Client brief` |
| `placeholder` | `Paste the client brief, or start from the example.` |
| `exampleButton` | `Use example brief` |
| `runButton` | `Run System` |

`status` (labels shown in the run-status region; note the `…` is the single
ellipsis character U+2026):

| Key | Value |
| --- | --- |
| `idle` | `Idle` |
| `running` | `Running…` |
| `completed` | `Completed` |
| `failed` | `Failed` |
| `approval` | `Approval required` |

`errors` (client-side, each `{ code, message }`):

| Key | `code` | `message` |
| --- | --- | --- |
| `network` | `network_error` | `Could not reach the run endpoint. Check your connection and try again.` |
| `invalidResponse` | `invalid_response` | `The run endpoint returned an unexpected response shape.` |
| `unknown` | `unknown_error` | `The run failed without error details.` |
| — plus | `alertTitle` | `Run failed` (string, sibling of the three objects) |

`tabs` — array of five `{ id, label, emptyTitle, emptyDescription }`, in this
order:

| `id` | `label` | `emptyTitle` | `emptyDescription` |
| --- | --- | --- | --- |
| `graph` | `Graph` | `No workflow graph yet` | `Run the system to visualize the agent workflow topology.` |
| `trace` | `Trace` | `No trace events yet` | `Run the system to capture structured trace events.` |
| `architecture` | `Architecture` | `No solution architecture yet` | `Run the system to generate a structured solution architecture.` |
| `evals` | `Evals` | `No eval results yet` | `Eval summaries appear once runs are scored against a reference dataset.` |
| `json` | `JSON` | `No run payload yet` | `The raw AgentRunResult payload appears here after a run.` |

### 3.2 Page shell — header and configuration rail

`/workbench` renders, top to bottom:

**Header** (`<header>`, the page's only `banner` landmark):

- Left cluster: a link with text `production-agent-lab` (the wordmark) to
  `/`; a visual separator (`aria-hidden`, e.g. `/`); the page's only `<h1>`
  with text `Workbench`.
- Right cluster (`ml-auto`): a link named `GitHub` to `repoUrl`, with
  `target="_blank"` and `rel` containing both `noopener` and `noreferrer`
  (same pattern as the landing header).

**Configuration rail** (`<aside aria-label="Configuration">` — a
`complementary` landmark with accessible name `Configuration`), containing an
`<h2>` reading `Configuration` and four labeled fields, top to bottom
(`Label htmlFor` ↔ control `id` in every case):

1. **Scenario** — `NativeSelect` labeled `Scenario`, exactly one option:
   `Agency Solution Architect` (value `agency-solution-architect`), selected.
   Enabled (more scenarios arrive later); changing it is a no-op in v0.1.
2. **Strategy** — `NativeSelect` labeled `Strategy`, options `Quality`,
   `Balanced`, `Fast` (values `quality` | `balanced` | `fast`), default value
   `balanced`. Controlled by the workbench root: the selected value is the
   `strategy` sent on the next run. **Disabled while a run is in flight.**
3. **Provider** — `NativeSelect` labeled `Provider`, `disabled`, exactly one
   option `Auto — strategy default`.
4. **Model** — `NativeSelect` labeled `Model`, `disabled`, exactly one option
   `Auto — strategy default`.

Below the Provider/Model pair, a hint line with the `overridesHint` copy
(muted, `text-xs`).

The page (`apps/web/app/workbench/page.tsx`) is a **synchronous** server
component: `export default function WorkbenchPage()` returning
`<Workbench />`, plus
`export const metadata = { title: …, description: … } satisfies Metadata`
using `metadataTitle` / `metadataDescription`.

### 3.3 Brief, run flow, and the client state machine

**Brief form** (main column, above the tabs):

- A `Textarea` labeled `Client brief` (visible `Label`), initial value empty,
  `placeholder` from copy. Controlled by workbench root state.
- Button `Use example brief` (`variant="outline"`, `size="sm"`): sets the
  textarea value to `scenario.exampleBrief` exactly. Does not run anything.
- Button `Run System` (primary, `type="button"`): **disabled** when the
  trimmed brief is empty OR a run is in flight; enabled otherwise.
- Status region: an element with `role="status"` containing a `StatusPill`.
  Mapping from state phase → pill status + label (labels from
  `workbenchContent.status`):

  | Phase | `StatusPill` `status` | Visible label |
  | --- | --- | --- |
  | `idle` | `idle` | `Idle` |
  | `running` | `running` | `Running…` |
  | `completed` | `completed` | `Completed` |
  | `failed` | `failed` | `Failed` |
  | `approval` | `approval` | `Approval required` |

- Failure alert: rendered **only** when phase is `failed` — an element with
  `role="alert"` containing the title `Run failed`, the error `code` in a
  `font-mono` element, and the error `message`. Example content after a stub
  run: `Run failed`, `runtime_not_integrated`, and the stub message from §3.5.

**State machine** — `apps/web/lib/run-machine.ts` (pure, exported types +
functions, no React):

```ts
import type { AgentRunResult } from "@repo/contracts";

export interface RunFailure {
  code: string;
  message: string;
}

export type RunState =
  | { phase: "idle" }
  | { phase: "running" }
  | { phase: "completed"; result: AgentRunResult }
  | { phase: "approval"; result: AgentRunResult }
  | { phase: "failed"; result?: AgentRunResult; error: RunFailure };

export type RunAction =
  | { type: "RUN_STARTED" }
  | { type: "RUN_RESOLVED"; result: AgentRunResult }
  | { type: "RUN_ERRORED"; error: RunFailure };

export const initialRunState: RunState = { phase: "idle" };

export function runReducer(state: RunState, action: RunAction): RunState;

/** The most recent AgentRunResult carried by the state, if any. */
export function selectLatestResult(state: RunState): AgentRunResult | undefined;
```

Transition table (the reducer is total — every unlisted (state, action) pair
returns the input state unchanged; it never mutates its arguments):

| Current phase | Action | Next state |
| --- | --- | --- |
| `idle` / `completed` / `failed` / `approval` | `RUN_STARTED` | `{ phase: "running" }` |
| `running` | `RUN_STARTED` | unchanged |
| `running` | `RUN_RESOLVED`, `result.status === "completed"` | `{ phase: "completed", result }` |
| `running` | `RUN_RESOLVED`, `result.status === "approval_required"` | `{ phase: "approval", result }` |
| `running` | `RUN_RESOLVED`, `result.status === "failed"` | `{ phase: "failed", result, error: result.error ?? workbenchContent.errors.unknown }` |
| `running` | `RUN_ERRORED` | `{ phase: "failed", error }` (no `result`) |
| any non-`running` | `RUN_RESOLVED` / `RUN_ERRORED` | unchanged |

`selectLatestResult` returns `state.result` for `completed` / `approval` /
`failed`-with-result, else `undefined`.

**Run handler** (workbench root): on `Run System` click — dispatch
`RUN_STARTED`, build the request
`{ brief, strategy } satisfies AgentRunRequest` (no `providerOverride`,
`modelOverride`, or `credentials` in B), `await executeRun(request)`, dispatch
the returned action.

### 3.4 Client boundary and result tabs

**`apps/web/lib/run-client.ts`:**

```ts
export type RunCompletion =
  | { type: "RUN_RESOLVED"; result: AgentRunResult }
  | { type: "RUN_ERRORED"; error: RunFailure };

export async function executeRun(request: AgentRunRequest): Promise<RunCompletion>;
```

- `POST` to `/api/agent/run` via **global `fetch`** (`globalThis.fetch` — so
  tests can stub it), header `content-type: application/json`, body
  `JSON.stringify(request)`.
- `response.ok` → parse JSON, `agentRunResultSchema.safeParse`:
  - success → `{ type: "RUN_RESOLVED", result }` (the parsed, typed value);
  - failure → `RUN_ERRORED` with `workbenchContent.errors.invalidResponse`.
- `!response.ok` → parse JSON, `apiErrorEnvelopeSchema.safeParse`:
  - success → `RUN_ERRORED` with the envelope's `{ code, message }`;
  - failure → `RUN_ERRORED` with `errors.invalidResponse`.
- Any thrown error (network failure, unparseable body) →
  `RUN_ERRORED` with `errors.network`. **`executeRun` never throws.**

**Result tabs** (`result-tabs.tsx`, props `{ result?: AgentRunResult }` fed
from `selectLatestResult`):

- `@repo/ui` `Tabs` with `defaultValue="graph"`. `TabsList` contains five
  `TabsTrigger`s labeled, in order: `Graph`, `Trace`, `Architecture`, `Evals`,
  `JSON`. Radix provides `tablist`/`tab`/`tabpanel` roles and keyboard
  navigation; the tabpanel's accessible name is its tab's label. Note: Radix
  renders only the active tab's panel content — assertions must select a tab
  first.
- `Graph`, `Trace`, `Architecture`, `Evals` panels: always render an
  `EmptyState` with that tab's `emptyTitle` / `emptyDescription` in B
  (content arrives in F/G/E/H respectively).
- `JSON` panel: when `result` is `undefined`, the JSON tab's `EmptyState`;
  when a result exists, a `<pre>` (with nested `<code>`) containing
  `JSON.stringify(result, null, 2)` — monospace, scrollable
  (`overflow-auto`), token-styled per §4.

### 3.5 `POST /api/agent/run` — adapter, pipeline, route

**Adapter seam** — `apps/web/lib/runtime/adapter.ts`:

```ts
import { Data, type Effect } from "effect";
import type { AgentRunRequest, AgentRunResult } from "@repo/contracts";

/** Unexpected adapter failure (maps to HTTP 500). */
export class RuntimeError extends Data.TaggedError("RuntimeError")<{
  message: string;
}> {}

/** The seam the real Mastra runtime will implement. */
export interface RuntimeAdapter {
  readonly run: (
    request: AgentRunRequest,
  ) => Effect.Effect<AgentRunResult, RuntimeError>;
}
```

A run that *executes and fails* is **not** an error channel value — it is an
`AgentRunResult` with `status: "failed"`, exactly as the frozen contract
models it. The error channel is reserved for adapter malfunctions.

**Stub adapter** — `apps/web/lib/runtime/stub-adapter.ts`:

```ts
export const RUNTIME_NOT_INTEGRATED_CODE = "runtime_not_integrated";
export const RUNTIME_NOT_INTEGRATED_MESSAGE =
  "The agent runtime is not integrated yet. Requests are validated end to end, but this build ships a stub adapter that cannot execute live runs.";

export const stubRuntimeAdapter: RuntimeAdapter = { run: … };
```

`stubRuntimeAdapter.run(request)` is `Effect.sync(() => …)` producing an
`AgentRunResult`:

- `id`: `run_` + `crypto.randomUUID()`.
- `status`: `"failed"`.
- no `output`.
- `usage`: `{ inputTokens: 0, outputTokens: 0, totalTokens: 0, durationMs: 0 }`.
- `trace`: exactly two events (ISO-8601 `timestamp`s from `new Date()`,
  `id`s `evt_` + `crypto.randomUUID()`):
  1. `{ type: "run.started", label: "Run accepted", data: { strategy: request.strategy } }`
  2. `{ type: "run.failed", label: "Run failed: agent runtime not integrated", durationMs: 0, data: { code: RUNTIME_NOT_INTEGRATED_CODE } }`
- `error`: `{ code: RUNTIME_NOT_INTEGRATED_CODE, message: RUNTIME_NOT_INTEGRATED_MESSAGE }`.

The stub must never read, echo, or place `request.credentials` (or the brief)
into the result, trace `data`, or any log.

**Error envelope** — `apps/web/lib/api-error.ts` (app-local; the contract does
not model transport-level errors, so this is not a parallel contract shape):

```ts
export interface ApiErrorBody {
  code: string;
  message: string;
  details?: string[];
}
export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}
export const apiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.string()).optional(),
  }),
}) satisfies z.ZodType<ApiErrorEnvelope>;
```

**Effect pipeline** — `apps/web/lib/runtime/run-agent.ts`:

```ts
export class InvalidRequestError extends Data.TaggedError("InvalidRequestError")<{
  message: string;
  details?: string[];
}> {}

export const decodeAgentRunRequest: (
  body: unknown,
) => Effect.Effect<AgentRunRequest, InvalidRequestError>;

export const runAgent: (
  adapter: RuntimeAdapter,
  body: unknown,
) => Effect.Effect<AgentRunResult, InvalidRequestError | RuntimeError>;
```

`decodeAgentRunRequest` uses `agentRunRequestSchema.safeParse`; on failure it
fails with message `Request body is not a valid AgentRunRequest.` and
`details` = one string per Zod issue, formatted `<dot-joined path>: <issue message>`
(path `(root)` when empty). `runAgent` = decode, then `adapter.run`.

**Route** — `apps/web/app/api/agent/run/route.ts`:

```ts
export async function POST(request: Request): Promise<Response>;
```

Behavior (one Effect program executed with `Effect.runPromise`; return plain
`Response.json(...)` — no `NextResponse` needed):

| Condition | HTTP | Body |
| --- | --- | --- |
| Body is not parseable JSON | 400 | `{ error: { code: "invalid_request", message: "Request body is not valid JSON." } }` |
| JSON fails `agentRunRequestSchema` | 400 | `{ error: { code: "invalid_request", message: "Request body is not a valid AgentRunRequest.", details: [...] } }` (details non-empty) |
| Adapter fails (`RuntimeError`) | 500 | `{ error: { code: "internal_error", message: <error message> } }` |
| Adapter yields an `AgentRunResult` — **any** `status`, including `"failed"` | 200 | the `AgentRunResult` as JSON |

A failed run is a valid, typed result: the client discriminates on
`result.status`, not on HTTP status. The route wires `stubRuntimeAdapter` as
the adapter; the JSON-read step is `Effect.tryPromise` mapped to
`InvalidRequestError`, and tagged errors are matched exhaustively (e.g.
`Effect.catchTags`) to the envelope rows above. The route never logs or echoes
`credentials`.

### 3.6 `@repo/ui` component contracts

**`StatusPill`** (`packages/ui/src/components/status-pill.tsx`):

```ts
export type StatusPillStatus =
  | "idle"
  | "waiting"
  | "running"
  | "completed"
  | "failed"
  | "approval";

export function StatusPill(props: {
  status: StatusPillStatus;
  label?: string; // overrides the default label
} & React.ComponentProps<"span">): React.JSX.Element;
```

Renders a single `<span data-slot="status-pill" data-status={status}>`
containing an `aria-hidden` colored dot (`span`) and the visible label text.
Default labels: `idle` → `Idle`, `waiting` → `Waiting`, `running` →
`Running`, `completed` → `Completed`, `failed` → `Failed`, `approval` →
`Approval`. The `waiting` status exists now because milestone F's graph nodes
need it; B's UI uses the other five.

**`EmptyState`** (`packages/ui/src/components/empty-state.tsx`):

```ts
export function EmptyState(props: {
  title: string;
  description: string;
} & React.ComponentProps<"div">): React.JSX.Element;
```

Renders `<div data-slot="empty-state">` with the title (`<p>`, medium weight)
and description (`<p>`, muted) — both always visible text.

### 3.7 Contract types map (where `@repo/contracts` is used)

| Type | Used in |
| --- | --- |
| `AgentRunRequest` | `run-client.ts` (build/send), `run-agent.ts` (decode target), `adapter.ts`, `stub-adapter.ts`, `route.ts` |
| `AgentRunResult` | `adapter.ts`, `stub-adapter.ts`, `route.ts`, `run-machine.ts`, `run-client.ts`, `result-tabs.tsx` |
| `ModelStrategy` | `workbench-content.ts` (strategy option values), `workbench.tsx` state, `config-panel.tsx` props |
| `TraceEvent` / `TraceEventType` | `stub-adapter.ts` (the two stub events) |
| `UsageSummary` | `stub-adapter.ts` |
| `ProviderCredentials` | pass-through only via `agentRunRequestSchema`; no UI in B |

Boundary validation always goes through `apps/web/lib/schemas.ts`:
`agentRunRequestSchema` in `decodeAgentRunRequest` (server inbound) and
`agentRunResultSchema` in `executeRun` (client inbound). No new schema for a
contract type may be defined anywhere else.

---

## 4. Design direction

References gathered from 21st.dev and distilled (no external assets, fonts,
images, or CDN references may be used — everything below is expressed in
existing Tailwind v4 / shadcn tokens from `packages/ui/src/styles/globals.css`):

1. **"Workbench Sidebar" (nexus-ui)** — dense internal-tool rail: a fixed-width
   left column of compact, stacked field groups under small uppercase section
   labels. Adopted for the configuration rail.
2. **"AI Tool Call" (elements-) / "Tool Calls Section" (heygaia)** — agent-run
   surfaces communicate state with small semantic status chips
   (running/success/error) and show payloads as monospace JSON blocks on a
   muted, bordered surface. Adopted for `StatusPill`, the failure alert, and
   the JSON tab.
3. **"Tabs" (coss.com) + "Empty State" blocks (shadcnui-blocks)** — a quiet
   segmented tab strip on a muted background, and empty panels rendered as
   centered, dashed-border cards with two short lines of muted copy. Adopted
   for the tab strip and every placeholder panel.

**Overall tone**: an instrument panel, not a marketing page. Dense, technical,
readable; neutral surfaces everywhere; chroma is reserved exclusively for run
state. Monospace (`font-mono`, Geist Mono via the existing `--font-mono`
variable) marks machine-ish text: the wordmark, error codes, JSON.

**Layout** (desktop-first, degrades by stacking):

- Shell: `flex min-h-svh flex-col bg-background text-foreground`. Full-bleed
  app frame — unlike the landing page, no `max-w-5xl` container.
- Header: `flex h-14 items-center gap-3 border-b border-border px-4 lg:px-6`.
  Wordmark `font-mono text-sm`, separator `text-muted-foreground/50`, `<h1>`
  `text-sm font-medium` (app-chrome scale — the h1 is for structure, not
  display), right cluster `ml-auto`, links
  `text-sm text-muted-foreground hover:text-foreground`.
- Body: `flex flex-1 flex-col lg:flex-row`.
- Configuration rail: `w-full border-b border-border p-4 lg:w-72 lg:shrink-0 lg:border-b-0 lg:border-r lg:p-5`.
  Section heading `text-xs font-semibold uppercase tracking-wider text-muted-foreground`;
  fields in `mt-4 space-y-5`, each field `space-y-1.5`; `Label`s
  `text-xs font-medium`; selects `h-8 w-full text-sm`; hint
  `text-xs text-muted-foreground`.
- Main column: `flex flex-1 flex-col`. Brief section
  `border-b border-border p-4 lg:p-6`; textarea
  `min-h-36 resize-y text-sm leading-relaxed`; action row
  `mt-3 flex flex-wrap items-center gap-3` with `Run System` first,
  `Use example brief` second, status region `ml-auto`.
- Failure alert: `mt-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3`;
  title `text-sm font-medium text-destructive`; body
  `mt-1 text-sm text-muted-foreground` with the code in
  `font-mono text-xs text-foreground`.
- Tabs region: `flex flex-1 flex-col gap-4 p-4 lg:p-6`. `TabsList` is the
  stock shadcn muted segmented control (`bg-muted rounded-lg p-1`,
  self-start); panels fill remaining height.
- Empty states: `flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border p-10 text-center`;
  title `text-sm font-medium text-foreground`; description
  `max-w-md text-sm text-muted-foreground`.
- JSON view: `max-h-[480px] overflow-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs leading-relaxed`.

**Status color system** (`StatusPill`): pill base
`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium`;
dot `size-1.5 rounded-full`. Per status — the only color in the app frame,
each legible in both themes:

| Status | Pill text/border | Dot |
| --- | --- | --- |
| `idle` / `waiting` | `border-border text-muted-foreground` | `bg-muted-foreground` |
| `running` | `border-amber-500/30 text-amber-600 dark:text-amber-400` | `bg-amber-500 animate-pulse` |
| `completed` | `border-emerald-500/30 text-emerald-600 dark:text-emerald-400` | `bg-emerald-500` |
| `failed` | `border-destructive/30 text-destructive` | `bg-destructive` |
| `approval` | `border-sky-500/30 text-sky-600 dark:text-sky-400` | `bg-sky-500` |

Dark/light: only token classes plus the paired `dark:` palette variants above;
no hard-coded hex values. Class names are presentation and are **not**
asserted by tests (tests assert roles, names, text, and `data-` attributes
only).

---

## 5. Acceptance criteria

Each criterion is independently verifiable with Vitest + Testing Library in
jsdom using semantic queries (roles, accessible names, text) — no real
browser, network, screenshots, or pixel comparisons. "The page" means
rendering the default export of `apps/web/app/workbench/page.tsx`.

**Content**

- **AC1** — `workbenchContent` (imported from `@/lib/workbench-content`) pins
  the exact strings of §3.1: `metadataTitle`, `metadataDescription`,
  `wordmark`, `pageTitle`, `repoUrl`, all `configuration` strings, the
  scenario `id`/`name`/`exampleBrief` (verbatim paragraph), the three
  strategies `[quality/Quality, balanced/Balanced, fast/Fast]` in order, all
  `brief` strings, all five `status` labels (including `Running…` with
  U+2026), `errors.alertTitle` and the three error `{ code, message }` pairs,
  and the five tab entries (`id`, `label`, `emptyTitle`, `emptyDescription`)
  in the order Graph, Trace, Architecture, Evals, JSON.

**Page shell**

- **AC2** — The page module's default export is a synchronous function
  component (not an `AsyncFunction`); rendering it does not throw; the module
  exports `metadata` with `title === workbenchContent.metadataTitle` and
  `description === workbenchContent.metadataDescription`.
- **AC3** — The page renders exactly one `banner` landmark containing: a link
  named `production-agent-lab` with `href="/"`; exactly one level-1 heading on
  the page, with accessible name `Workbench`, inside the banner; and a link
  named `GitHub` with `href` equal to `repoUrl`, `target="_blank"`, and `rel`
  containing `noopener` and `noreferrer`.
- **AC4** — The page renders a `complementary` landmark with accessible name
  `Configuration` containing a level-2 heading named `Configuration` and four
  comboboxes: `Scenario` (enabled, exactly one option named
  `Agency Solution Architect`, selected); `Strategy` (enabled, exactly three
  options named `Quality`, `Balanced`, `Fast` in order, with `balanced`
  selected by default); `Provider` (disabled, exactly one option named
  `Auto — strategy default`); `Model` (disabled, exactly one option named
  `Auto — strategy default`). The hint text
  `Provider and model overrides unlock with the Custom strategy.` is visible
  inside the landmark.
- **AC5** — The page renders a textbox with accessible name `Client brief`
  whose initial value is `""` and whose placeholder is the pinned copy;
  clicking the button named `Use example brief` sets the textbox value to
  exactly `workbenchContent.scenario.exampleBrief`; the textbox also accepts
  typed input.
- **AC6** — The button named `Run System` is disabled when the brief is empty
  and when it contains only whitespace (e.g. after typing spaces), and is
  enabled once the brief has non-whitespace content.
- **AC7** — The page renders a `tablist` containing exactly five tabs whose
  accessible names, in order, are `Graph`, `Trace`, `Architecture`, `Evals`,
  `JSON`; on initial render `Graph` has `aria-selected="true"` and the other
  four have `aria-selected="false"`.
- **AC8** — With no run performed, selecting each of the five tabs (via
  `userEvent.click`) shows a tabpanel containing that tab's exact
  `emptyTitle` and `emptyDescription` from `workbenchContent.tabs` (Radix
  mounts only the active panel, so each assertion follows its click).
- **AC9** — On initial render an element with `role="status"` is present and
  contains the text `Idle`; no element with `role="alert"` is present.

**Run flow (global `fetch` stubbed; fixtures are schema-valid — see §6)**

- **AC10** — With the brief filled and the strategy changed to `Fast` via
  `userEvent.selectOptions`, clicking `Run System` calls `fetch` exactly once
  with URL `/api/agent/run` and a request whose method is `POST`,
  `content-type` header is `application/json`, and JSON-parsed body deep
  equals `{ brief: <typed brief>, strategy: "fast" }`. While the stubbed fetch
  is still pending, the `status` region contains `Running…`, the `Run System`
  button is disabled, and the `Strategy` combobox is disabled.
- **AC11** — When the stubbed response resolves 200 with an `AgentRunResult`
  fixture with `status: "failed"` and
  `error: { code: "runtime_not_integrated", message: <stub message> }`: an
  element with `role="alert"` appears containing the text `Run failed`, the
  text `runtime_not_integrated`, and the error message; the `status` region
  contains `Failed`; and the `Run System` button is enabled again.
- **AC12** — When the stubbed response resolves 200 with a fixture whose
  `status` is `"completed"`, the `status` region contains `Completed` and no
  `alert` is present; when it resolves with `status` `"approval_required"`,
  the `status` region contains `Approval required` and no `alert` is present.
- **AC13** — After a run resolves with an `AgentRunResult` (any status),
  selecting the `JSON` tab shows a tabpanel whose text content includes the
  fixture's `id` and its `error.code` / distinctive field values (i.e. the
  pretty-printed payload), and the JSON empty-state title `No run payload yet`
  is no longer present; before any run, the `JSON` tabpanel shows that empty
  state instead.
- **AC14** — `executeRun` (imported from `@/lib/run-client`, `fetch` stubbed,
  no rendering) returns — never throws — for each case: (a) 200 +
  schema-valid `AgentRunResult` → `{ type: "RUN_RESOLVED", result }` with the
  parsed result; (b) 400 + `{ error: { code, message } }` envelope →
  `{ type: "RUN_ERRORED", error }` echoing that code and message; (c) 200 +
  schema-invalid JSON body → `RUN_ERRORED` with code `invalid_response` and
  the pinned message; (d) `fetch` rejecting → `RUN_ERRORED` with code
  `network_error` and the pinned message.

**State machine**

- **AC15** — `runReducer` (imported from `@/lib/run-machine`) implements the
  §3.3 transition table exactly: `RUN_STARTED` moves `idle`/`completed`/
  `failed`/`approval` to `running` and leaves `running` unchanged;
  `RUN_RESOLVED` from `running` maps result status `completed` →
  `{ phase: "completed", result }`, `approval_required` →
  `{ phase: "approval", result }`, `failed` → `{ phase: "failed", result,
  error: result.error }` (and the pinned `unknown_error` fallback when
  `result.error` is absent); `RUN_ERRORED` from `running` →
  `{ phase: "failed", error }` without `result`; `RUN_RESOLVED`/`RUN_ERRORED`
  from any non-`running` phase return the input state; the reducer does not
  mutate the input state object; and `selectLatestResult` returns the carried
  result for `completed`/`approval`/`failed`-with-result and `undefined` for
  `idle`, `running`, and `failed` without result.

**Runtime stub + API route**

- **AC16** — `Effect.runPromise(stubRuntimeAdapter.run(request))` (imports
  from `@/lib/runtime/stub-adapter`, `effect`) resolves to a value for which
  `agentRunResultSchema.safeParse` succeeds and which has: `status`
  `"failed"`; no `output`; `id` starting with `run_`; `usage` of all zeros
  (`inputTokens`, `outputTokens`, `totalTokens`, `durationMs` all `0`);
  `trace` of exactly two events — first `type: "run.started"` with label
  `Run accepted`, second `type: "run.failed"` with label
  `Run failed: agent runtime not integrated`; and `error` equal to
  `{ code: RUNTIME_NOT_INTEGRATED_CODE, message: RUNTIME_NOT_INTEGRATED_MESSAGE }`
  (the exported constants, with code `runtime_not_integrated`).
- **AC17** — Calling the route's `POST` (imported from
  `@/app/api/agent/run/route`) with a `Request` whose JSON body is
  `{ brief: "…", strategy: "balanced" }` resolves to a `Response` with status
  `200` whose JSON body passes `agentRunResultSchema.safeParse` and satisfies
  the same stub-shape assertions as AC16 (status `failed`, error code
  `runtime_not_integrated`).
- **AC18** — `POST` with a non-JSON body (e.g. `"not json"`) resolves `400`
  with body `{ error: { code: "invalid_request", message: "Request body is
  not valid JSON." } }`; `POST` with valid JSON that fails the schema (e.g.
  `{}` or `{ brief: 1, strategy: "warp" }`) resolves `400` with
  `error.code === "invalid_request"`, message
  `Request body is not a valid AgentRunRequest.`, and a non-empty
  `error.details` array of strings; both bodies parse with
  `apiErrorEnvelopeSchema`.
- **AC19** — `POST` with a valid body that includes
  `credentials: { openai: "sk-test-secret-123", anthropic: "sk-ant-secret-456" }`
  resolves `200`, and the full response body text contains **neither**
  credential string.

**`@repo/ui` primitives** (tests live in `packages/ui`, import via
`@repo/ui/components/...`)

- **AC20** — `StatusPill`: for each of the six statuses (`idle`, `waiting`,
  `running`, `completed`, `failed`, `approval`) it renders visible text equal
  to the default label (`Idle`, `Waiting`, `Running`, `Completed`, `Failed`,
  `Approval`) and an element with `data-status` equal to the status;
  `<StatusPill status="running" label="Running…" />` renders the text
  `Running…` instead of the default.
- **AC21** — `EmptyState`: `<EmptyState title="No data" description="Nothing
  to show yet." />` renders both strings as visible text within an element
  with `data-slot="empty-state"`.

---

## 6. Test guidance

Test files match `**/*.{test,spec}.{ts,tsx}` (both Vitest configs already
include this; `packages/ui` scopes it to `src/`). Import `describe` / `it` /
`expect` / `vi` / `afterEach` from `vitest` explicitly — no globals. The
Tester may create **only** test files, so all fixtures and helpers live inline
inside them. Components under test are all synchronously renderable in jsdom
(the workbench page is a sync server component composing client components —
same pattern as the milestone A tests in `apps/web/app/page.test.tsx`).

| Test file | Covers | Key imports |
| --- | --- | --- |
| `apps/web/lib/workbench-content.test.ts` | AC1 | `workbenchContent` from `@/lib/workbench-content` |
| `apps/web/app/workbench/page.test.tsx` | AC2–AC13 | default export + `metadata` from `@/app/workbench/page`; `workbenchContent` from `@/lib/workbench-content`; `render/screen/within` from `@testing-library/react`; `userEvent` from `@testing-library/user-event` |
| `apps/web/lib/run-client.test.ts` | AC14 | `executeRun` from `@/lib/run-client`; `workbenchContent` for pinned error copy |
| `apps/web/lib/run-machine.test.ts` | AC15 | `runReducer`, `initialRunState`, `selectLatestResult` from `@/lib/run-machine` |
| `apps/web/lib/runtime/stub-adapter.test.ts` | AC16 | `stubRuntimeAdapter`, `RUNTIME_NOT_INTEGRATED_CODE`, `RUNTIME_NOT_INTEGRATED_MESSAGE` from `@/lib/runtime/stub-adapter`; `Effect` from `effect`; `agentRunResultSchema` from `@/lib/schemas` |
| `apps/web/app/api/agent/run/route.test.ts` | AC17–AC19 | `POST` from `@/app/api/agent/run/route`; `agentRunResultSchema` from `@/lib/schemas`; `apiErrorEnvelopeSchema` from `@/lib/api-error` |
| `packages/ui/src/components/status-pill.test.tsx` | AC20 | `StatusPill` from `@repo/ui/components/status-pill` |
| `packages/ui/src/components/empty-state.test.tsx` | AC21 | `EmptyState` from `@repo/ui/components/empty-state` |

Practical notes:

- **Aliases**: `@/…` resolves to `apps/web/` in the web Vitest config;
  `@repo/ui/...` resolves to `packages/ui/src/...` in the ai Vitest config.
- **Stubbing fetch** (AC10–AC14): use
  `vi.stubGlobal("fetch", vi.fn(...))` and `vi.unstubAllGlobals()` in
  `afterEach`. Node's `Request`/`Response`/`fetch` globals are available
  under Vitest's jsdom environment — build responses with
  `new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })`
  or `Response.json(body, { status })`. For the pending-state assertions in
  AC10, return a manually controlled promise and resolve it after asserting.
- **Async UI assertions**: after `userEvent.click` on `Run System`, use
  `await screen.findByRole("alert")` / `findByText` for post-resolution
  states.
- **Fixtures**: build `AgentRunResult` fixtures inline and assert
  `agentRunResultSchema.safeParse(fixture).success === true` before use, so
  fixtures cannot drift from the contract. A minimal fixture needs `id`,
  `status`, `usage` (all-zero is fine), `trace: []`, and (for the failed
  case) `error`.
- **Native selects**: query with `getByRole("combobox", { name: "Strategy" })`
  etc.; options via `getAllByRole("option")` (disabled selects are still
  exposed); change values with `userEvent.selectOptions`; assert enablement
  with `toBeDisabled()` / `toBeEnabled()`.
- **Radix tabs**: only the active tabpanel is mounted, so select a tab before
  asserting its panel: `await userEvent.click(screen.getByRole("tab", { name: "JSON" }))`
  then `screen.getByRole("tabpanel", { name: "JSON" })`. Match JSON content
  against `element.textContent` (pretty-printing inserts newlines, so prefer
  `toContain` on `textContent` over `getByText` with a full string).
- **Route tests** (AC17–AC19): call the handler directly —
  `const response = await POST(new Request("http://localhost/api/agent/run", { method: "POST", body: JSON.stringify(payload), headers: { "content-type": "application/json" } }))`
  — then `await response.json()` / `await response.text()`. No server, no
  network.
- **Copy assertions**: `workbench-content.test.ts` pins the strings literally
  (as `landing-content.test.ts` does); every other test imports
  `workbenchContent` and asserts against those values so the copy is pinned in
  exactly one place.
- **Cleanup**: both `vitest.setup.ts` files already run Testing Library
  `cleanup()` after each test; do not add globals.

Developer note: implement only what these criteria cover. Presentation
classes (§4) are not test-asserted but are part of the spec for review;
behavior beyond the ACs (new states, extra endpoints, provider overrides)
belongs to later milestones and must not be built now.
