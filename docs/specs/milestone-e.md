# Milestone E — Demo mode + recorded runs

Status: spec. Written by the planner; the tester and developer work from this
document plus the current code only.

This milestone makes the workbench demonstrable without any API key: the
`@repo/demo-data` package gains one full recorded run (the roofing-company
scenario), and the workbench gains a "Try Recorded Demo" flow that replays
that run with a timed playback feel through the existing run state machine and
result surfaces, ending in a "Run Live With Your API Key" affordance.

---

## 1. Scope

In scope:

- **Recorded run data.** `packages/demo-data` ships `roofingDemoRun`, a
  complete `RecordedRun`: realistic `AgentRunResult` (26-event trace with
  workflow start, intake, parallel fan-out of three architects with
  overlapping timestamps, one `model.fallback` sequence — Anthropic 429 →
  OpenAI — synthesis, approval gate, completion), a realistic
  `SolutionArchitecture` output, usage numbers, and an `EvalSummary`.
  `recordedRuns` now contains this run.
- **Demo playback (client only).** A pure playback module (schedule +
  small demo state machine) in `apps/web/lib`, a hook that owns the timers,
  and a `DemoPanel` composition that shows a terminal-style event feed and a
  progress bar while the recording replays.
- **Workbench wiring.** A "Try Recorded Demo" button in the brief form. The
  demo fills the brief textarea with the recorded brief, drives the existing
  run state machine (`RUN_STARTED` → timed playback → `RUN_RESOLVED` with the
  recorded result), and never touches the network. When playback finishes the
  full recorded result flows into `ResultTabs` exactly as a live run would
  (in this build that means the JSON tab renders the payload; the other tabs
  keep their empty states until their milestones land).
- **Post-demo affordance.** "Run Live With Your API Key" opens the existing
  BYOK settings drawer.
- **One reusable presentational component.** `Progress` (determinate progress
  bar) in `@repo/ai`.

### Out of scope (belongs to other milestones)

- **Graph tab rendering** — node states / topology derived from
  `TraceEvent[]` is Milestone F. In E the Graph tab keeps its empty state.
- **Trace tab viewer** — chronological trace rows, fallback-sequence styling,
  per-event model info is Milestone G. The demo panel's event feed is a
  playback affordance, not the trace viewer.
- **Evals tab UI** — rendering `EvalSummary` (score bars, baseline, failures)
  is Milestone H. E ships the eval data inside the recorded run but does not
  render it anywhere.
- **README/docs rewrite** — Milestone I.
- **No server changes.** `POST /api/agent/run`, the runtime adapter, the stub
  adapter, `run-agent.ts`, and `api-error.ts` are untouched. Demo mode is
  purely client-side; no `fetch` occurs during a demo.
- **No contract changes.** `packages/contracts` is frozen; no demo flag is
  added to `AgentRunRequest`.
- **No changes** to `apps/web/lib/run-machine.ts`, `run-client.ts`,
  `schemas.ts`, `provider-config.ts`, `credentials.ts`, `settings-drawer.tsx`,
  `config-panel.tsx`, `workbench-header.tsx`, or the landing page.
- **No playback controls** beyond start: no pause, scrub, speed, or cancel.
- **No additional recorded runs** and no scenario/recording picker.
- **No persistence** of demo or playback state (page reload resets, by
  design).

---

## 2. File inventory

### Create

| File | Role |
| --- | --- |
| `packages/demo-data/src/roofing-run.ts` | The recorded run: `export const roofingDemoRun: RecordedRun`. Pure data, no logic. Types come from the existing `RecordedRun` interface (which imports `@repo/contracts`). |
| `packages/ai/src/components/progress.tsx` | **Reusable presentational** (`@repo/ai`): determinate progress bar with proper `progressbar` semantics. Takes plain props (`value`, `max`, `label`) — no `@repo/contracts` dependency, so it stays generic (Milestone H can reuse it for score bars). |
| `apps/web/lib/demo-playback.ts` | Pure module (no React, no IO, no Effect): playback constants, `playbackDelaysMs`, the demo state machine (`DemoState`, `DemoAction`, `initialDemoState`, `demoReducer`), and the `revealedEvents` selector. |
| `apps/web/lib/use-demo-playback.ts` | React hook owning the playback timers. The only place `setTimeout` is called for demo mode. |
| `apps/web/components/workbench/demo-panel.tsx` | **App composition** (`apps/web`): the demo panel shown below the brief form — playing state (notice, progress, event feed) and done state (notice, "Run Live With Your API Key"). Knows `TraceEvent` and `DemoState`; therefore not a `@repo/ai` component. |

### Modify

| File | Change |
| --- | --- |
| `packages/demo-data/src/index.ts` | Re-export `roofingDemoRun` from `./roofing-run`; set `recordedRuns` to `[roofingDemoRun]`. `RecordedRun` interface unchanged. |
| `apps/web/lib/workbench-content.ts` | Add the `demo` copy section to `WorkbenchContent` and `workbenchContent` (exact strings in §3.4). |
| `apps/web/components/workbench/brief-form.tsx` | Add `onTryDemo: () => void` prop and the "Try Recorded Demo" button (outline variant, after "Use example brief", disabled while running). |
| `apps/web/components/workbench/workbench.tsx` | Wire the demo: import `roofingDemoRun`, use the playback hook, render `DemoPanel` between `BriefForm` and `ResultTabs`, handle try-demo / run-live / live-run-resets-demo. |

Component placement rule applied: `Progress` is generic presentational →
`@repo/ai` (import as `@repo/ai/components/progress`). `DemoPanel` composes
app state and contract types → `apps/web/components/workbench`.

---

## 3. Behavior

### 3.1 Recorded run data (`packages/demo-data/src/roofing-run.ts`)

`roofingDemoRun: RecordedRun` with:

- `id`: `"roofing-intake-quoting"`
- `title`: `"Agency Solution Architect — Peak Ridge Roofing"`
- `brief`: **exactly** the workbench example brief, character for character
  (it must equal `workbenchContent.scenario.exampleBrief`):

  > Peak Ridge Roofing is a 45-person residential roofing company in the Denver metro area. Leads arrive by phone, a website form, and referrals, and are tracked in a shared spreadsheet. Estimates are written by hand from roof measurements, take three to five days to turn around, and vary between estimators. They want an AI-assisted intake and quoting workflow that captures every lead, drafts consistent estimates from measurements and current material pricing, routes each estimate to the owner for approval, and follows up with the customer automatically. They already use QuickBooks for accounting and JobNimbus as a lightweight CRM, and both must stay.

- `result`: an `AgentRunResult` with `id: "run-demo-roofing-001"`,
  `status: "completed"`, `output` present (§3.1.2), `error` absent, `usage`
  and `trace` per below. The story: the approval gate was reached and the
  recorded human approved, so the run completed — that is why the trace
  contains an `approval.required` event *and* ends `run.completed`, and why
  `output` is present (the contract documents `output` as present when
  status is `"completed"`).
- `evalSummary`: present (§3.1.3).

#### 3.1.1 Trace (normative)

Base timestamp `2026-08-05T14:03:12.000Z`. Each event's `timestamp` is the
base plus its offset, serialized as ISO 8601 with millisecond precision
(e.g. offset 2694 → `2026-08-05T14:03:14.694Z`). Event `id`s are
`evt-001` … `evt-026` in order. Columns `id`, `offset`, `type`, `node`,
`durationMs`, and `data` are **normative**; labels are suggestions the
developer may use verbatim — every label must be non-empty, and the two
labels marked *(pinned)* are normative.

| id | offset (ms) | type | node | durationMs | data | label |
| --- | ---: | --- | --- | ---: | --- | --- |
| evt-001 | 0 | `run.started` | — | — | `{ strategy: "quality" }` | Run accepted |
| evt-002 | 18 | `workflow.started` | — | — | — | Solution architect workflow started |
| evt-003 | 42 | `agent.started` | `intake` | — | — | Intake agent started |
| evt-004 | 61 | `model.request` | `intake` | — | `{ provider: "anthropic", model: "claude-sonnet-4-5" }` | Requesting anthropic claude-sonnet-4-5 |
| evt-005 | 2694 | `model.response` | `intake` | 2633 | `{ provider: "anthropic", model: "claude-sonnet-4-5" }` | Structured brief extracted |
| evt-006 | 2710 | `agent.completed` | `intake` | 2668 | — | Intake agent completed |
| evt-007 | 2742 | `agent.started` | `ai-architect` | — | — | AI architect started |
| evt-008 | 2758 | `model.request` | `ai-architect` | — | `{ provider: "anthropic", model: "claude-opus-4-5" }` | Requesting anthropic claude-opus-4-5 |
| evt-009 | 2764 | `agent.started` | `automation-architect` | — | — | Automation architect started |
| evt-010 | 2781 | `model.request` | `automation-architect` | — | `{ provider: "anthropic", model: "claude-opus-4-5" }` | Requesting anthropic claude-opus-4-5 |
| evt-011 | 2787 | `agent.started` | `integration-architect` | — | — | Integration architect started |
| evt-012 | 2803 | `model.request` | `integration-architect` | — | `{ provider: "anthropic", model: "claude-opus-4-5" }` | Requesting anthropic claude-opus-4-5 |
| evt-013 | 4112 | `model.fallback` | `automation-architect` | — | see below | Anthropic rate limited (429) — falling back to OpenAI gpt-5.1 *(pinned)* |
| evt-014 | 4131 | `model.request` | `automation-architect` | — | `{ provider: "openai", model: "gpt-5.1" }` | Requesting openai gpt-5.1 |
| evt-015 | 9874 | `model.response` | `ai-architect` | 7116 | `{ provider: "anthropic", model: "claude-opus-4-5" }` | AI workflow design drafted |
| evt-016 | 9892 | `agent.completed` | `ai-architect` | 7150 | — | AI architect completed |
| evt-017 | 10437 | `model.response` | `integration-architect` | 7634 | `{ provider: "anthropic", model: "claude-opus-4-5" }` | Integration plan drafted |
| evt-018 | 10455 | `agent.completed` | `integration-architect` | 7668 | — | Integration architect completed |
| evt-019 | 11620 | `model.response` | `automation-architect` | 7489 | `{ provider: "openai", model: "gpt-5.1" }` | Automation plan drafted |
| evt-020 | 11648 | `agent.completed` | `automation-architect` | 8884 | — | Automation architect completed |
| evt-021 | 11671 | `agent.started` | `synthesis` | — | — | Synthesis agent started |
| evt-022 | 11689 | `model.request` | `synthesis` | — | `{ provider: "anthropic", model: "claude-opus-4-5" }` | Requesting anthropic claude-opus-4-5 |
| evt-023 | 16904 | `model.response` | `synthesis` | 5215 | `{ provider: "anthropic", model: "claude-opus-4-5" }` | Solution architecture synthesized |
| evt-024 | 16938 | `agent.completed` | `synthesis` | 5267 | — | Synthesis agent completed |
| evt-025 | 16969 | `approval.required` | `approval` | — | — | Owner approval required before rollout |
| evt-026 | 17052 | `run.completed` | — | 17052 | — | Run completed after human approval *(pinned)* |

The `model.fallback` event's `data` is exactly:

```ts
{
  from: { provider: "anthropic", model: "claude-opus-4-5" },
  to: { provider: "openai", model: "gpt-5.1" },
  reason: "rate_limit",
  status: 429,
}
```

Structural consequences (tests assert these):

- Timestamps are non-decreasing in array order; the parallel fan-out is
  visible because all three architect `agent.started` timestamps precede
  every architect `agent.completed` timestamp.
- Exactly one `model.fallback` event; the automation architect's requests go
  anthropic → (429) → openai, and its `model.response` comes from
  `openai / gpt-5.1`.
- Every `agent.completed` and `model.response` event carries `durationMs > 0`
  consistent with its start (e.g. evt-019's 7489 = 11620 − 4131).
- `run.completed.durationMs === usage.durationMs === 17052`.
- Node ids used (and reserved for Milestone F): `intake`, `ai-architect`,
  `automation-architect`, `integration-architect`, `synthesis`, `approval`.

`usage` (normative):

```ts
{
  inputTokens: 18420,
  outputTokens: 6180,
  totalTokens: 24600,   // inputTokens + outputTokens
  durationMs: 17052,
  estimatedCost: 0.42,  // USD
}
```

#### 3.1.2 `SolutionArchitecture` output

Required invariants (normative; tests assert these, not the prose):

- `executiveSummary` contains `"Peak Ridge Roofing"`.
- `businessRequirements.length >= 5`.
- `architecture` has all four sections (`frontend`, `backend`, `data`,
  `infrastructure`), each with at least 2 entries.
- `agents.length >= 4`; every agent has non-empty `name` and
  `responsibility`.
- `automations.length >= 3`.
- At least one integration entry contains `"QuickBooks"` and at least one
  contains `"JobNimbus"`.
- `humanApprovalPoints.length >= 2`.
- `risks.length >= 3`.
- `implementationPlan.length >= 3`; every phase has a non-empty `phase` and
  at least 2 deliverables.

Reference content the developer may use verbatim (all strings are plain
prose, no markup):

- `executiveSummary`: "Peak Ridge Roofing can replace its spreadsheet-driven
  intake and hand-written estimating with an agent-assisted workflow that
  captures every lead, drafts consistent estimates from roof measurements and
  current material pricing, and routes each estimate to the owner for
  approval before anything reaches the customer. QuickBooks and JobNimbus
  remain the systems of record; the workflow reads from and writes to both
  rather than replacing them."
- `businessRequirements`: capture every lead from phone, website form, and
  referral sources in one queue; draft estimates from roof measurements and
  current material pricing in under one hour; make estimate structure and
  pricing assumptions consistent across estimators; route every estimate to
  the owner for approval before it is sent; follow up with customers
  automatically after an estimate is delivered; keep QuickBooks and
  JobNimbus as the systems of record.
- `architecture.frontend`: "Next.js intake and estimate-review dashboard";
  "Owner approval queue with side-by-side estimate diffs".
- `architecture.backend`: "Agent orchestration service running the intake,
  architect, and synthesis workflow"; "Estimate drafting service with
  versioned pricing rules".
- `architecture.data`: "Lead and estimate store (Postgres)"; "Material price
  cache refreshed daily from supplier feeds".
- `architecture.infrastructure`: "Serverless deployment with per-run
  tracing"; "Secrets manager for provider and integration credentials".
- `agents`: Lead Intake Agent (normalizes raw leads from phone transcripts,
  web forms, and referrals into a structured brief); Measurement & Scope
  Agent (turns roof measurements into a structured scope of work);
  Estimate Drafting Agent (drafts line-item estimates from the scope and
  current material pricing); Follow-Up Agent (runs customer follow-up
  sequences after an estimate is delivered); Pricing Watchdog Agent
  (monitors supplier feeds and flags stale pricing rules).
- `automations`: lead deduplication and enrichment on arrival; estimate PDF
  generation and delivery on owner approval; customer follow-up sequences at
  2, 7, and 14 days; daily material price sync from supplier feeds.
- `integrations`: "JobNimbus CRM (leads, job records, activity timeline)";
  "QuickBooks (invoicing and payment status)"; "Twilio (call transcription
  and SMS follow-up)"; "Supplier pricing feeds (material cost updates)".
- `humanApprovalPoints`: owner approves every estimate before it is sent to
  the customer; owner reviews pricing-rule changes before they take effect;
  low-confidence measurements escalate to a human estimator.
- `risks`: historic estimate data in spreadsheets is inconsistent and may
  skew drafted estimates; material price feeds can lag real supplier quotes
  during volatile periods; estimator adoption depends on draft quality in the
  first weeks; over-automated follow-up could damage referral relationships.
- `implementationPlan`: "Phase 1 — Intake and lead capture" (unified lead
  queue fed by phone, web form, and referral sources; JobNimbus sync for
  lead records) / "Phase 2 — Estimate drafting" (Estimate Drafting Agent
  with structured pricing rules; owner approval queue with estimate diffs) /
  "Phase 3 — Follow-up and hardening" (automated follow-up sequences with
  opt-out; QuickBooks invoicing hand-off and run tracing dashboards).

#### 3.1.3 `EvalSummary` (normative, exact)

```ts
{
  dataset: "solution-architect-briefs-v1",
  cases: 12,
  scores: {
    completeness: 0.92,
    groundedness: 0.88,
    structure: 0.96,
    actionability: 0.85,
  },
  overallScore: 0.9,
  baselineScore: 0.86,
  failures: [
    {
      caseId: "brief-007",
      reason: "Implementation plan omitted a rollout and change-management phase.",
    },
    {
      caseId: "brief-011",
      reason: "Integration list missed the client's existing accounting system.",
    },
  ],
}
```

Not rendered in this milestone — it ships so Milestone H has real data.

### 3.2 Pure playback module (`apps/web/lib/demo-playback.ts`)

No React, no IO, no Effect. Exports:

```ts
export const DEMO_PLAYBACK_WINDOW_MS = 6000;
export const DEMO_COMPLETE_HOLD_MS = 400;

/**
 * Reveal offsets (ms after playback start) for each trace event, scaling the
 * recording's real timeline into DEMO_PLAYBACK_WINDOW_MS while preserving
 * relative pacing (parallel events stay clustered).
 */
export function playbackDelaysMs(
  trace: ReadonlyArray<TraceEvent>,
): number[];

export type DemoState =
  | { phase: "idle" }
  | { phase: "playing"; revealed: number; total: number }
  | { phase: "done" };

export type DemoAction =
  | { type: "DEMO_STARTED"; total: number }
  | { type: "DEMO_ADVANCED" }
  | { type: "DEMO_FINISHED" }
  | { type: "DEMO_RESET" };

export const initialDemoState: DemoState; // { phase: "idle" }

export function demoReducer(state: DemoState, action: DemoAction): DemoState;

/** Events visible in the feed: first `revealed` while playing, else []. */
export function revealedEvents(
  trace: ReadonlyArray<TraceEvent>,
  state: DemoState,
): ReadonlyArray<TraceEvent>;
```

`playbackDelaysMs` semantics (normative):

- `[]` → `[]`.
- Let `offset[i] = Date.parse(trace[i].timestamp) − Date.parse(trace[0].timestamp)`
  and `span = offset[last]`. Input is assumed sorted ascending (the recorded
  trace is).
- If `span <= 0` (single event or identical timestamps) → all zeros.
- Otherwise `delay[i] = Math.round((offset[i] / span) * DEMO_PLAYBACK_WINDOW_MS)`.
- Guarantees: same length as input, `delay[0] === 0`,
  `delay[last] === DEMO_PLAYBACK_WINDOW_MS`, non-decreasing.

`demoReducer` transitions (total reducer; anything not listed returns the
state unchanged):

| state.phase | action | next state |
| --- | --- | --- |
| `idle` or `done` | `DEMO_STARTED` (total ≥ 1) | `{ phase: "playing", revealed: 1, total }` — the first event reveals immediately |
| `idle` or `done` | `DEMO_STARTED` (total < 1) | unchanged |
| `playing` | `DEMO_STARTED` | unchanged (no restart mid-playback) |
| `playing` | `DEMO_ADVANCED` | `revealed = Math.min(revealed + 1, total)` |
| `playing` | `DEMO_FINISHED` | `{ phase: "done" }` |
| any | `DEMO_RESET` | `{ phase: "idle" }` |

### 3.3 Playback hook (`apps/web/lib/use-demo-playback.ts`)

```ts
export interface DemoPlayback {
  state: DemoState;
  start: () => void;
  reset: () => void;
}

export function useDemoPlayback(
  run: RecordedRun,
  handlers: { onFinished: (result: AgentRunResult) => void },
): DemoPlayback;
```

Behavior:

- `start()` is a no-op while `state.phase === "playing"`. Otherwise it
  dispatches `DEMO_STARTED` (with `total = run.result.trace.length`, so event
  1 is visible synchronously — no zero-delay timer needed) and schedules,
  via `setTimeout`:
  - one `DEMO_ADVANCED` at `delays[i]` for each `i` from 1 to `total − 1`,
    where `delays = playbackDelaysMs(run.result.trace)`;
  - the finish at `delays[total − 1] + DEMO_COMPLETE_HOLD_MS`: dispatch
    `DEMO_FINISHED`, then call `handlers.onFinished(run.result)`.
- `reset()` clears all pending timers and dispatches `DEMO_RESET`.
- All pending timers are cleared on unmount. Timers are created inside
  `start()` (an event handler), not in an effect, so React StrictMode
  double-invocation of effects cannot double-schedule playback.

### 3.4 Workbench copy (`apps/web/lib/workbench-content.ts`)

Add to `WorkbenchContent` (and populate in `workbenchContent`) a `demo`
section. Exact strings (normative):

| Key | Value |
| --- | --- |
| `demo.tryButton` | `Try Recorded Demo` |
| `demo.panelHeading` | `Recorded demo` |
| `demo.playingNotice` | `Replaying a recorded run of the Agency Solution Architect scenario. No API key required.` |
| `demo.progressLabel` | `Demo playback progress` |
| `demo.feedLabel` | `Demo event feed` |
| `demo.playingPill` | `Replaying` |
| `demo.finishedPill` | `Recorded` |
| `demo.finishedNotice` | `Demo complete. The tabs below show the recorded run exactly as a live run would.` |
| `demo.runLiveButton` | `Run Live With Your API Key` |

The playing-state counter text is rendered by `DemoPanel` (not content data)
in the exact format `Event {revealed} of {total}`, e.g. `Event 3 of 26`.

### 3.5 Progress component (`packages/ai/src/components/progress.tsx`)

```tsx
function Progress({
  value,
  max,
  label,
  className,
  ...props
}: {
  value: number;
  max: number;
  /** Accessible name of the progressbar. */
  label: string;
} & React.ComponentProps<"div">): React.JSX.Element;

export { Progress };
```

- Root element: `role="progressbar"`, `aria-label={label}`,
  `aria-valuemin={0}`, `aria-valuemax={max}`, `aria-valuenow={clamped}`,
  `data-slot="progress"`, where `clamped` is `value` clamped to `[0, max]`
  (and `0` when `max <= 0`).
- Inner indicator: `aria-hidden`, `data-slot="progress-indicator"`, inline
  `width: {percent}%` where `percent = max > 0 ? (clamped / max) * 100 : 0`.
- Styling per §4. No `@repo/contracts` import; follows the existing
  `@repo/ai` component style (function component, `cn` from
  `@repo/ai/lib/utils`).

### 3.6 Demo panel (`apps/web/components/workbench/demo-panel.tsx`)

```tsx
export interface DemoPanelProps {
  demo: DemoState;
  /** The full recorded trace; the panel slices it via revealedEvents. */
  trace: ReadonlyArray<TraceEvent>;
  /** "Run Live With Your API Key" click — opens the settings drawer. */
  onRunLive: () => void;
}

export function DemoPanel({ demo, trace, onRunLive }: DemoPanelProps);
```

States:

- `idle` → renders `null` (nothing in the DOM).
- `playing` → a `<section aria-label={demo.panelHeading}>` (queryable as
  `role="region"` named `Recorded demo`) containing:
  - Header row: the panel heading text plus
    `<StatusPill status="running" label={demo.playingPill} />`.
  - `demo.playingNotice` paragraph.
  - `<Progress value={revealed} max={total} label={demo.progressLabel} />`.
  - The counter text `Event {revealed} of {total}`.
  - The feed: `<ol aria-label={demo.feedLabel}>` with one `<li>` per
    revealed event (from `revealedEvents(trace, demo)`, in order). Each row
    shows an `aria-hidden` colored dot (§4), the event `label`, and — when
    `node` is present — the node id in muted mono. Row text content must
    include the event's `label`.
- `done` → the same `<section aria-label={demo.panelHeading}>` containing:
  - Header row: heading plus
    `<StatusPill status="completed" label={demo.finishedPill} />`.
  - `demo.finishedNotice` paragraph.
  - A default-variant `Button` with the accessible name
    `Run Live With Your API Key` calling `onRunLive`.
  - No progressbar and no feed list in this state.

### 3.7 Brief form (`apps/web/components/workbench/brief-form.tsx`)

- New prop: `onTryDemo: () => void`.
- New button after "Use example brief": outline variant, size `sm`, text
  `workbenchContent.demo.tryButton`, `disabled` while
  `state.phase === "running"` (same condition as Run System). It must be
  enabled when the brief is empty — the demo needs no input.
- Everything else unchanged.

### 3.8 Workbench wiring (`apps/web/components/workbench/workbench.tsx`)

- `import { roofingDemoRun } from "@repo/demo-data";`
- `const demo = useDemoPlayback(roofingDemoRun, { onFinished: (result) => dispatch({ type: "RUN_RESOLVED", result }) });`
- Try demo handler (passed to `BriefForm` as `onTryDemo`):
  1. `setBrief(roofingDemoRun.brief)` — the textarea shows what was asked;
  2. `dispatch({ type: "RUN_STARTED" })` — the existing machine drives the
     status pill ("Running…"), disables Run System / config / Try Demo;
  3. `demo.start()`.
- Live run handler (`handleRun`): call `demo.reset()` first, then the
  existing behavior (so a finished demo's panel disappears when a live run
  starts). The credentials/request assembly is unchanged.
- Render `<DemoPanel demo={demo.state} trace={roofingDemoRun.result.trace} onRunLive={() => setSettingsOpen(true)} />`
  inside `<main>`, between `BriefForm` and `ResultTabs`.
- No other changes. `ResultTabs` keeps receiving
  `selectLatestResult(state)`; after playback finishes, that is the recorded
  result, so the JSON tab renders the recorded payload with zero new tab
  code.

### 3.9 Run lifecycle during a demo (states and interactions)

| Moment | Run machine | Demo machine | User-visible |
| --- | --- | --- | --- |
| Idle | `idle` | `idle` | "Try Recorded Demo" enabled (even with empty brief); no demo panel |
| Click Try Recorded Demo | `running` | `playing (1/26)` | Brief textarea = recorded brief; pill "Running…"; Run System, Try Demo, strategy radios disabled; panel shows notice, progress 1/26, feed with event 1 |
| Timed reveal | `running` | `playing (k/26)` | Feed grows to k rows at `delays[k−1]` ms after start; counter and progressbar track k |
| `delays[25]` (= 6000 ms) | `running` | `playing (26/26)` | All 26 events revealed; still playing |
| +400 ms hold | `completed` | `done` | Pill "Completed"; panel shows finished notice + "Run Live With Your API Key"; feed/progress gone; JSON tab now renders the recorded `AgentRunResult` |
| Click Run Live With Your API Key | `completed` | `done` | Settings drawer opens (existing BYOK dialog, title "API keys") |
| Click Try Recorded Demo again | `running` | `playing (1/26)` | Playback restarts from event 1 |
| Start a live run after a demo | `running` | `idle` | Demo panel unmounts; normal live-run flow (stub adapter today) |

Additional rules:

- No `fetch` and no `/api/agent/run` call occurs anywhere in the demo path.
- No credentials are read, required, or sent for a demo.
- Unmounting the workbench mid-playback leaks no timers.
- Nothing about the demo is persisted; reload returns to idle by design.

### 3.10 Contract types and boundary validation

- `@repo/contracts` types used: `AgentRunResult`, `TraceEvent`,
  `SolutionArchitecture`, `UsageSummary`, `EvalSummary` (all inside
  `RecordedRun` from `@repo/demo-data`); `TraceEvent` in `demo-playback.ts`
  and `DemoPanelProps`; `AgentRunResult` in the `onFinished` handler feeding
  the existing `RunAction`.
- The recorded run is workspace-internal, statically typed data — not
  external input — so no runtime parse happens on the render path. Its
  conformance is enforced two ways: compile-time via `RecordedRun`, and
  test-time by parsing `roofingDemoRun.result` with `agentRunResultSchema`
  and `roofingDemoRun.evalSummary` with `evalSummarySchema` from
  `apps/web/lib/schemas.ts` (AC3). No new Zod schemas are needed; do not
  duplicate contract shapes.
- No Effect on the client: playback is a pure reducer + a hook, keeping the
  React tree idiomatic per the global constraints.

---

## 4. Design direction

References reviewed (21st.dev catalog): a terminal-style "data stream" feed
that reveals timestamped entries one by one with type-colored status dots; a
state-driven "tool group" header that pairs a quiet caps label with a live
status chip and elapsed progress; and minimal stat cards with hairline
progress bars. Distilled for this milestone's surfaces — everything below is
expressed in the repo's existing shadcn/Tailwind v4 tokens; no external
assets, fonts, images, or CDN references.

**Demo panel container.** A quiet inset card, denser than the marketing-y
default: `rounded-lg border border-border bg-muted/30 p-4`, placed in the
main column with the same horizontal rhythm as the brief form (`mx-4 lg:mx-6`
or wrapped in the existing padded section — developer's choice, keep the
left edges aligned). Vertical stack spacing `space-y-3`.

**Header row.** Mirrors the config panel's micro-label:
`text-xs font-semibold tracking-wider uppercase text-muted-foreground` for
"Recorded demo", with the `StatusPill` right of it (`flex items-center
justify-between` or `gap-2`). The pill supplies the only color in the header
(amber pulse while replaying, emerald when done) — reuse `StatusPill`
exactly; do not restyle it.

**Notice line.** `text-sm text-muted-foreground leading-relaxed`. One
sentence, no icons.

**Progress.** Hairline track: outer `h-1.5 w-full overflow-hidden
rounded-full bg-muted`, indicator `h-full rounded-full bg-primary
transition-[width] duration-300`. The counter (`Event 3 of 26`) sits beside
or under it in `font-mono text-xs text-muted-foreground tabular-nums`.

**Event feed.** Terminal register, but on tokens: `font-mono text-xs`,
rows `flex items-center gap-2 py-1`, list `max-h-40 overflow-y-auto`. Each
row: a `size-1.5 rounded-full` dot colored by event type using the same
palette as `StatusPill` for consistency —

- `model.fallback` → `bg-amber-500`
- `run.failed` → `bg-destructive`
- `agent.completed`, `run.completed` → `bg-emerald-500`
- `approval.required` → `bg-sky-500`
- everything else → `bg-muted-foreground`

Label text: latest row `text-foreground`, earlier rows
`text-muted-foreground` — the newest entry reads as the live one. Node id,
when present, as a muted suffix: `text-muted-foreground/70`. No entry/exit
animations are required (rows simply appear as they are revealed); if any
transition is added it must be CSS-only and must not affect the DOM
assertions in §5.

**Done state.** Same container; the feed and progress are replaced by the
finished notice and a primary (default-variant) button — the single strongest
visual element of the panel, matching the "Run System" weight. Layout:
notice above, button below-left, `mt-1`.

**Buttons.** "Try Recorded Demo" is a `variant="outline" size="sm"` sibling
of "Use example brief" — demo entry is secondary to the primary Run System
action. "Run Live With Your API Key" is default-variant (primary) because it
is the panel's one call to action.

**Dark/light.** Only token classes (`border-border`, `bg-muted/30`,
`text-muted-foreground`, `bg-primary`, …) plus the pill/dot accent classes
already proven in `StatusPill` — both themes work with no extra variants.

---

## 5. Acceptance criteria

Every criterion is verifiable with Vitest (+ Testing Library, jsdom for
component criteria) using semantic queries. "The run" below means
`roofingDemoRun` imported from `@repo/demo-data`; "delays" means
`playbackDelaysMs(roofingDemoRun.result.trace)`.

Recorded data:

- **AC1** `@repo/demo-data` exports `roofingDemoRun` with
  `id === "roofing-intake-quoting"` and
  `title === "Agency Solution Architect — Peak Ridge Roofing"`, and exports
  `recordedRuns` with `length === 1` and `recordedRuns[0] === roofingDemoRun`
  (same reference).
- **AC2** `roofingDemoRun.brief === workbenchContent.scenario.exampleBrief`
  (exact string equality).
- **AC3** `agentRunResultSchema.safeParse(roofingDemoRun.result).success`
  is `true`, and
  `evalSummarySchema.safeParse(roofingDemoRun.evalSummary).success` is
  `true` (schemas from `apps/web/lib/schemas.ts`).
- **AC4** `result.id === "run-demo-roofing-001"`,
  `result.status === "completed"`, `result.output` is defined, and
  `result.error` is undefined.
- **AC5** The trace has exactly 26 events; `trace[i].id` equals
  `evt-${String(i + 1).padStart(3, "0")}`; the ordered `(type, node)` pairs
  equal the table in §3.1.1; every `timestamp` parses as ISO 8601, the
  sequence is non-decreasing, `trace[0].timestamp ===
  "2026-08-05T14:03:12.000Z"`, and the last timestamp is exactly 17052 ms
  after the first. Every `label` is a non-empty string.
- **AC6** Parallel fan-out overlaps: each of the three architect nodes'
  `agent.started` timestamps is strictly earlier than every architect
  `agent.completed` timestamp.
- **AC7** Exactly one `model.fallback` event exists; its `node` is
  `"automation-architect"`, its `label` is exactly
  `"Anthropic rate limited (429) — falling back to OpenAI gpt-5.1"`, and its
  `data` deep-equals the object in §3.1.1. The next `model.request` after it
  for `automation-architect` has `data` `{ provider: "openai", model:
  "gpt-5.1" }`, and the `automation-architect` `model.response` `data` names
  the same provider and model.
- **AC8** Every `agent.completed` and `model.response` event has
  `durationMs > 0`; the `run.completed` event has `durationMs === 17052`,
  its `label` is exactly `"Run completed after human approval"`, and `usage`
  deep-equals the object in §3.1.1 (including
  `totalTokens === inputTokens + outputTokens`).
- **AC9** `result.output` satisfies every invariant in §3.1.2 (Peak Ridge
  mention; ≥5 requirements; four architecture sections with ≥2 entries each;
  ≥4 agents with non-empty fields; ≥3 automations; QuickBooks and JobNimbus
  each mentioned in some integration entry; ≥2 approval points; ≥3 risks;
  ≥3 phases with ≥2 deliverables each).
- **AC10** `roofingDemoRun.evalSummary` deep-equals the object in §3.1.3.

Pure playback module:

- **AC11** `playbackDelaysMs`: on the recorded trace it returns 26 values,
  starting at 0, ending at exactly `DEMO_PLAYBACK_WINDOW_MS` (6000),
  non-decreasing. On a synthetic 3-event trace with timestamps at +0 ms,
  +500 ms, +1000 ms it returns `[0, 3000, 6000]`. On a 1-event trace it
  returns `[0]`; on a trace whose timestamps are all identical it returns
  all zeros; on `[]` it returns `[]`.
- **AC12** `demoReducer` implements the transition table in §3.2 exactly:
  `DEMO_STARTED` from `idle` and from `done` yields
  `{ phase: "playing", revealed: 1, total }`; `DEMO_STARTED` with
  `total < 1` and `DEMO_STARTED` while `playing` return the state unchanged;
  `DEMO_ADVANCED` increments `revealed` and never exceeds `total`;
  `DEMO_FINISHED` moves `playing` to `done` and is a no-op elsewhere;
  `DEMO_RESET` returns `{ phase: "idle" }` from every phase.
- **AC13** `revealedEvents(trace, state)` returns the first `revealed`
  events (in order) while playing, and an empty array for `idle` and
  `done`.

Progress component:

- **AC14** `Progress` renders an element with `role="progressbar"` whose
  accessible name is the `label` prop and whose `aria-valuemin`/`aria-valuemax`/
  `aria-valuenow` reflect `0`/`max`/`value`; `aria-valuenow` is clamped into
  `[0, max]` for out-of-range `value`, and is `0` when `max` is `0`.

Workbench demo flow (page-level, `/workbench` rendered in jsdom with fake
timers and a stubbed `fetch`):

- **AC15** The page renders a button named `Try Recorded Demo`, enabled
  while the brief textarea is empty, and no demo panel region exists before
  it is clicked.
- **AC16** Clicking `Try Recorded Demo`: the brief textarea's value becomes
  `roofingDemoRun.brief`; the run status (the brief form's `role="status"`
  element) shows `Running…`; the `Run System` and `Try Recorded Demo`
  buttons and the strategy radios are disabled; a `role="region"` named
  `Recorded demo` appears containing the playing notice, a
  `role="progressbar"` named `Demo playback progress` with
  `aria-valuemax="26"` and `aria-valuenow="1"`, the text `Event 1 of 26`,
  and a list named `Demo event feed` with exactly one item whose text
  includes `trace[0].label`.
- **AC17** Advancing fake timers to an intermediate delay reveals exactly
  the scheduled prefix (e.g. advancing to `delays[5]` yields 6 feed items
  and `aria-valuenow="6"`), and advancing to 6000 ms total yields all 26
  items with `aria-valuenow="26"` while the region still shows the playing
  notice.
- **AC18** After a further `DEMO_COMPLETE_HOLD_MS` (400 ms): the region
  shows the finished notice and a button named `Run Live With Your API Key`;
  the feed list and progressbar are gone; the run status shows `Completed`;
  and selecting the `JSON` tab shows the recorded payload (text matching
  `run-demo-roofing-001`).
- **AC19** The stubbed `fetch` is never called at any point from click
  through completion of the demo.
- **AC20** Clicking `Run Live With Your API Key` opens the settings drawer:
  a `role="dialog"` named `API keys` appears.
- **AC21** After a completed demo, clicking `Try Recorded Demo` again
  restarts playback: the region shows `Event 1 of 26` and a single feed item
  again.
- **AC22** After a completed demo, clicking `Run System` (brief is non-empty
  from the demo; `fetch` stubbed to resolve a valid failed `AgentRunResult`)
  removes the `Recorded demo` region from the document.

Content:

- **AC23** `workbenchContent.demo` exists and its `tryButton`,
  `panelHeading`, `playingNotice`, `progressLabel`, `feedLabel`,
  `playingPill`, `finishedPill`, `finishedNotice`, and `runLiveButton`
  equal the strings in §3.4 exactly.

---

## 6. Test guidance

Test files to create (all match `**/*.{test,spec}.{ts,tsx}`; import
`describe`/`it`/`expect` from `vitest` explicitly — no globals):

| File | Covers | Environment |
| --- | --- | --- |
| `packages/demo-data/src/index.test.ts` | AC1, AC4–AC10 (pure data invariants; no Zod, no DOM) | node (package's vitest config) |
| `apps/web/lib/demo-run.test.ts` | AC2, AC3, AC23 (needs `workbenchContent` and `schemas.ts`) | jsdom (app config; no DOM APIs used) |
| `apps/web/lib/demo-playback.test.ts` | AC11–AC13 | jsdom (pure functions) |
| `packages/ai/src/components/progress.test.tsx` | AC14 | jsdom (ai package config, same setup as existing component tests) |
| `apps/web/app/workbench/demo-mode.test.tsx` | AC15–AC22 | jsdom |

Imports:

- `packages/demo-data/src/index.test.ts`: `import { recordedRuns, roofingDemoRun } from "./index";`
  and types from `@repo/contracts` as needed. Assert timestamps via
  `Date.parse`. Do not import from `apps/web` (package boundaries).
- `apps/web/lib/demo-run.test.ts`: `roofingDemoRun` from `@repo/demo-data`;
  `agentRunResultSchema`, `evalSummarySchema` from `@/lib/schemas`;
  `workbenchContent` from `@/lib/workbench-content`.
- `apps/web/lib/demo-playback.test.ts`: everything from
  `@/lib/demo-playback`; `roofingDemoRun` from `@repo/demo-data` for the
  real-trace case; build synthetic `TraceEvent[]` fixtures inline (valid
  `type` values, ISO timestamps).
- `packages/ai/src/components/progress.test.tsx`:
  `import { Progress } from "./progress";` with
  `render`/`screen` from `@testing-library/react` (mirror the existing
  `status-pill.test.tsx` conventions in that package).
- `apps/web/app/workbench/demo-mode.test.tsx`:
  `WorkbenchPage` (default export) from `@/app/workbench/page` — it is a
  sync client composition, safe to render directly in jsdom (no async server
  components on this surface); `roofingDemoRun` from `@repo/demo-data`;
  `playbackDelaysMs`, `DEMO_PLAYBACK_WINDOW_MS`, `DEMO_COMPLETE_HOLD_MS`
  from `@/lib/demo-playback`; `workbenchContent` from
  `@/lib/workbench-content` for copy.

Fake-timer pattern for the page tests (the demo schedules real
`setTimeout`s):

```ts
import { act } from "@testing-library/react";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const user = userEvent.setup({
  advanceTimers: vi.advanceTimersByTime.bind(vi),
});
// stub fetch BEFORE render to assert it is never called (AC19) or to feed
// AC22 a valid failed AgentRunResult response:
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

await user.click(screen.getByRole("button", { name: "Try Recorded Demo" }));
// event 1 is revealed synchronously — assert before advancing.
const delays = playbackDelaysMs(roofingDemoRun.result.trace);
act(() => {
  vi.advanceTimersByTime(delays[5]);
});
// … 6 items …
act(() => {
  vi.advanceTimersByTime(DEMO_PLAYBACK_WINDOW_MS - delays[5]);
});
// … 26 items, still playing …
act(() => {
  vi.advanceTimersByTime(DEMO_COMPLETE_HOLD_MS);
});
// … done state …
```

Query conventions (semantic only — no snapshots, no class assertions, no
pixel/screenshot comparisons, no real network):

- Demo panel: `screen.getByRole("region", { name: "Recorded demo" })`; scope
  panel-internal queries with `within(panel)`.
- Feed: `within(panel).getByRole("list", { name: "Demo event feed" })` and
  `getAllByRole("listitem")` — assert count and that item text contains the
  corresponding `trace[i].label` (read labels from the imported run; do not
  hard-code them except the two pinned labels).
- Progress: `getByRole("progressbar", { name: "Demo playback progress" })`,
  asserting `aria-valuenow` / `aria-valuemax` attributes.
- Run status: the brief form's `role="status"` element (existing pattern in
  `apps/web/app/workbench/page.test.tsx`), text `Running…` / `Completed`.
- Strategy radios: `getAllByRole("radio")` disabled checks (existing
  pattern).
- JSON tab: `user.click(screen.getByRole("tab", { name: "JSON" }))` after
  completion, then `screen.getByText(/run-demo-roofing-001/)`.
- Settings drawer: `screen.getByRole("dialog", { name: "API keys" })`.

Notes:

- For AC22, resolve the stubbed `fetch` with a JSON `Response` whose body is
  a valid failed `AgentRunResult` (see the `makeResult` helper pattern in
  the existing `page.test.tsx`); the assertion under test is only that the
  `Recorded demo` region unmounts when the live run starts.
- Data tests (AC5–AC10) are order-sensitive: derive expected `(type, node)`
  pairs from the §3.1.1 table as a literal fixture in the test file.
- Components under test are all sync-renderable in jsdom; do not render
  `app/layout.tsx` and do not use async server components in tests.
- Quality gates for the milestone: `turbo run lint check-types test` green
  workspace-wide, plus `turbo run build --filter=web`.
