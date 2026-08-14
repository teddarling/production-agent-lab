# Milestone G — Trace viewer (Trace tab)

Status: spec. Planner output for the tester and developer; self-contained —
read this plus the code, nothing else.

The Trace tab currently renders only its empty state. This milestone replaces
that with a chronological trace viewer over `TraceEvent[]`: millisecond
timestamps, event labels, node and model info, durations on completion events,
visibly interleaved parallel agent starts, and a distinct rendering for the
`model.fallback` sequence.

---

## 1. Scope

In scope:

- A reusable presentational **`TraceRow`** component in `@repo/ui`.
- A shared **`formatEventTimestamp`** display formatter in
  `@repo/ui/lib/format` (ms-precision wall-clock time).
- A pure view-derivation module **`apps/web/lib/trace-view.ts`** that maps
  `TraceEvent[]` (frozen contract type) to display-ready row view models,
  including tolerant Zod parsing of the untyped `TraceEvent.data` payloads.
- A composition component **`TraceViewer`** in `apps/web` rendering the
  summary line and the ordered event list.
- Wiring the existing **Trace tab** in `ResultTabs` to render `TraceViewer`
  whenever the visible trace is non-empty (same pattern the Graph tab uses).
- New copy under `workbenchContent.trace`.

Out of scope (belongs to other milestones or nobody in v0.1):

- **Evals tab** rendering (`EvalSummary`, score bars) — Milestone H.
- **Architecture tab** rendering (`SolutionArchitecture`) — not this
  milestone; its empty state stays as-is.
- **Graph tab** (Milestone F — already done; do not touch
  `workflow-graph.ts(x)` or `graph-node.tsx`).
- **Demo playback mechanics** (Milestone E — done; do not touch
  `demo-playback.ts`, `use-demo-playback.ts`, `demo-panel.tsx`,
  `visible-trace.ts`). The viewer gets its trace as a prop and re-renders as
  playback reveals events; no playback code changes are needed.
- **`packages/demo-data`** — the recorded roofing run already contains every
  event shape this milestone needs (parallel starts, 429 fallback, durations).
  Do not modify it.
- **`packages/contracts`** — FROZEN, read-only for everyone.
- Trace filtering, search, expand/collapse of rows, virtualization,
  copy-to-clipboard, relative-time toggles — none of it in v0.1.
- `/api/agent/run`, run state machine, provider config, BYOK drawer — done in
  B–D; untouched.

---

## 2. File inventory

Placement rule (from the execution plan): reusable presentational pieces live
in `packages/ui` (`@repo/ui`); app-specific composition, copy, and contract
awareness live in `apps/web`. `packages/ui` has **no dependency on
`@repo/contracts`** — keep it that way: `TraceRow` takes preformatted strings
and a local tone union, exactly like `GraphNode`/`StatusPill` do.

### Create

| File | Role |
| --- | --- |
| `packages/ui/src/components/trace-row.tsx` | Reusable presentational trace row (`@repo/ui/components/trace-row`): timestamp, tone dot, label, optional node chip / model chip / duration / badge / detail line. No contract imports; props are display strings plus a `TraceRowTone` union defined here. |
| `apps/web/lib/trace-view.ts` | Pure derivation, no React/IO: `eventTone`, `toTraceRows`, `traceSummary`, plus local Zod schemas for the untyped `TraceEvent.data` payloads (model info, fallback details). |
| `apps/web/components/workbench/trace-viewer.tsx` | Client composition component: section region + summary line + `<ol>` of `TraceRow`s, fed by `toTraceRows`. |

### Modify

| File | Change |
| --- | --- |
| `packages/ui/src/lib/format.ts` | Add `formatEventTimestamp(isoTimestamp: string): string` alongside `formatDurationMs`. |
| `apps/web/lib/workbench-content.ts` | Add the `trace` copy block to the `WorkbenchContent` interface and value (exact strings in §3). |
| `apps/web/components/workbench/result-tabs.tsx` | Trace tab branch: render `<TraceViewer trace={trace} />` when `trace.length > 0`, else keep the existing `EmptyState`. Mirrors the Graph branch. |

### Explicitly unchanged

`packages/contracts/src/index.ts` (frozen), `packages/demo-data/*`,
`apps/web/lib/schemas.ts` (see §3 for why), `apps/web/lib/visible-trace.ts`,
`apps/web/components/workbench/workbench.tsx` (already passes `trace` into
`ResultTabs`), all Milestone F graph files.

### Test files (tester-owned; see §6)

- `packages/ui/src/lib/format.test.ts` (extend)
- `packages/ui/src/components/trace-row.test.tsx` (create)
- `apps/web/lib/trace-view.test.ts` (create)
- `apps/web/components/workbench/trace-viewer.test.tsx` (create)
- `apps/web/components/workbench/result-tabs.test.tsx` (extend)
- `apps/web/lib/workbench-content.test.ts` (extend)

---

## 3. Behavior

### 3.1 Data flow and contract types

```
Workbench (state)                                apps/web
  └─ selectVisibleTrace(run, demo, recorded)  → ReadonlyArray<TraceEvent>   (@repo/contracts)
       └─ ResultTabs({ result?, trace })
            └─ Trace tab, trace.length > 0:
                 TraceViewer({ trace })
                   ├─ traceSummary(trace)     → "26 events · 17.1 s"
                   └─ toTraceRows(trace)      → ReadonlyArray<TraceRowView>
                        └─ <TraceRow …/>      (@repo/ui, strings only)
```

- The only contract type this milestone consumes is **`TraceEvent`** (and its
  `TraceEventType` union) from `@repo/contracts`. It is used in
  `trace-view.ts`, `trace-viewer.tsx`, and the existing `ResultTabs` prop.
- **Boundary validation:** the trace reaching these components has already
  crossed the boundary validated — live responses are parsed with
  `agentRunResultSchema` (which nests `traceEventSchema`) from
  `apps/web/lib/schemas.ts` in `run-client.ts`, and the recorded demo run is
  compile-time typed against the contract. No new schemas are added to
  `schemas.ts`: that file exclusively mirrors frozen contract types
  (`satisfies z.ZodType<T>`), and this milestone introduces no new contract
  crossings.
- **`TraceEvent.data` is `unknown` by contract.** The viewer reads two
  view-level payload shapes out of it with local Zod schemas in
  `trace-view.ts` (not parallel contract shapes — the contract deliberately
  leaves `data` untyped):

  ```ts
  const modelInfoSchema = z.object({ provider: z.string(), model: z.string() });
  const fallbackDataSchema = z.object({
    from: modelInfoSchema,
    to: modelInfoSchema,
    reason: z.string().optional(),
    status: z.number().optional(),
  });
  ```

  Parsing is tolerant: `safeParse`, and on failure the row simply renders
  without model info / fallback detail. A malformed trace must never crash
  the viewer.

### 3.2 `formatEventTimestamp` (packages/ui/src/lib/format.ts)

```ts
export function formatEventTimestamp(isoTimestamp: string): string
```

- Parses the ISO 8601 string and formats **UTC** wall-clock time with
  millisecond precision: `HH:MM:SS.mmm` (hours/minutes/seconds zero-padded to
  2, milliseconds to 3). UTC getters, so output is deterministic regardless
  of the test machine's timezone.
- `"2026-08-05T14:03:12.000Z"` → `"14:03:12.000"`.
- Unparseable input (`Date.parse` → `NaN`) returns the input string
  unchanged — honest degradation for a debugging surface.

### 3.3 `TraceRow` (packages/ui/src/components/trace-row.tsx)

```tsx
export type TraceRowTone =
  | "neutral" | "success" | "fallback" | "approval" | "failure"

function TraceRow({
  timestamp, dateTime, label, tone,
  node, model, duration, badge, detail,
  className, ...props
}: {
  /** Preformatted, e.g. "14:03:12.000". */
  timestamp: string
  /** ISO timestamp; when present the timestamp renders in <time dateTime>. */
  dateTime?: string
  label: string
  tone: TraceRowTone
  /** Workflow node id chip, e.g. "automation-architect". */
  node?: string
  /** Preformatted model chip, e.g. "anthropic · claude-opus-4-5". */
  model?: string
  /** Preformatted duration, e.g. "2.7 s". */
  duration?: string
  /** Accent badge text, e.g. "Fallback". */
  badge?: string
  /** Second line, e.g. "429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1". */
  detail?: string
} & React.ComponentProps<"li">) 

export { TraceRow }
```

- Renders an `<li>` with `data-slot="trace-row"` and `data-tone={tone}`
  (same idiom as `StatusPill`'s `data-status`).
- The timestamp renders inside `<time dateTime={dateTime}>` when `dateTime`
  is given, otherwise a plain `<span>`; either way the visible text is
  exactly `timestamp`.
- Every optional prop renders its text when provided and renders nothing when
  omitted. The badge uses the shared `Badge` (`variant="outline"`) with the
  amber accent used by `GraphNode`'s fallback badge.
- The tone drives only presentation (dot color, detail accent); it never
  changes which texts appear.

### 3.4 `trace-view.ts` (apps/web/lib)

```ts
import type { TraceEvent, TraceEventType } from "@repo/contracts";
import type { TraceRowTone } from "@repo/ui/components/trace-row";

export interface TraceRowView {
  readonly id: string;         // event.id (React key)
  readonly dateTime: string;   // event.timestamp verbatim
  readonly timestamp: string;  // formatEventTimestamp(event.timestamp)
  readonly tone: TraceRowTone;
  readonly label: string;      // event.label verbatim
  readonly node?: string;      // event.node verbatim, when present
  readonly model?: string;     // "provider · model", rules below
  readonly duration?: string;  // formatDurationMs(event.durationMs), when present
  readonly badge?: string;     // workbenchContent.trace.fallbackBadge on model.fallback
  readonly detail?: string;    // fallback detail line, rules below
}

export function eventTone(type: TraceEventType): TraceRowTone;
export function toTraceRows(
  trace: ReadonlyArray<TraceEvent>,
): ReadonlyArray<TraceRowView>;
export function traceSummary(trace: ReadonlyArray<TraceEvent>): string;
```

**Tone mapping** (`eventTone`, exhaustive switch over `TraceEventType`):

| `TraceEventType` | tone |
| --- | --- |
| `run.started`, `workflow.started`, `agent.started`, `tool.started`, `model.request` | `neutral` |
| `agent.completed`, `tool.completed`, `model.response`, `run.completed` | `success` |
| `model.fallback` | `fallback` |
| `approval.required` | `approval` |
| `run.failed` | `failure` |

**Row derivation** (`toTraceRows`) — one row per event, input order preserved
(the trace is already chronological; do not re-sort):

- `model`: set only for `model.request` and `model.response` events whose
  `data` matches `modelInfoSchema`; formatted `` `${provider} · ${model}` ``
  (separator is `" · "`, U+00B7). All other event types ignore `data` for
  this field; invalid/absent data → `undefined`.
- `duration`: `formatDurationMs(event.durationMs)` when `durationMs` is
  present, else `undefined`.
- `badge`: `workbenchContent.trace.fallbackBadge` (`"Fallback"`) for every
  `model.fallback` event — even when its `data` payload is invalid, the event
  type alone earns the badge. `undefined` for all other types.
- `detail`: only on `model.fallback` with `data` matching
  `fallbackDataSchema`. Built from ` · `-joined segments:
  1. reason segment — `"429 rate_limit"` when both `status` and `reason`
     are present, `"rate_limit"` when only `reason` is present, omitted when
     neither is;
  2. route segment (always) —
     `` `${from.provider} ${from.model} → ${to.provider} ${to.model}` ``
     (arrow is `" → "`, U+2192).
  Demo-data payload yields exactly:
  `"429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1"`.
  Invalid/absent data → `undefined`.

**Summary** (`traceSummary`): `` `${count} ${count === 1 ? "event" : "events"} · ${formatDurationMs(spanMs)}` ``
where `spanMs` is `Date.parse(last.timestamp) - Date.parse(first.timestamp)`
(clamped to 0 when negative, unparseable, or fewer than 2 events).
`formatDurationMs` already clamps non-finite input. Examples: empty trace →
`"0 events · 0 ms"`; one event → `"1 event · 0 ms"`; the recorded roofing
trace (26 events, 17 052 ms span) → `"26 events · 17.1 s"`.

### 3.5 `TraceViewer` (apps/web/components/workbench/trace-viewer.tsx)

```tsx
export interface TraceViewerProps {
  trace: ReadonlyArray<TraceEvent>;
}
export function TraceViewer({ trace }: TraceViewerProps)
```

- `"use client"`, pure over its prop, sync-renderable in jsdom, no effects,
  no timers, no fetching.
- Structure:
  - `<section aria-label={workbenchContent.trace.regionLabel}>` — the
    queryable region.
  - Header row containing the summary: a `<p>` with `traceSummary(trace)`.
  - `<ol aria-label={workbenchContent.trace.listLabel}>` with one `TraceRow`
    per `TraceRowView`, keyed by `id`, passing every view field through.
- Empty trace must not crash: region + `"0 events · 0 ms"` + empty list
  (zero listitems). In practice `ResultTabs` only mounts it when the trace is
  non-empty, mirroring the Graph tab.
- During demo playback the `trace` prop is the revealed prefix
  (`selectVisibleTrace`), so the list grows as events are revealed — free
  behavior, no code in this component for it.

### 3.6 `ResultTabs` wiring (apps/web/components/workbench/result-tabs.tsx)

Extend the per-tab branch exactly like the Graph tab:

```tsx
) : tab.id === "trace" && trace.length > 0 ? (
  <TraceViewer trace={trace} />
) : (
```

Empty-state behavior for the Trace tab is unchanged (`"No trace events yet"`
/ `"Run the system to capture structured trace events."` from
`workbenchContent.tabs`).

### 3.7 Copy (apps/web/lib/workbench-content.ts)

Add to the `WorkbenchContent` interface and value, after `graph`:

```ts
readonly trace: {
  readonly regionLabel: string;
  readonly listLabel: string;
  readonly fallbackBadge: string;
};
```

```ts
trace: {
  regionLabel: "Run trace",
  listLabel: "Trace events",
  fallbackBadge: "Fallback",
},
```

These are the exact user-facing strings. The summary line's `"event"` /
`"events"` nouns and separators are fixed literals inside `traceSummary`
(pinned by AC9), not copy-block entries.

### 3.8 States, summarized

| App state | Trace tab shows |
| --- | --- |
| No visible trace (idle, or run without trace) | Existing `EmptyState` copy |
| Demo playing (revealed prefix, length ≥ 1) | `TraceViewer` over the prefix, growing per reveal |
| Run resolved (completed / approval / failed with trace) | `TraceViewer` over the full trace |

There are no interactions inside the viewer in v0.1 (no clicks, no
expansion); the only interaction touching this milestone is Radix tab
activation, which already exists.

---

## 4. Design direction

References distilled (21st.dev; direction only — no external assets, fonts,
images, or CDN anything may appear in the implementation):

1. **Observability logs table** — a dense log panel: fixed mono timestamp
   gutter, small level dot per row, generous horizontal scan lines, rows that
   read as columns without being a `<table>`.
2. **Terminal-style data stream** — timestamped mono entries with
   type-colored status dots; machine data in mono, human phrasing in sans.
3. **Vertical timeline** — a thin rail connecting event dots to communicate
   chronology at a glance.

Concrete direction, in Tailwind v4 / shadcn token terms (consistent with the
existing `StatusPill`, `GraphNode`, and the JSON tab):

- **Container** (section): `flex flex-col gap-3 rounded-lg border
  border-border bg-card p-4`. Header row: `flex items-center
  justify-between`; the summary `<p>` is `font-mono text-xs tabular-nums
  text-muted-foreground`.
- **List**: `max-h-[480px] overflow-y-auto` (matches the JSON tab's viewport
  discipline). Dense rows, no zebra striping.
- **Row** (`TraceRow` `<li>`): `flex items-start gap-3 rounded-md px-2
  py-1.5 hover:bg-muted/40`.
  - **Timestamp gutter**: `w-[5.5rem] shrink-0 text-right font-mono text-xs
    tabular-nums leading-5 text-muted-foreground`.
  - **Tone marker**: a `size-1.5 shrink-0 rounded-full` dot, `mt-1.5`,
    `aria-hidden="true"`, colored by tone —
    `neutral: bg-muted-foreground`, `success: bg-emerald-500`,
    `fallback: bg-amber-500`, `approval: bg-sky-500`,
    `failure: bg-destructive` (same palette as `StatusPill`). An optional
    continuous rail below the dot (`w-px grow bg-border`, also
    `aria-hidden`) is a permitted flourish, not required by any AC.
  - **Content column** (`min-w-0 flex-1`): first line is `flex flex-wrap
    items-baseline gap-x-2 gap-y-0.5` holding the label (`text-sm leading-5
    text-foreground`), then the node chip (`rounded-sm border border-border
    bg-muted px-1 font-mono text-[11px] leading-4 text-muted-foreground`),
    the model chip (`font-mono text-[11px] text-muted-foreground`), and the
    badge (`Badge variant="outline"` with `border-amber-500/40
    text-amber-600 dark:text-amber-400`, identical to `GraphNode`'s fallback
    badge). The detail line, when present, sits below: `mt-0.5 font-mono
    text-xs text-amber-600 dark:text-amber-400`.
  - **Duration**: right-hand column, `shrink-0 font-mono text-xs
    tabular-nums leading-5 text-muted-foreground`.
- **Hierarchy & tone**: human-readable labels in sans-serif foreground;
  everything machine-generated (timestamps, node ids, model ids, durations,
  fallback detail) in mono muted. Color appears only in the tone dots and the
  amber fallback accents, so the 429 → fallback sequence is the loudest thing
  on the screen — deliberately.
- **Dark/light**: tokens only (`border`, `card`, `muted`, `foreground`,
  `muted-foreground`, `destructive`) plus explicit `dark:` variants for the
  amber text accents, exactly as `StatusPill` does. No raw hex, no
  theme-conditional logic in JS.

---

## 5. Acceptance criteria

Every criterion is verifiable with Vitest + Testing Library in jsdom using
semantic queries (roles, accessible names, text) and pure-function
assertions. No browser, network, screenshots, or pixel checks.

- **AC1 — timestamp formatter.** `formatEventTimestamp` (from
  `@repo/ui/lib/format`) returns UTC wall-clock time with ms precision:
  `"2026-08-05T14:03:12.000Z"` → `"14:03:12.000"`;
  `"2026-08-05T14:03:16.104Z"` → `"14:03:16.104"`;
  `"2026-08-05T23:59:59.999Z"` → `"23:59:59.999"`;
  `"2026-08-05T04:05:06.007Z"` → `"04:05:06.007"` (zero-padding); and an
  unparseable input is returned unchanged:
  `"not-a-timestamp"` → `"not-a-timestamp"`.

- **AC2 — TraceRow core.** `TraceRow` (from
  `@repo/ui/components/trace-row`), rendered inside an `<ol>`, is a
  `listitem` whose text includes the given `timestamp` and `label`; when
  `dateTime` is provided the timestamp text is inside a `<time>` element
  whose `dateTime` attribute equals the prop.

- **AC3 — TraceRow optional props.** For each of `node`, `model`,
  `duration`, `badge`, `detail`: the text renders when the prop is provided
  and is absent from the document when omitted. The listitem carries
  `data-tone` equal to the `tone` prop.

- **AC4 — tone mapping.** `eventTone` (from `@/lib/trace-view`) maps all 12
  `TraceEventType` values exactly per the table in §3.4 (5 neutral, 4
  success, and `model.fallback` → `fallback`, `approval.required` →
  `approval`, `run.failed` → `failure`).

- **AC5 — row derivation basics.** `toTraceRows` returns one view per event
  in input order, with `id` and `label` copied verbatim, `dateTime` equal to
  `event.timestamp`, and `timestamp` equal to
  `formatEventTimestamp(event.timestamp)`; `node` is copied when present and
  `undefined` when absent.

- **AC6 — model chip rules.** In `toTraceRows` output: a `model.request` or
  `model.response` event with `data: { provider: "anthropic", model:
  "claude-sonnet-4-5" }` gets `model === "anthropic · claude-sonnet-4-5"`; a
  `model.request` with absent or invalid data (e.g. `{ provider: 42 }`) gets
  `model === undefined`; an `agent.started` event carrying valid
  `{ provider, model }` data still gets `model === undefined`.

- **AC7 — durations.** In `toTraceRows` output: an event with
  `durationMs: 2668` gets `duration === "2.7 s"`; an event without
  `durationMs` gets `duration === undefined`.

- **AC8 — fallback derivation.** In `toTraceRows` output for
  `model.fallback` events: with the demo-data payload (`from` anthropic
  claude-opus-4-5, `to` openai gpt-5.1, `reason: "rate_limit"`,
  `status: 429`) → `badge === "Fallback"` and `detail === "429 rate_limit ·
  anthropic claude-opus-4-5 → openai gpt-5.1"`; with `status` omitted the
  detail starts `"rate_limit · …"`; with `reason` and `status` omitted the
  detail is only the route segment; with invalid or absent `data` →
  `badge === "Fallback"` and `detail === undefined`. Any non-fallback event
  has `badge === undefined` and `detail === undefined`.

- **AC9 — summary.** `traceSummary` returns `"0 events · 0 ms"` for `[]`,
  `"1 event · 0 ms"` for a single event, and
  `` `${trace.length} events · 17.1 s` `` for
  `roofingDemoRun.result.trace` (currently 26 events spanning 17 052 ms).

- **AC10 — viewer structure.** `TraceViewer` renders synchronously in
  jsdom: a `region` with accessible name `"Run trace"`; within it a `list`
  with accessible name `"Trace events"` containing exactly one `listitem`
  per trace event. With an empty trace it renders the region, the text
  `"0 events · 0 ms"`, and zero listitems without throwing.

- **AC11 — viewer content (recorded trace).** Rendering `TraceViewer` with
  `roofingDemoRun.result.trace`: the summary text
  `` `${trace.length} events · 17.1 s` `` is visible; the first listitem
  contains `"14:03:12.000"` and `"Run accepted"`; the last listitem contains
  `"14:03:29.052"`, `"Run completed after human approval"`, and `"17.1 s"`;
  some listitem contains the model chip `"anthropic · claude-sonnet-4-5"`;
  the listitem containing `"Intake agent completed"` also contains
  `"2.7 s"`.

- **AC12 — parallel starts interleave.** Rendering `TraceViewer` with
  `roofingDemoRun.result.trace` and taking the listitems in document order:
  the row containing `"AI architect started"` comes before the rows
  containing `"Automation architect started"` and
  `"Integration architect started"`, and both of those come before the row
  containing `"AI architect completed"` — i.e. the three architects' starts
  appear inside each other's running windows rather than as separated
  sequential blocks.

- **AC13 — fallback row is distinct.** Rendering `TraceViewer` with
  `roofingDemoRun.result.trace`, the listitem containing
  `"Anthropic rate limited (429) — falling back to OpenAI gpt-5.1"` also
  contains the badge text `"Fallback"` and the detail text
  `"429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1"`; and the
  next `model.request` row (`"Requesting openai gpt-5.1"`) shows the model
  chip `"openai · gpt-5.1"`, completing the visible fallback sequence.

- **AC14 — tab wiring.** In `ResultTabs`: with `trace={[]}`, after
  activating the tab named `"Trace"` (role `tab`), the empty-state text
  `"No trace events yet"` is visible and no region named `"Run trace"`
  exists; with `trace={roofingDemoRun.result.trace}`, after activating the
  same tab, the region named `"Run trace"` is present and
  `"No trace events yet"` is absent.

- **AC15 — copy block.** `workbenchContent.trace` equals exactly
  `{ regionLabel: "Run trace", listLabel: "Trace events", fallbackBadge:
  "Fallback" }`.

---

## 6. Test guidance

General rules (repo-wide): test files match `**/*.{test,spec}.{ts,tsx}`;
import `describe`, `it`, `expect` from `vitest` explicitly (no globals);
Testing Library imports from `@testing-library/react`
(`render`, `screen`, `within`) and `@testing-library/user-event` (default
export) — both are already dev-dependencies in `apps/web` and `packages/ui`.
Both packages run Vitest with `environment: "jsdom"` and a setup file that
loads jest-dom matchers. Prefix test names with the milestone-qualified AC
(e.g. `"G-AC11: …"`) — plain `ACn` labels already exist in shared test files
from earlier milestones.

Every component in this milestone is a sync-renderable client component: no
async server components, no timers, no fake clocks, no network. The only
`await` needed anywhere is `userEvent` interactions.

### `packages/ui/src/lib/format.test.ts` (extend — AC1)

Add a `describe` for `formatEventTimestamp`, imported from
`@repo/ui/lib/format` (the package vitest config aliases `@repo/ui` → `src`).
Table-driven `it.each` over the AC1 pairs. Do not modify the existing
`formatDurationMs` cases.

### `packages/ui/src/components/trace-row.test.tsx` (create — AC2, AC3)

Import `TraceRow` from `@repo/ui/components/trace-row`. Render inside a real
list so the `listitem` role resolves:

```tsx
render(<ol>{<TraceRow timestamp="14:03:12.000" label="Run accepted" tone="neutral" />}</ol>);
```

- AC2: `screen.getByRole("listitem")`, assert `toHaveTextContent` for
  timestamp and label; with `dateTime` passed, locate the `<time>` element
  (e.g. `container.querySelector("time")` or `getByText` on the timestamp
  and check `tagName`/`dateTime`).
- AC3: render once with all optional props and assert each text present;
  render again with none and assert each `queryByText` returns null; assert
  `getByRole("listitem")` has attribute `data-tone` matching the prop.
- Do not import `@repo/contracts` or anything from `apps/web` in
  `packages/ui` tests.

### `apps/web/lib/trace-view.test.ts` (create — AC4–AC9)

Import `eventTone`, `toTraceRows`, `traceSummary` from `@/lib/trace-view`
(the app vitest config aliases `@` → the app root), types from
`@repo/contracts`, and `roofingDemoRun` from `@repo/demo-data`.

- AC4: table-driven over all 12 `TraceEventType` values.
- AC5–AC8: hand-built minimal `TraceEvent` fixtures (id/timestamp/type/label
  plus the field under test) — cheaper and clearer than digging rows out of
  the demo trace; use the demo trace only where the AC pins demo values
  (AC8's exact detail string can use a hand-built copy of the demo payload).
- AC9: `[]`, a one-event fixture, and `roofingDemoRun.result.trace`
  (compute the expected count from `trace.length`; the `"17.1 s"` span is
  pinned).

### `apps/web/components/workbench/trace-viewer.test.tsx` (create — AC10–AC13)

Import `TraceViewer` from `@/components/workbench/trace-viewer` and
`roofingDemoRun` from `@repo/demo-data`; use
`const trace = roofingDemoRun.result.trace`.

- Query the region by `screen.getByRole("region", { name: "Run trace" })`,
  the list by `within(region).getByRole("list", { name: "Trace events" })`,
  rows by `within(list).getAllByRole("listitem")`.
- AC12 ordering: `getAllByRole("listitem")` returns document order; find
  indices with `rows.findIndex((row) => within(row).queryByText(...) !== null)`
  (or match on `textContent`) and compare.
- AC13: locate the fallback row by its label text, then use `within(row)`
  for the badge and detail assertions.

### `apps/web/components/workbench/result-tabs.test.tsx` (extend — AC14)

Keep the existing Milestone F block untouched; add a new `describe`. Activate
the tab with `userEvent`:

```tsx
const user = userEvent.setup();
await user.click(screen.getByRole("tab", { name: "Trace" }));
```

Radix unmounts inactive tab content, so assert only after activation. Render
`<ResultTabs trace={[]} />` and `<ResultTabs trace={roofingDemoRun.result.trace} />`
per AC14 (the `result` prop stays omitted; it is irrelevant to the Trace
tab).

### `apps/web/lib/workbench-content.test.ts` (extend — AC15)

Add one test asserting `workbenchContent.trace` deep-equals the AC15 object.

### What the developer may rely on

Tests importing `@repo/ui/components/trace-row`, `@/lib/trace-view`, and
`@/components/workbench/trace-viewer` define the module surface; implement
exactly the exports named in §3 — no extra public API. Quality gate for the
milestone: `turbo run lint check-types test` green workspace-wide plus
`turbo run build --filter=web`.
