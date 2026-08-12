# Milestone C — Provider configuration

Spec for the third workbench milestone: the Strategy selector (Quality |
Balanced | Fast | Custom) and the Primary / Fallback 1 / Fallback 2
provider+model routing chain, wired into the `AgentRunRequest` that
`POST /api/agent/run` already accepts.

This document is self-contained. The tester and developer read only this file
plus the current code. All paths are relative to the repo root.

---

## 1. Scope

Milestone C replaces the Milestone B placeholder configuration rail (the
three-option Strategy select plus the permanently disabled Provider/Model
"Auto" selects) with real provider configuration:

- A **Strategy selector** with four options: Quality, Balanced, Fast, Custom —
  rendered as a segmented control (an accessible radio group).
- A **Routing chain** group with three rows — Primary, Fallback 1,
  Fallback 2 — each a provider picker (openai, anthropic, google, xai,
  openrouter) paired with a model picker scoped to the chosen provider.
- Under a preset strategy (Quality/Balanced/Fast) the chain rows are visible
  but disabled, displaying that preset's chain. Choosing Custom enables all
  six pickers, seeded from the most recently selected preset.
- A **typed config module** (`apps/web/lib/provider-config.ts`) as the single
  source for provider options, per-provider model options, strategy options,
  preset chains, the UI selection type, and the pure mapping into
  `AgentRunRequest` fields (`strategy`, `providerOverride`, `modelOverride`).
- The Workbench run flow sends the selected configuration in the POST body.

### Contract note (design decision, read before implementing)

`@repo/contracts` is FROZEN. `AgentRunRequest` carries exactly one override
pair (`providerOverride` + `modelOverride`) and `ModelStrategy` is only
`"quality" | "balanced" | "fast"` — there is no `"custom"` strategy and no
fallback-list field. Therefore:

- **Custom is a UI mode, not a contract value.** A Custom run sends
  `strategy: "balanced"` (the declared base strategy for custom runs,
  exported as `CUSTOM_BASE_STRATEGY`) plus the **Primary** row as
  `providerOverride`/`modelOverride`.
- **Fallback rows do not cross the boundary in v0.1.** They are honest UI:
  under presets they display the chain the strategy resolves to; under Custom
  they are editable and preview the intended chain. The UI says so explicitly
  (see the pinned `chainCustomHint` copy). Do not invent a parallel request
  shape to smuggle them through.

### Out of scope (belongs to other milestones)

- **BYOK settings drawer, key inputs, `AgentRunRequest.credentials`** —
  Milestone D. No credential UI or state anywhere in this milestone.
- **Demo mode, recorded runs, `packages/demo-data` content** — Milestone E.
- **Graph tab rendering** — Milestone F. Tab empty states stay as they are.
- **Trace tab rendering** — Milestone G.
- **Evals tab rendering** — Milestone H.
- **README/docs rewrites** — Milestone I.
- **Any change to `packages/contracts`** (frozen, runtime lane) or to
  `packages/model-registry`, `packages/mastra-runtime`, `packages/evals`,
  `.github/workflows`.
- **Any change to `/api/agent/run`, `apps/web/lib/runtime/*`,
  `apps/web/lib/run-machine.ts`, `apps/web/lib/run-client.ts`,
  `apps/web/lib/schemas.ts`, `apps/web/lib/api-error.ts`** — the boundary
  already validates `providerOverride`/`modelOverride` via
  `agentRunRequestSchema`; nothing server-side needs to move.
- The landing page, header, brief form, status pill behavior, tab strip, and
  JSON tab from Milestones A/B are untouched except where §3.7 explicitly
  supersedes Milestone B assertions.
- No new third-party dependencies. No persistence of any selection.

---

## 2. File inventory

### Create

| File | Role |
| --- | --- |
| `packages/ai/src/components/segmented-control.tsx` | Reusable presentational segmented control: a `role="radiogroup"` wrapping visually hidden native radio inputs. Generic over the option value string type. No app knowledge. |
| `apps/web/lib/provider-config.ts` | Typed config module, single source: `PROVIDERS`, `MODELS`, `STRATEGY_OPTIONS`, `STRATEGY_PRESETS`, `CHAIN_SLOTS`, `CUSTOM_BASE_STRATEGY`, the `StrategySelection` union, and the pure functions `initialStrategySelection`, `defaultModelFor`, `selectStrategyOption`, `setSlotProvider`, `setSlotModel`, `resolveChain`, `toRunConfig`. Pure data + pure functions; no React, no IO, no Effect. |
| `apps/web/components/workbench/routing-chain-fields.tsx` | App-side composition: the `Routing chain` fieldset with the three slot rows (provider + model `NativeSelect` pairs) and the mode-dependent hint line. Client component. |

### Modify

| File | Change |
| --- | --- |
| `apps/web/lib/workbench-content.ts` | Replace the `configuration` copy block (new keys below); delete the `strategies` array and the `StrategyOption` interface (strategy options now live in `provider-config.ts`). Everything else (scenario, brief, status, errors, tabs, metadata) unchanged. |
| `apps/web/components/workbench/config-panel.tsx` | Replace the Strategy `NativeSelect` with `SegmentedControl`; replace the disabled Provider/Model placeholder selects with `RoutingChainFields`. Keeps the `aside` landmark named `Configuration`, the level-2 heading, and the Scenario select exactly as they are. Rail widens from `lg:w-72` to `lg:w-80`. |
| `apps/web/components/workbench/workbench.tsx` | Replace `useState<ModelStrategy>` with `useState<StrategySelection>(initialStrategySelection)`; build the request as `{ brief, ...toRunConfig(selection) }`; pass selection + change handlers to `ConfigPanel`. |

### Component placement rationale

- `SegmentedControl` → **`packages/ai`**: generic, presentational, reusable
  (strategy picker today; any small enum picker later). Imported as
  `@repo/ai/components/segmented-control`.
- `RoutingChainFields`, `ConfigPanel`, `Workbench` → **`apps/web`**: they
  compose app copy, app config, and app state — not reusable primitives.
- `provider-config.ts` → **`apps/web/lib`**: it is workbench configuration
  (options + selection logic), not presentation. It references
  `ProviderId`/`ModelStrategy`/`AgentRunRequest` from `@repo/contracts` and
  nothing else.

No test files are listed here; §6 covers them (tester-owned).

---

## 3. Behavior

### 3.1 `apps/web/lib/provider-config.ts` — exact data

The module header comment should state it is the single source for provider
configuration and that the model lists are a curated demo catalog (the runtime
lane owns real routing).

Types (shapes are normative; doc comments at the developer's discretion):

```ts
import type { AgentRunRequest, ModelStrategy, ProviderId } from "@repo/contracts";

export interface ProviderOption {
  readonly id: ProviderId;
  readonly label: string;
}

export interface ModelOption {
  readonly id: string;
  readonly label: string;
}

/** A strategy radio option: the three contract presets plus the UI-only Custom mode. */
export type StrategyOptionId = ModelStrategy | "custom";

export interface StrategyOption {
  readonly id: StrategyOptionId;
  readonly label: string;
}

export type ChainSlotId = "primary" | "fallback1" | "fallback2";

export interface ChainSlot {
  readonly id: ChainSlotId;
  /** Visible row label. */
  readonly label: string;
  /** Accessible name for the row's provider select. */
  readonly providerSelectLabel: string;
  /** Accessible name for the row's model select. */
  readonly modelSelectLabel: string;
}

export interface ProviderModelRef {
  readonly provider: ProviderId;
  readonly model: string;
}

export type RoutingChain = Readonly<Record<ChainSlotId, ProviderModelRef>>;

export type StrategySelection =
  | { readonly mode: "preset"; readonly strategy: ModelStrategy }
  | { readonly mode: "custom"; readonly chain: RoutingChain };

export type RunConfig = Pick<
  AgentRunRequest,
  "strategy" | "providerOverride" | "modelOverride"
>;
```

Exact constant values (ids and labels are pinned; tests assert them verbatim):

```ts
export const PROVIDERS: ReadonlyArray<ProviderOption> = [
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
  { id: "google", label: "Google" },
  { id: "xai", label: "xAI" },
  { id: "openrouter", label: "OpenRouter" },
];

export const MODELS: Readonly<Record<ProviderId, ReadonlyArray<ModelOption>>> = {
  openai: [
    { id: "gpt-5.1", label: "GPT-5.1" },
    { id: "gpt-5.1-mini", label: "GPT-5.1 Mini" },
    { id: "gpt-4.1", label: "GPT-4.1" },
  ],
  anthropic: [
    { id: "claude-opus-4-5", label: "Claude Opus 4.5" },
    { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5" },
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5" },
  ],
  google: [
    { id: "gemini-3-pro", label: "Gemini 3 Pro" },
    { id: "gemini-3-flash", label: "Gemini 3 Flash" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  ],
  xai: [
    { id: "grok-4", label: "Grok 4" },
    { id: "grok-4-fast", label: "Grok 4 Fast" },
    { id: "grok-3-mini", label: "Grok 3 Mini" },
  ],
  openrouter: [
    { id: "anthropic/claude-sonnet-4.5", label: "Claude Sonnet 4.5 (OpenRouter)" },
    { id: "openai/gpt-5.1", label: "GPT-5.1 (OpenRouter)" },
    { id: "meta-llama/llama-4-maverick", label: "Llama 4 Maverick" },
  ],
};

export const STRATEGY_OPTIONS: ReadonlyArray<StrategyOption> = [
  { id: "quality", label: "Quality" },
  { id: "balanced", label: "Balanced" },
  { id: "fast", label: "Fast" },
  { id: "custom", label: "Custom" },
];

export const STRATEGY_PRESETS: Readonly<Record<ModelStrategy, RoutingChain>> = {
  quality: {
    primary:   { provider: "anthropic", model: "claude-opus-4-5" },
    fallback1: { provider: "openai", model: "gpt-5.1" },
    fallback2: { provider: "google", model: "gemini-3-pro" },
  },
  balanced: {
    primary:   { provider: "anthropic", model: "claude-sonnet-4-5" },
    fallback1: { provider: "openai", model: "gpt-5.1-mini" },
    fallback2: { provider: "google", model: "gemini-3-flash" },
  },
  fast: {
    primary:   { provider: "google", model: "gemini-3-flash" },
    fallback1: { provider: "anthropic", model: "claude-haiku-4-5" },
    fallback2: { provider: "xai", model: "grok-4-fast" },
  },
};

export const CHAIN_SLOTS: ReadonlyArray<ChainSlot> = [
  {
    id: "primary",
    label: "Primary",
    providerSelectLabel: "Primary provider",
    modelSelectLabel: "Primary model",
  },
  {
    id: "fallback1",
    label: "Fallback 1",
    providerSelectLabel: "Fallback 1 provider",
    modelSelectLabel: "Fallback 1 model",
  },
  {
    id: "fallback2",
    label: "Fallback 2",
    providerSelectLabel: "Fallback 2 provider",
    modelSelectLabel: "Fallback 2 model",
  },
];

/** Base ModelStrategy sent with a Custom run (the contract has no "custom"). */
export const CUSTOM_BASE_STRATEGY: ModelStrategy = "balanced";

export const initialStrategySelection: StrategySelection = {
  mode: "preset",
  strategy: "balanced",
};
```

Pure functions (exact required semantics):

- `defaultModelFor(provider: ProviderId): string` — the id of the **first**
  entry in `MODELS[provider]`.
- `selectStrategyOption(selection: StrategySelection, option: StrategyOptionId): StrategySelection`
  - `option` is `"quality" | "balanced" | "fast"` → returns
    `{ mode: "preset", strategy: option }` regardless of current state.
  - `option` is `"custom"` and `selection.mode === "preset"` → returns
    `{ mode: "custom", chain: STRATEGY_PRESETS[selection.strategy] }` (the
    chain is **seeded from the preset that was active when Custom was
    chosen**).
  - `option` is `"custom"` and `selection.mode === "custom"` → returns
    `selection` unchanged (no-op).
- `setSlotProvider(selection: StrategySelection, slot: ChainSlotId, provider: ProviderId): StrategySelection`
  - When `selection.mode === "custom"`: returns a new custom selection where
    that slot becomes `{ provider, model: defaultModelFor(provider) }` (the
    model **resets to the provider's default**). Other slots untouched.
  - When `selection.mode === "preset"`: returns `selection` unchanged (total
    function; presets are immutable).
- `setSlotModel(selection: StrategySelection, slot: ChainSlotId, model: string): StrategySelection`
  - Custom mode: returns a new custom selection with that slot's `model`
    replaced (provider untouched). Preset mode: unchanged.
- `resolveChain(selection: StrategySelection): RoutingChain` — preset →
  `STRATEGY_PRESETS[selection.strategy]`; custom → `selection.chain`. The UI
  renders the six select values from this single function in both modes.
- `toRunConfig(selection: StrategySelection): RunConfig`
  - Preset → `{ strategy: selection.strategy }` with **no**
    `providerOverride`/`modelOverride` properties (or set to `undefined`;
    either way they must not appear in the serialized JSON body).
  - Custom → `{ strategy: CUSTOM_BASE_STRATEGY, providerOverride:
    selection.chain.primary.provider, modelOverride:
    selection.chain.primary.model }`.

All data is immutable (`readonly`/`ReadonlyArray`); no function mutates its
input.

### 3.2 `apps/web/lib/workbench-content.ts` — copy changes

Replace the `configuration` block with exactly:

```ts
configuration: {
  heading: "Configuration",
  scenarioLabel: "Scenario",
  strategyLabel: "Strategy",
  routingHeading: "Routing chain",
  chainPresetHint: "Chain set by the selected strategy. Choose Custom to edit.",
  chainCustomHint:
    "Primary is sent as the run override; fallbacks preview the intended chain. The v0.1 contract carries a single override.",
},
```

Removed keys: `providerLabel`, `modelLabel`, `autoOptionLabel`,
`overridesHint`. Removed top-level member: `strategies` (and the
`StrategyOption` interface in this file — a differently-shaped `StrategyOption`
now lives in `provider-config.ts`). Update the `WorkbenchContent` interface to
match. **No other copy in this module changes** — scenario id/name/brief,
brief block, status labels, errors, tabs, metadata, wordmark, page title, and
repo URL all stay byte-identical to their Milestone B values.

### 3.3 `SegmentedControl` (`packages/ai/src/components/segmented-control.tsx`)

Reusable presentational primitive. Required API:

```tsx
export interface SegmentedControlOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export function SegmentedControl<T extends string>(props: {
  /** Accessible name for the radiogroup. */
  label: string;
  /** Shared native radio `name` attribute. */
  name: string;
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<SegmentedControlOption<T>>;
  disabled?: boolean;
  className?: string;
}): React.JSX.Element;
```

Implementation requirements:

- Outer element: `role="radiogroup"` with `aria-label={label}` and
  `data-slot="segmented-control"`.
- One `<label>` per option wrapping a visually hidden native
  `<input type="radio">` (`className="sr-only"`, shared `name`, `value`,
  `checked={value === option.value}`, `onChange` → `onValueChange(option.value)`,
  `disabled` when the control is disabled) followed by the visible label text.
  Native radios give correct semantics and jsdom testability with zero JS
  wiring; label-wrapping provides each radio's accessible name.
- Checked styling via the `has-[:checked]:` variant on the label (see §4).
  No state duplication in DOM classes is required by tests — tests assert
  roles, names, checked state, and disabled state only.
- Client component (`"use client"` — it takes handlers).
- Uses only existing deps (`cn` from `@repo/ai/lib/utils`).

### 3.4 Configuration rail composition

`ConfigPanel` keeps its Milestone B skeleton — an `<aside>` with
`aria-label={configuration.heading}` and the visible level-2 heading
"Configuration" — and now receives:

```ts
export interface ConfigPanelProps {
  selection: StrategySelection;
  onSelectionChange: (selection: StrategySelection) => void;
  disabled: boolean; // true while a run is in flight
}
```

Content, top to bottom:

1. **Scenario** — unchanged from Milestone B: `Label` + `NativeSelect`
   (`id="workbench-scenario"`), enabled, single option
   "Agency Solution Architect" with value `agency-solution-architect`.
2. **Strategy** — a `Label`-styled caption (plain text, not a `<label for>`;
   the radiogroup carries its own aria-label) reading `Strategy`, then
   `SegmentedControl` with `label={configuration.strategyLabel}`,
   `name="workbench-strategy"`, `options={STRATEGY_OPTIONS}` (mapped to
   value/label), `value` derived from the selection
   (`selection.mode === "custom" ? "custom" : selection.strategy`), and
   `onValueChange={(option) => onSelectionChange(selectStrategyOption(selection, option))}`.
   Disabled while running.
3. **Routing chain** — `RoutingChainFields` (below).

`RoutingChainFields` props:

```ts
export interface RoutingChainFieldsProps {
  selection: StrategySelection;
  onSelectionChange: (selection: StrategySelection) => void;
  disabled: boolean;
}
```

Rendering requirements:

- A `<fieldset>` whose `<legend>` reads `Routing chain`
  (`configuration.routingHeading`) — queryable as
  `getByRole("group", { name: "Routing chain" })`.
- Inside, one row per `CHAIN_SLOTS` entry, in order. Each row shows the
  visible slot label (`Primary`, `Fallback 1`, `Fallback 2`) and two
  full-width `NativeSelect`s stacked vertically:
  - **Provider select**: `aria-label={slot.providerSelectLabel}`; options are
    all five `PROVIDERS` (option value = provider id, text = provider label);
    value = `resolveChain(selection)[slot.id].provider`.
  - **Model select**: `aria-label={slot.modelSelectLabel}`; options are
    exactly `MODELS[<that row's current provider>]` (option value = model id,
    text = model label); value = `resolveChain(selection)[slot.id].model`.
- All six selects are disabled when `selection.mode === "preset"` **or**
  `disabled` is true; enabled only in custom mode while not running.
- Change handlers call `setSlotProvider` / `setSlotModel` and pass the result
  to `onSelectionChange`.
- Below the rows, one hint paragraph: `chainPresetHint` in preset mode,
  `chainCustomHint` in custom mode (never both).

### 3.5 Workbench state and data flow

`Workbench` (client component) replaces its `strategy` state:

```ts
const [selection, setSelection] = useState<StrategySelection>(
  initialStrategySelection,
);
```

Run submission builds the request from the config module — this is the only
place the selection touches the contract:

```ts
const request: AgentRunRequest = { brief, ...toRunConfig(selection) };
```

The rest of the run flow is untouched: `executeRun` posts to
`/api/agent/run`, the response is validated by `agentRunResultSchema`
(`apps/web/lib/schemas.ts`), and `runReducer` drives
idle → running → completed/failed/approval. The server already decodes the
body with `agentRunRequestSchema`, which accepts `providerOverride`
(`providerIdSchema`) and `modelOverride` (string) — no server change.

Resulting POST bodies (exact JSON, given brief `B`):

- Preset Fast selected: `{"brief": B, "strategy": "fast"}` — no override keys.
- Custom selected, primary changed to xAI / Grok 4 Fast:
  `{"brief": B, "strategy": "balanced", "providerOverride": "xai", "modelOverride": "grok-4-fast"}`.

### 3.6 Interaction walkthrough (states)

| State | Strategy control | Six chain selects | Hint |
| --- | --- | --- | --- |
| Initial load | Balanced checked | disabled, showing the balanced preset chain | `chainPresetHint` |
| Click Quality | Quality checked | disabled, values switch to the quality chain | `chainPresetHint` |
| Click Custom (after Quality) | Custom checked | enabled, seeded with the quality chain | `chainCustomHint` |
| Edit Primary provider → OpenAI | Custom checked | Primary model resets to `gpt-5.1` and lists only OpenAI models | `chainCustomHint` |
| Click Fast (leaving Custom) | Fast checked | disabled, fast preset chain (custom edits discarded by design — re-entering Custom re-seeds from Fast) | `chainPresetHint` |
| Run in flight | all four radios disabled | disabled (regardless of mode) | unchanged |
| Run resolved | radios re-enabled | re-enabled iff custom mode | unchanged |

Whitespace/empty-brief gating, the status pill, the failure alert, and the
tabs behave exactly as in Milestone B.

### 3.7 Supersedes (Milestone B assertions that must change)

Milestone C intentionally invalidates these existing test assertions; the
tester updates them (test files only) so the whole suite is green when the
developer finishes:

- `apps/web/lib/workbench-content.test.ts`
  - The "AC1: configuration copy" block: pins the new six-key `configuration`
    object of §3.2 and asserts the removed keys/`strategies` member are gone.
  - The "AC1: strategies" block: delete (strategy options are pinned against
    `provider-config.ts` instead — §6).
- `apps/web/app/workbench/page.test.tsx`
  - The "AC4: configuration rail" describe: the Strategy combobox assertions
    are replaced by the radiogroup criteria (AC8 below); the disabled
    Provider/Model "Auto" select assertions are replaced by the routing-chain
    criteria (AC9–AC11); the `overridesHint` assertion is replaced by the
    hint criteria.
  - The "AC10: submitting a run" test currently selects strategy via
    `selectOptions` on a combobox; it becomes a radio click (payload
    expectations per AC12–AC13 below).
  - Everything else in that file (header, brief, tabs, statuses, JSON tab,
    alerts) must keep passing unmodified.

No other existing test file is affected.

---

## 4. Design direction

References reviewed (21st.dev): the ddoemonn *Segmented Control* (radio-group
segmented control with a quiet inset track and a raised active segment), the
dqnamo *Model Selector Prompt* (dense model metadata, provider-first pairing,
muted secondary text), and the senommu Cursor-style *AI Model Select* (compact
control cluster, small-caps section labels, hairline separation). Distilled
into this codebase's shadcn new-york / Tailwind v4 token idiom — tokens only,
no external assets, fonts, images, or CDNs; both themes must work via the
existing tokens in `packages/ai/src/styles/globals.css`.

- **Rail**: widen to `lg:w-80` (`w-full` stacked above `lg`), keep
  `border-b lg:border-b-0 lg:border-r border-border`, padding `p-4 lg:p-5`.
  Groups separated by `space-y-6`; the existing rail heading style stays
  (`text-xs font-semibold tracking-wider uppercase text-muted-foreground`).
- **Field captions** (Scenario, Strategy, slot labels): `text-xs font-medium`;
  slot labels may drop to `text-xs font-medium text-muted-foreground` to sit
  one level below the group legend.
- **Segmented control**: single-row inset track —
  `grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/40 p-1`.
  Segments are the wrapping labels:
  `cursor-pointer rounded-md px-1 py-1.5 text-center text-xs font-medium
  text-muted-foreground transition-colors select-none`. Checked state via
  `has-[:checked]:bg-background has-[:checked]:text-foreground
  has-[:checked]:shadow-xs`; keyboard focus via
  `has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50
  has-[:focus-visible]:border-ring`; disabled group gets `opacity-50` and
  `cursor-not-allowed` on segments. Four labels fit one row at `text-xs`
  inside the `lg:w-80` rail; do not truncate or wrap.
- **Routing chain**: `<fieldset>` with the legend styled like a field caption
  (`text-xs font-medium`). Each slot row: slot label line, then the two
  selects stacked with `space-y-1.5`; rows separated by `space-y-3` (a
  hairline `border-t border-border/60 pt-3` between rows is acceptable for
  rhythm). Selects reuse `NativeSelect` at `h-8 w-full text-sm` exactly like
  the Milestone B rail — no new select styling. Stacked (not side-by-side)
  so model labels like "Claude Sonnet 4.5 (OpenRouter)" never truncate in the
  narrow rail.
- **Hints**: `text-xs text-muted-foreground leading-relaxed`, one paragraph,
  directly under the fieldset content.
- **Tone**: dense, technical, quiet. No cards, no gradients, no icons beyond
  the existing `NativeSelect` chevron, no color beyond the semantic tokens
  already in use (`border-border`, `bg-muted`, `text-muted-foreground`,
  `bg-background`, `ring-ring`). Disabled selects rely on the built-in
  `disabled:opacity-50` from `NativeSelect`.

---

## 5. Acceptance criteria

Each criterion is verifiable in jsdom with Vitest + Testing Library using
semantic queries (`getByRole` with accessible names, `toHaveValue`,
`toBeChecked`, `toBeDisabled`, `toBeVisible`, text queries). No browser,
network, screenshots, or pixel assertions. "The page" means
`render(<WorkbenchPage />)` from `@/app/workbench/page`.

**AC1 — Provider catalog.** `PROVIDERS` from `@/lib/provider-config` contains
exactly five entries in order `openai, anthropic, google, xai, openrouter`
with labels `OpenAI, Anthropic, Google, xAI, OpenRouter`; `MODELS` has the
exact per-provider id/label lists of §3.1, model ids are unique within each
provider, and every provider in `PROVIDERS` has at least two models.

**AC2 — Strategy options and presets.** `STRATEGY_OPTIONS` is exactly
`quality/Quality, balanced/Balanced, fast/Fast, custom/Custom` in that order.
`STRATEGY_PRESETS` has the three chains of §3.1, and every chain entry's
`provider` exists in `PROVIDERS` and its `model` id exists in
`MODELS[provider]` (config integrity, checked programmatically for all three
presets and all three slots). `CUSTOM_BASE_STRATEGY` equals `"balanced"`, and
`initialStrategySelection` equals `{ mode: "preset", strategy: "balanced" }`.

**AC3 — Selection transitions.** `selectStrategyOption`: preset→preset and
custom→preset return the target preset; preset→custom returns custom mode
with `chain` deep-equal to that preset's chain; custom→custom returns the
input unchanged (same reference or deep-equal with edits preserved).
`setSlotProvider` in custom mode replaces the slot with
`{ provider, model: defaultModelFor(provider) }` leaving other slots
untouched; `setSlotModel` replaces only that slot's model; both return the
input unchanged in preset mode; no function mutates its input
(original object deep-equal to a pre-call snapshot).

**AC4 — Run-config mapping.** `toRunConfig` on each preset selection yields
`{ strategy }` whose JSON serialization contains no `providerOverride` or
`modelOverride` keys; on a custom selection it yields
`{ strategy: "balanced", providerOverride, modelOverride }` matching the
primary slot. For both shapes, `{ brief: "x", ...toRunConfig(selection) }`
parses successfully with `agentRunRequestSchema` from `@/lib/schemas`.

**AC5 — Content module.** `workbenchContent.configuration` equals the exact
six-key object of §3.2; `workbenchContent` has no `strategies` member and
`configuration` has no `providerLabel`, `modelLabel`, `autoOptionLabel`, or
`overridesHint` keys. All previously pinned non-configuration copy
(scenario, brief, status, errors, tabs, metadata, wordmark, pageTitle,
repoUrl) is unchanged.

**AC6 — SegmentedControl semantics.** Rendered with a label, name, four
options, a value, and a spy handler, `SegmentedControl` (from
`@repo/ai/components/segmented-control`) exposes one `radiogroup` with that
accessible name containing exactly the given radios, in order, each named by
its option label; the radio matching `value` is checked and the others are
not; clicking an unchecked radio calls `onValueChange` once with that
option's value; with `disabled` set, every radio is disabled and clicking
calls nothing.

**AC7 — Scenario select regression.** On the page, the combobox named
`Scenario` inside the complementary landmark `Configuration` is enabled and
has exactly one option, `Agency Solution Architect`, selected with value
`agency-solution-architect` (unchanged from Milestone B).

**AC8 — Strategy radiogroup.** On the page, inside the `Configuration`
landmark there is a radiogroup named `Strategy` with exactly four radios
named `Quality`, `Balanced`, `Fast`, `Custom` in that order; `Balanced` is
checked on initial render; there is no combobox named `Strategy`.

**AC9 — Preset chain display.** On initial render, the group named
`Routing chain` contains exactly six comboboxes with accessible names
`Primary provider`, `Primary model`, `Fallback 1 provider`,
`Fallback 1 model`, `Fallback 2 provider`, `Fallback 2 model`; all six are
disabled; their values are the balanced chain
(`anthropic`/`claude-sonnet-4-5`, `openai`/`gpt-5.1-mini`,
`google`/`gemini-3-flash`); the text `Chain set by the selected strategy.
Choose Custom to edit.` is visible and the custom hint text is absent.
Clicking the `Quality` radio changes the six values to the quality chain
(`anthropic`/`claude-opus-4-5`, `openai`/`gpt-5.1`, `google`/`gemini-3-pro`)
while all six remain disabled.

**AC10 — Custom mode reveal.** After clicking `Fast` and then `Custom`, all
six chain comboboxes are enabled and their values equal the fast chain
(seeded from the preset active when Custom was chosen:
`google`/`gemini-3-flash`, `anthropic`/`claude-haiku-4-5`,
`xai`/`grok-4-fast`); the custom hint (`Primary is sent as the run override;
fallbacks preview the intended chain. The v0.1 contract carries a single
override.`) is visible and the preset hint is absent.

**AC11 — Custom editing.** In custom mode (entered from Balanced): the
`Primary provider` combobox lists exactly the five provider labels in order;
selecting `openai` resets `Primary model` to value `gpt-5.1` and its option
list to exactly `GPT-5.1`, `GPT-5.1 Mini`, `GPT-4.1`; the fallback rows'
values are unchanged by the primary edit; selecting `gpt-4.1` in
`Primary model` updates its value while `Primary provider` stays `openai`.

**AC12 — Preset run payload.** With a non-empty brief and the `Fast` radio
selected, clicking `Run System` calls the (stubbed) global `fetch` exactly
once with URL `/api/agent/run`, method `POST`, content-type
`application/json`, and a JSON body deep-equal to
`{ brief, strategy: "fast" }` — in particular the body has no
`providerOverride`/`modelOverride` keys.

**AC13 — Custom run payload.** With a non-empty brief, `Custom` selected
(entered from the initial Balanced preset), and `Primary provider` changed to
`xai` then `Primary model` changed to `grok-4-fast`, clicking `Run System`
posts a JSON body deep-equal to `{ brief, strategy: "balanced",
providerOverride: "xai", modelOverride: "grok-4-fast" }`.

**AC14 — In-flight lockout.** While a run is in flight (fetch stubbed with a
deferred promise), all four strategy radios and all six chain comboboxes are
disabled; after the response resolves, in custom mode, the radios and the six
comboboxes are enabled again. (After a preset-mode run the radios re-enable
while the chain selects stay disabled by mode.)

**AC15 — Shell regression.** With the new rail in place, the Milestone B
shell still holds on the same render: exactly one banner landmark with the
wordmark link to `/` and the level-1 heading `Workbench`; the brief textbox,
`Use example brief`, and `Run System` enablement behavior; the status region
showing `Idle` initially; the five tabs `Graph, Trace, Architecture, Evals,
JSON` with `Graph` selected. (Covered by the existing Milestone B suites
continuing to pass, minus the assertions superseded in §3.7.)

---

## 6. Test guidance

All test files match `**/*.{test,spec}.{ts,tsx}` and import
`describe/it/expect/vi` from `vitest` explicitly (no globals). App tests run
in jsdom via `apps/web/vitest.config.mts` (alias `@` → `apps/web`);
`packages/ai` tests run via its own `vitest.config.mts` (alias `@repo/ai` →
`packages/ai/src`, include pattern `src/**`). Every component under test is a
sync-renderable client component — no async server components on any tested
surface. Follow the existing convention of prefixing test names with their AC
number.

### Create

- **`apps/web/lib/provider-config.test.ts`** — AC1–AC4. Pure unit tests, no
  DOM. Import from `@/lib/provider-config` (everything in §3.1) and
  `agentRunRequestSchema` from `@/lib/schemas`; use contract types from
  `@repo/contracts` for fixtures where useful. Pin the catalog values
  verbatim (this file replaces the deleted `strategies` pinning as the copy
  anchor for strategy labels); loop over `STRATEGY_PRESETS` × slots for the
  integrity checks rather than hand-writing nine assertions.
- **`packages/ai/src/components/segmented-control.test.tsx`** — AC6. Import
  `SegmentedControl` from `@repo/ai/components/segmented-control`,
  `render/screen/within` from `@testing-library/react`, `userEvent` from
  `@testing-library/user-event`, and use a `vi.fn()` spy for `onValueChange`.
  Use neutral fixture options (e.g. quality/balanced/fast/custom) — this
  package must stay app-agnostic.

### Modify

- **`apps/web/lib/workbench-content.test.ts`** — AC5. Rewrite the
  configuration-copy block to pin the §3.2 object exactly (e.g.
  `expect(workbenchContent.configuration).toEqual({...})`, which also proves
  the old keys are gone) and assert
  `expect("strategies" in workbenchContent).toBe(false)`. Delete the
  strategies describe. Leave every other pin untouched.
- **`apps/web/app/workbench/page.test.tsx`** — AC7–AC15. Replace the old
  "AC4: configuration rail" describe with blocks for AC7–AC11; update the
  run-submission tests for AC12–AC14 (strategy is now chosen with
  `user.click(screen.getByRole("radio", { name: "Fast" }))`; chain edits use
  `user.selectOptions` on the comboboxes named in AC9). Reuse the existing
  helpers in that file (`stubFetchResolving`, `deferredResponse`,
  `makeResult`, the `afterEach` unstubbing) and keep importing pinned copy
  from `@/lib/workbench-content`; import chain values from
  `@/lib/provider-config` instead of duplicating model ids where a test needs
  them (the payload tests may hard-code the expected JSON bodies of AC12/AC13
  — those doubles are the point of the test). All other describes in the file
  stay as-is and must pass unchanged (AC15).

### Conventions and cautions

- Query selects by role `combobox` + accessible name; radios by role `radio`
  + name; the chain group via `getByRole("group", { name: "Routing chain" })`
  and scope with `within(...)`. Assert select values with `toHaveValue` and
  option lists via `within(select).getAllByRole("option")`.
- `userEvent.click` on an `sr-only` radio input works in jsdom; do not test
  arrow-key roving (jsdom does not implement native radio-group arrow
  navigation).
- For payload assertions parse `String(init.body)` with `JSON.parse` and use
  `toEqual` on the whole object — that is what proves absent override keys.
- Do not assert Tailwind class names, colors, or layout anywhere; semantics
  only.
- Quality gate for the milestone: `turbo run lint check-types test` green
  workspace-wide, plus `turbo run build --filter=web`.
