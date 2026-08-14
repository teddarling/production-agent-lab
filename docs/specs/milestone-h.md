# Milestone H — Eval results UI (Evals tab)

Status: spec. Written by the planner; the tester and developer work from this
document plus the current code only.

The Evals tab of `/workbench` currently always renders its empty state. This
milestone makes it render an `EvalSummary` (frozen contract in
`@repo/contracts`): per-metric score bars, an overall score, baseline + delta
when present, and an expandable failures list. The only `EvalSummary` in v0.1
arrives with the recorded demo run (`roofingDemoRun.evalSummary` in
`@repo/demo-data`), so the tab is populated exactly when the recorded demo run
is the latest resolved run.

---

## 1. Scope

In scope:

- A reusable presentational **ScoreBar** component in `@repo/ui` (metric label
  + percent + progressbar semantics), composing the existing `Progress`.
- Two pure formatters added to `@repo/ui/lib/format`: `formatPercent` and
  `formatScoreDelta`.
- A pure view-model module `apps/web/lib/eval-view.ts` that turns an
  `EvalSummary` into display-ready data, plus the selector that decides which
  eval summary (if any) is visible for the current run state.
- An **EvalPanel** composition component in `apps/web` rendering the full
  Evals tab surface: header stats (overall, baseline, delta, dataset meta),
  metric score bars, and a collapsed-by-default failures list.
- Wiring: `ResultTabs` gains an optional `evalSummary` prop; `Workbench`
  supplies it via the selector.
- New copy under an `evals` block in `apps/web/lib/workbench-content.ts`.

Out of scope (belongs to other milestones or the runtime lane):

- **Running evals** or any eval execution pipeline — `packages/evals` is the
  runtime team's; this milestone only renders an already-computed
  `EvalSummary`.
- **Any change to `packages/contracts`** — frozen, read-only.
- **Any change to `packages/demo-data`** — the roofing recorded run already
  carries a complete `evalSummary`; do not edit it.
- **Any change to `apps/web/lib/schemas.ts`** — `evalSummarySchema` already
  exists; no new boundary parsing is needed (see §3.4).
- Graph tab (Milestone F), Trace tab (Milestone G), demo playback mechanics
  (Milestone E), provider config (C), BYOK drawer (D) — do not modify their
  components or libs beyond the two named integration points
  (`result-tabs.tsx`, `workbench.tsx`).
- The Architecture tab (not yet implemented; keeps its empty state).
- README/docs rewrites (Milestone I).
- Eval history, charts/sparklines, sorting or filtering of failures,
  per-metric baselines, links from failure cases to traces, persistence of any
  kind.

---

## 2. File inventory

### Create

| File | Role |
| --- | --- |
| `packages/ui/src/components/score-bar.tsx` | Reusable presentational `ScoreBar` (`li` row: label, percent, progress track). Knows nothing about contracts. |
| `apps/web/lib/eval-view.ts` | Pure derivation `toEvalView(summary)` + selector `selectVisibleEvalSummary(run, recorded)`. No React, no IO. |
| `apps/web/components/workbench/eval-panel.tsx` | `EvalPanel` client component: composes the Evals tab surface from the view model, `ScoreBar`, `Badge`, `Button`. |

### Modify

| File | Change |
| --- | --- |
| `packages/ui/src/lib/format.ts` | Add `formatPercent` and `formatScoreDelta` (pure, exported). |
| `apps/web/lib/workbench-content.ts` | Add the `evals` copy block to `WorkbenchContent` and `workbenchContent` (§3.6). |
| `apps/web/components/workbench/result-tabs.tsx` | Add optional `evalSummary?: EvalSummary` prop; the `evals` tab renders `EvalPanel` when it is defined, its existing empty state otherwise. |
| `apps/web/components/workbench/workbench.tsx` | Compute `selectVisibleEvalSummary(state, roofingDemoRun)` and pass it to `ResultTabs` (conditional-spread pattern already used for optional props elsewhere in the repo). |

Placement rationale (matches the plan's global constraint): `ScoreBar` and the
formatters are reusable presentational/display pieces → `@repo/ui`. The view
model, copy, selector, and `EvalPanel` are workbench-specific composition →
`apps/web`. Import components via `@repo/ui/components/<name>` and the
formatters via `@repo/ui/lib/format`.

No new dependencies. No Effect usage — everything here is pure derivation and
idiomatic React; there is no new effectful boundary.

### Do not touch

`packages/contracts/**` (frozen), `packages/demo-data/**`,
`apps/web/lib/schemas.ts`, `packages/model-registry`,
`packages/mastra-runtime`, `packages/evals`, `.github/workflows`.

---

## 3. Behavior

### 3.1 Formatters (`packages/ui/src/lib/format.ts`)

Both follow the file's existing conventions: pure, total, malformed input
degrades to a safe value, JSDoc on each export.

`formatPercent(score: number): string`

- Input is a score fraction in `0–1` (the contract's `scores` range).
- Clamp: non-finite → `0`; below `0` → `0`; above `1` → `1`.
- Output: `` `${Math.round(clamped * 100)}%` `` — e.g. `0.92` → `"92%"`,
  `0.856` → `"86%"`, `1` → `"100%"`, `NaN` → `"0%"`.

`formatScoreDelta(delta: number): string`

- Input is a score-fraction delta (e.g. `overallScore - baselineScore`).
- Non-finite input is treated as `0`.
- Convert to percentage points with one decimal:
  `const text = (delta * 100).toFixed(1)`, then normalize `"-0.0"` to
  `"0.0"`.
- Prefix `+` unless the normalized text starts with `-`; suffix `" pts"`
  (ASCII characters only — the minus sign is the plain hyphen `toFixed`
  produces).
- Examples: `0.04` → `"+4.0 pts"`, `-0.025` → `"-2.5 pts"`, `0` →
  `"+0.0 pts"`, `-0.0004` → `"+0.0 pts"`, `0.114` → `"+11.4 pts"`.

### 3.2 `ScoreBar` (`packages/ui/src/components/score-bar.tsx`)

Purely presentational, contract-free, styled with tokens only. Signature:

```tsx
function ScoreBar({
  label,   // metric display name, e.g. "Completeness"
  score,   // fraction 0–1; clamped like formatPercent
  className,
  ...props
}: { label: string; score: number } & React.ComponentProps<"li">)
```

- Renders an `<li data-slot="score-bar">` (it lives inside the metrics `<ul>`;
  same `li` precedent as `TraceRow`).
- Row one: label left (`text-sm text-foreground`), formatted percent right
  (`font-mono text-xs tabular-nums text-muted-foreground`), via
  `formatPercent(score)`.
- Row two: the existing `Progress` component with
  `value={Math.round(clamped * 100)}`, `max={100}`, `label={label}` — so each
  bar is a `progressbar` whose accessible name is the metric label and whose
  `aria-valuenow` is the integer percent. Compute `clamped` once (non-finite →
  0, then clamp to `[0, 1]`) and use it for both the text and the bar.
- Spacing: `flex flex-col gap-1.5`; merge `className` with `cn`.

### 3.3 View model (`apps/web/lib/eval-view.ts`)

Pure module (no React, no IO), mirroring the `trace-view.ts` pattern. Imports
`EvalSummary` from `@repo/contracts`, formatters from `@repo/ui/lib/format`,
`RunState`/`selectLatestResult` from `@/lib/run-machine`, and `RecordedRun`
from `@repo/demo-data`.

```ts
export interface EvalMetricView {
  readonly id: string;      // raw metric key, e.g. "completeness"
  readonly label: string;   // display label, e.g. "Completeness"
  readonly score: number;   // raw fraction, passed to ScoreBar
}

export interface EvalDeltaView {
  readonly text: string;                              // "+4.0 pts"
  readonly tone: "positive" | "negative" | "neutral";
}

export interface EvalView {
  readonly dataset: string;
  readonly casesLabel: string;            // "12 cases" / "1 case"
  readonly overallPercent: string;        // "90%"
  readonly baselinePercent?: string;      // "86%", only when baselineScore present
  readonly delta?: EvalDeltaView;         // only when baselineScore present
  readonly metrics: ReadonlyArray<EvalMetricView>;
  readonly failures: ReadonlyArray<{ caseId: string; reason: string }>;
  readonly failuresToggleLabel?: string;  // "2 failing cases" / "1 failing case"; only when failures is non-empty
}

export function toEvalView(summary: EvalSummary): EvalView;

export function selectVisibleEvalSummary(
  run: RunState,
  recorded: RecordedRun,
): EvalSummary | undefined;
```

`toEvalView` rules:

- **Metrics**: `Object.entries(summary.scores)` in entry order (insertion
  order — the dataset author's ordering; do not sort). `id` is the raw key;
  `label` is the key with every `_`/`-` run replaced by a single space and the
  first character upper-cased (`"completeness"` → `"Completeness"`,
  `"tool_use"` → `"Tool use"`); `score` is the raw value.
- **Percents**: `overallPercent = formatPercent(summary.overallScore)`;
  `baselinePercent` present iff `baselineScore !== undefined`.
- **Delta**: present iff `baselineScore !== undefined`. `text =
  formatScoreDelta(summary.overallScore - summary.baselineScore)`. Tone is
  derived from the formatted text so it can never disagree with it:
  `"+0.0 pts"` → `"neutral"`; otherwise leading `+` → `"positive"`, leading
  `-` → `"negative"`.
- **Cases**: `casesLabel` is `"1 case"` when `cases === 1`, else
  `` `${cases} cases` ``.
- **Failures**: passed through unchanged. `failuresToggleLabel` is present
  only when `failures.length > 0`: `"1 failing case"` singular, else
  `` `${n} failing cases` ``. Build the optional properties with the
  conditional-spread pattern used throughout the repo (see `trace-view.ts`)
  rather than assigning `undefined` explicitly.

`selectVisibleEvalSummary` rules (mirrors `visible-trace.ts` in spirit):

- Returns `recorded.evalSummary` when
  `selectLatestResult(run)?.id === recorded.result.id`, otherwise `undefined`
  (also `undefined` when `recorded.evalSummary` is absent).
- Consequences: `idle` and `running` phases (including mid-demo-playback,
  which keeps the run state `running`) → `undefined`; a resolved demo run →
  the recorded summary; a resolved or failed live run (different result id) →
  `undefined`.

### 3.4 Contract types and validation

- `EvalSummary` (from `@repo/contracts`) is the type crossing every internal
  boundary here: `RecordedRun.evalSummary` → `Workbench` → `ResultTabs` →
  `EvalPanel` → `toEvalView`.
- No new runtime validation: the summary originates from the workspace-typed
  `@repo/demo-data` package (compile-time guarantee), not from external input.
  `evalSummarySchema` in `apps/web/lib/schemas.ts` already exists for any
  future external source (e.g. a runtime response) and must not be duplicated.

### 3.5 `EvalPanel` (`apps/web/components/workbench/eval-panel.tsx`)

Client component (`"use client"` — it owns the expand/collapse state). Sync
renderable in jsdom. Props:

```ts
export interface EvalPanelProps {
  summary: EvalSummary;
}
```

Derives `const view = toEvalView(summary)` and renders:

**Container** — `<section aria-label={evals.regionLabel}>` styled like the
sibling tab surfaces (`TraceViewer`): `flex flex-col gap-4 rounded-lg border
border-border bg-card p-4`.

**Header row** — `flex flex-wrap items-end justify-between gap-x-6 gap-y-3`:

- Overall stat: value `view.overallPercent` in `text-3xl font-semibold
  tabular-nums text-foreground`, with the caption `evals.overallLabel`
  beneath it in `text-xs text-muted-foreground`.
- Baseline stat (only when `view.baselinePercent` is defined): value in
  `text-lg font-medium tabular-nums text-muted-foreground`, caption
  `evals.baselineLabel` in `text-xs text-muted-foreground`.
- Delta badge (only when `view.delta` is defined): `Badge` from
  `@repo/ui/components/badge`, `variant="outline"`, whose text content is
  `view.delta.text` followed by a space and `evals.deltaSuffix` (renders as
  `+4.0 pts vs baseline`). Tone classes by `view.delta.tone`:
  - `positive`: `border-emerald-500/40 text-emerald-600 dark:text-emerald-400`
  - `negative`: `border-destructive/40 text-destructive`
  - `neutral`: `border-border text-muted-foreground`
- Dataset meta, right-aligned in the header: a single `<p>` in `font-mono
  text-xs tabular-nums text-muted-foreground` with the text
  `` `${view.dataset} · ${view.casesLabel}` `` (e.g.
  `solution-architect-briefs-v1 · 12 cases`) — same middot separator as the
  trace summary line.

**Metrics** — `<ul aria-label={evals.metricsLabel} className="flex flex-col
gap-3">` containing one `ScoreBar` per `view.metrics` entry, in order,
`key={metric.id}`, `label={metric.label}`, `score={metric.score}`.

**Failures** — below the metrics:

- When `view.failuresToggleLabel` is undefined (zero failures): a single
  `<p className="text-sm text-muted-foreground">{evals.noFailures}</p>`. No
  button, no list.
- Otherwise: a toggle + conditionally rendered list.
  - Toggle: the shared `Button` (`@repo/ui/components/button`),
    `variant="outline"`, `size="sm"`, `type="button"`, text
    `view.failuresToggleLabel` (e.g. `2 failing cases`), with
    `aria-expanded={open}` and `aria-controls` pointing at the list's id
    (generate with `useId()`). Collapsed by default (`useState(false)`);
    clicking toggles.
  - List (rendered only while open): `<ul id={...}
    aria-label={evals.failuresListLabel}>` with one `<li>` per failure —
    `caseId` as a mono chip (reuse the `TraceRow` node-chip styling:
    `rounded-sm border border-border bg-muted px-1 font-mono text-[11px]
    text-muted-foreground`) followed by the `reason` in `text-sm
    text-foreground`. Row layout `flex items-baseline gap-2 py-1.5`, rows
    separated by `divide-y divide-border` on the list.

No other interactions. No timers, no fetch, no portals.

### 3.6 Copy (`apps/web/lib/workbench-content.ts`)

Add to the `WorkbenchContent` interface and the `workbenchContent` object,
after the `trace` block:

```ts
readonly evals: {
  readonly regionLabel: string;
  readonly overallLabel: string;
  readonly baselineLabel: string;
  readonly deltaSuffix: string;
  readonly metricsLabel: string;
  readonly failuresListLabel: string;
  readonly noFailures: string;
};
```

```ts
evals: {
  regionLabel: "Eval results",
  overallLabel: "Overall score",
  baselineLabel: "Baseline",
  deltaSuffix: "vs baseline",
  metricsLabel: "Metric scores",
  failuresListLabel: "Failing cases",
  noFailures: "No failing cases in this eval run.",
},
```

These strings are exact — tests query by them. Dynamic strings
(`"12 cases"`, `"2 failing cases"`, `"+4.0 pts"`, `"92%"`) come from the view
model as specified in §3.1/§3.3. The existing `tabs` entry for `evals`
(empty-state copy `"No eval results yet"` / `"Eval summaries appear once runs
are scored against a reference dataset."`) is unchanged.

### 3.7 Tab and page wiring

`ResultTabs` (`apps/web/components/workbench/result-tabs.tsx`):

- Props become `{ result?: AgentRunResult; trace: ReadonlyArray<TraceEvent>;
  evalSummary?: EvalSummary }`.
- In the tab-content chain, the `evals` tab renders
  `<EvalPanel summary={evalSummary} />` when `evalSummary !== undefined`,
  otherwise it falls through to the existing `EmptyState` branch (same
  pattern as the `graph`/`trace` branches). Note Radix unmounts inactive tab
  content — the panel exists in the DOM only while the Evals tab is active.

`Workbench` (`apps/web/components/workbench/workbench.tsx`):

- `const evalSummary = selectVisibleEvalSummary(state, roofingDemoRun);`
- Pass it to `ResultTabs` with the conditional spread:
  `{...(evalSummary === undefined ? {} : { evalSummary })}`.

Resulting user-visible flow:

1. Fresh page → Evals tab shows the empty state.
2. "Try Recorded Demo" → while playback runs (run state `running`), the Evals
   tab still shows the empty state.
3. Playback finishes → the run resolves with the recorded result → the Evals
   tab shows the full panel (overall 90%, baseline 86%, `+4.0 pts vs
   baseline`, four metric bars, `2 failing cases` collapsed).
4. A live run (stub failure or any non-demo result) replaces the visible
   result → Evals tab returns to the empty state.

---

## 4. Design direction

References (21st.dev catalog, distilled — nothing external lands in the
code):

- **Tremor-style minimal stats with progress bars** ("Stats",
  @ephraimduncan): each metric is a quiet two-line row — label/value line
  over a thin full-width track — not a chart. Numbers right-aligned, tabular.
- **Tremor-style delta badge** ("Badge Delta", @serafimcloud): the
  baseline comparison is a compact outline pill tinted by direction, sitting
  beside the headline stat rather than in a separate table.
- **Observability logs panel** ("Interactive Logs Table", @moumensoliman):
  failures read as dense log rows — mono id chip + plain-language reason,
  hairline dividers, disclosed on demand instead of always occupying space.

Concrete direction for this surface, in the repo's token idiom:

- **Layout & hierarchy**: one `bg-card` panel (same shell as the Trace tab:
  `rounded-lg border border-border p-4`) with three stacked zones — header
  stats, metric bars, failures. The overall score is the single loudest
  element (`text-3xl font-semibold tabular-nums`); baseline is deliberately
  quieter (`text-lg`, `text-muted-foreground`); everything else is
  `text-sm`/`text-xs`. Dense and technical: vertical rhythm `gap-4` between
  zones, `gap-3` between metric rows, `gap-1.5` inside a ScoreBar.
- **Numerals**: every number (`90%`, `86%`, `+4.0 pts`, `92%`, dataset meta)
  is `font-mono`/`tabular-nums`, consistent with the trace timestamp gutter.
- **Bars**: the existing `Progress` track (`h-1.5 rounded-full bg-muted`,
  indicator `bg-primary`) — one accent color for all metrics; no
  per-metric coloring, no gradients. Scores are compared by length, not hue.
- **Semantic color only where it means something**: emerald for a positive
  delta, `destructive` for a negative one, muted for neutral — the same
  emerald/destructive/sky vocabulary as `StatusPill` and `TraceRow`. Both
  themes come free by using tokens + the existing `dark:` variants shown in
  §3.5; no raw hex values anywhere.
- **Tone**: technical, no exclamation, no marketing adjectives. Failure rows
  state facts (`brief-007` + reason), never "oops"-style copy.
- No new assets, fonts, images, icons, or CDN references.

---

## 5. Acceptance criteria

Each criterion is independently verifiable with Vitest + Testing Library in
jsdom using semantic queries (roles, accessible names, text). "The demo
summary" below means `roofingDemoRun.evalSummary` imported from
`@repo/demo-data` (dataset `solution-architect-briefs-v1`, 12 cases, scores
completeness 0.92 / groundedness 0.88 / structure 0.96 / actionability 0.85,
overall 0.9, baseline 0.86, failures `brief-007` and `brief-011`).

- **AC1 — formatPercent.** `formatPercent` (from `@repo/ui/lib/format`)
  returns `"0%"` for `0`, `"100%"` for `1`, `"92%"` for `0.92`, `"86%"` for
  `0.856`, `"0%"` for `-0.2`, `"100%"` for `1.4`, and `"0%"` for `Number.NaN`.
- **AC2 — formatScoreDelta.** `formatScoreDelta` returns `"+4.0 pts"` for
  `0.04`, `"-2.5 pts"` for `-0.025`, `"+0.0 pts"` for `0`, `"+0.0 pts"` for
  `-0.0004`, `"+11.4 pts"` for `0.114`, and `"+0.0 pts"` for `Number.NaN`.
- **AC3 — ScoreBar semantics.** Rendering
  `<ScoreBar label="Completeness" score={0.92} />` (inside a `<ul>`) yields a
  `listitem` containing the visible text `Completeness`, the visible text
  `92%`, and a `progressbar` with accessible name `Completeness`,
  `aria-valuenow="92"`, `aria-valuemin="0"`, `aria-valuemax="100"`.
- **AC4 — ScoreBar clamping.** With `score={1.4}` the text is `100%` and
  `aria-valuenow` is `"100"`; with `score={-0.3}` the text is `0%` and
  `aria-valuenow` is `"0"`; with `score={Number.NaN}` the text is `0%` and
  `aria-valuenow` is `"0"`.
- **AC5 — toEvalView happy path.** `toEvalView(demo summary)` returns:
  `dataset` `"solution-architect-briefs-v1"`; `casesLabel` `"12 cases"`;
  `overallPercent` `"90%"`; `baselinePercent` `"86%"`; `delta` equal to
  `{ text: "+4.0 pts", tone: "positive" }`; `metrics` exactly
  `[{ id: "completeness", label: "Completeness", score: 0.92 },
  { id: "groundedness", label: "Groundedness", score: 0.88 },
  { id: "structure", label: "Structure", score: 0.96 },
  { id: "actionability", label: "Actionability", score: 0.85 }]` in that
  order; `failures` equal to the summary's two failures in order;
  `failuresToggleLabel` `"2 failing cases"`.
- **AC6 — toEvalView without baseline.** For a summary with no
  `baselineScore`, reading `baselinePercent` and `delta` off the view both
  yield `undefined`.
- **AC7 — toEvalView delta tones.** A summary with `overallScore: 0.8,
  baselineScore: 0.83` yields `delta.text` `"-3.0 pts"` and `delta.tone`
  `"negative"`; equal overall and baseline scores yield `delta.text`
  `"+0.0 pts"` and `delta.tone` `"neutral"`.
- **AC8 — toEvalView pluralization and empty failures.** `cases: 1` yields
  `casesLabel` `"1 case"`; exactly one failure yields `failuresToggleLabel`
  `"1 failing case"`; an empty `failures` array yields `failures` empty and
  `failuresToggleLabel` `undefined`. Metric labels normalize separators:
  a `tool_use` score key yields label `"Tool use"`.
- **AC9 — selectVisibleEvalSummary.** With `roofingDemoRun` as the recorded
  run: `{ phase: "idle" }` and `{ phase: "running" }` return `undefined`;
  `{ phase: "completed", result: roofingDemoRun.result }` returns
  `roofingDemoRun.evalSummary`; a completed state whose result has a
  different `id` returns `undefined`; a recorded run object without
  `evalSummary` returns `undefined` even when the result ids match.
- **AC10 — EvalPanel header.** `render(<EvalPanel summary={demo summary} />)`
  yields a `region` with accessible name `Eval results` containing: the text
  `90%` and the text `Overall score`; the text `86%` and the text `Baseline`;
  an element whose text content is `+4.0 pts vs baseline`; and an element
  whose text content is `solution-architect-briefs-v1 · 12 cases`.
- **AC11 — EvalPanel metric bars.** Within the region, the `list` with
  accessible name `Metric scores` contains exactly 4 `listitem`s; in
  document order they contain progressbars named `Completeness`,
  `Groundedness`, `Structure`, `Actionability` with `aria-valuenow` `"92"`,
  `"88"`, `"96"`, `"85"` respectively.
- **AC12 — Failures collapsed by default.** With the demo summary, the region
  contains a `button` with accessible name `2 failing cases` and
  `aria-expanded="false"`; no `list` named `Failing cases` is present; the
  failure reason text (e.g. `Implementation plan omitted a rollout and
  change-management phase.`) is not in the document.
- **AC13 — Failures expand and collapse.** Clicking the `2 failing cases`
  button sets `aria-expanded="true"` and reveals a `list` with accessible
  name `Failing cases` containing exactly 2 `listitem`s; the first contains
  the texts `brief-007` and `Implementation plan omitted a rollout and
  change-management phase.`, the second `brief-011` and `Integration list
  missed the client's existing accounting system.`. Clicking the button again
  returns `aria-expanded` to `"false"` and removes the list.
- **AC14 — EvalPanel variants.** For a summary with zero failures, the text
  `No failing cases in this eval run.` is visible and no `button` is rendered
  inside the region. For a summary without `baselineScore`, the texts
  `Baseline` and `vs baseline` are absent from the region.
- **AC15 — ResultTabs wiring.** After activating the `Evals` tab (click the
  tab named `Evals`): with no `evalSummary` prop, the empty-state title
  `No eval results yet` is visible and no region named `Eval results` exists;
  with `evalSummary={demo summary}`, the region named `Eval results` is
  present and `No eval results yet` is absent.
- **AC16 — Workbench end-to-end wiring.** Rendering the workbench page
  (`@/app/workbench/page`) with the fake-timer setup already used in
  `demo-mode.test.tsx`: (a) before any run, activating the Evals tab shows
  `No eval results yet`; (b) after clicking `Try Recorded Demo` and advancing
  timers by `DEMO_PLAYBACK_WINDOW_MS + DEMO_COMPLETE_HOLD_MS`, activating the
  Evals tab shows the region `Eval results` with a progressbar named
  `Completeness` whose `aria-valuenow` is `"92"`.

---

## 6. Test guidance

All test files must match `**/*.{test,spec}.{ts,tsx}` and import
`describe/it/expect` (and `vi` where needed) from `vitest` explicitly. Both
workspaces already run Vitest in jsdom with Testing Library and
`@testing-library/jest-dom` matchers via their `vitest.setup.ts`. Every
component under test is sync-renderable in jsdom (client components, no async
server components, no network).

| Test file | Covers | Imports |
| --- | --- | --- |
| `packages/ui/src/lib/format.test.ts` (extend existing) | AC1, AC2 | `formatPercent`, `formatScoreDelta` from `@repo/ui/lib/format` |
| `packages/ui/src/components/score-bar.test.tsx` (new) | AC3, AC4 | `ScoreBar` from `./score-bar`; `render`, `screen` from `@testing-library/react` |
| `apps/web/lib/eval-view.test.ts` (new) | AC5–AC9 | `toEvalView`, `selectVisibleEvalSummary` from `@/lib/eval-view`; `roofingDemoRun` from `@repo/demo-data`; types from `@repo/contracts` for local fixtures |
| `apps/web/components/workbench/eval-panel.test.tsx` (new) | AC10–AC14 | `EvalPanel` from `@/components/workbench/eval-panel`; `roofingDemoRun` from `@repo/demo-data`; `render`, `screen`, `within` from `@testing-library/react`; `userEvent` from `@testing-library/user-event` |
| `apps/web/components/workbench/result-tabs.test.tsx` (extend existing) | AC15 | `ResultTabs` from `@/components/workbench/result-tabs`; follow the existing Milestone F/G sections' structure — activate the tab before asserting, since Radix unmounts inactive tab content |
| `apps/web/app/workbench/evals-wiring.test.tsx` (new) | AC16 | `WorkbenchPage` from `@/app/workbench/page`; `DEMO_PLAYBACK_WINDOW_MS`, `DEMO_COMPLETE_HOLD_MS` from `@/lib/demo-playback`; copy from `@/lib/workbench-content` |

Notes for the tester:

- Path alias `@/` resolves to `apps/web/` in that workspace's Vitest config;
  packages/ui tests may import siblings relatively (see
  `progress.test.tsx`) or via `@repo/ui/...` self-exports (see
  `format.test.ts`).
- `roofingDemoRun.evalSummary` is typed optional on `RecordedRun`; tests
  should narrow it once (e.g. throw if `undefined`) before reusing it as the
  fixture, rather than sprinkling non-null assertions.
- For AC5–AC9 fixtures beyond the demo summary, build minimal `EvalSummary`
  literals locally in the test file (typed with `satisfies EvalSummary` or an
  explicit annotation) — do not modify `@repo/demo-data`.
- For AC9, run states can be built as plain literals (`RunState` is a plain
  discriminated union); a "different id" fixture can spread
  `roofingDemoRun.result` with a new `id`, and a "no evalSummary" recorded
  run can spread `roofingDemoRun` minus the field (destructure and rebuild).
- AC12/AC13: query the failures list by `role: "list", name: "Failing
  cases"`; the metrics list has a different accessible name, so the two never
  collide. Assert absence with `queryByRole`/`queryByText`.
- AC16 must copy the fake-timer arrangement from `demo-mode.test.tsx`
  verbatim (the `vi.useFakeTimers()` + `jest` shim + `userEvent.setup({
  advanceTimers })` + `act`-wrapped `vi.advanceTimersByTime`), stub `fetch`
  with a `vi.fn()`, and never use `findBy*`/`waitFor` against the faked
  clock. Advance the two constants in sequence, then click the `Evals` tab.
- Keep AC-numbered `describe`/`it` names (e.g. `"H-AC11: …"`), matching the
  house style in the existing suites.

Quality gate for the milestone: `turbo run lint check-types test` green
workspace-wide, plus `turbo run build --filter=web`.
