# Milestone I — README + docs

Spec for the documentation milestone: rewrite the root `README.md` as a
portfolio-grade front door, and add `docs/architecture.md` and
`docs/security.md` that describe the system exactly as it is built today.

This spec is self-contained. The tester and developer need only this file and
the current code.

---

## 1. Scope

In scope:

1. **Rewrite the root `README.md`** in the exact section order mandated by the
   execution plan: hero + screenshot, live demo link, what this demonstrates,
   architecture diagram, example workflow, evaluation results,
   multi-provider/fallback strategy, human-in-the-loop approach, project
   structure, running locally, security/BYOK, design decisions, roadmap.
   Installation ("Running locally") comes after the portfolio story.
2. **Create `docs/architecture.md`** — how the workbench actually works:
   package map, request lifecycle, workflow topology, contract boundary,
   client state. Written to match reality (the v0.1 runtime adapter is a stub;
   the recorded demo is the working execution path).
3. **Create `docs/security.md`** — the BYOK key lifecycle, what the
   application never does, trace/log hygiene, and explicit out-of-scope items.
4. **Create `docs/assets/workbench.svg`** — a hand-authored, fully
   self-contained SVG "screenshot" of the workbench (a faithful wireframe
   using the app's real copy and dark-theme palette). No external assets,
   fonts, images, or CDN references anywhere in it.

Everything is markdown/SVG plus the tests that verify it. **No application or
package source code changes.** No new dependencies.

### Out of scope (belongs to other milestones or lanes)

- The landing page, workbench shell, provider configuration, BYOK drawer,
  demo mode, graph, trace, and evals UI — Milestones A–H (already built; this
  milestone documents them, it does not change them).
- `packages/contracts` and `packages/contracts/README.md` — FROZEN, runtime
  lane. Never modified.
- `packages/model-registry`, `packages/mastra-runtime`, `packages/evals`,
  `.github/workflows` — runtime lane.
- Replacing the stub runtime adapter with the real Mastra runtime — runtime
  lane deliverable; the README may only reference it in the roadmap.
- `apps/docs` (the Turborepo template app) — not rewritten, not deleted here.
- `apps/web/README.md` — leftover `create-next-app` boilerplate; out of scope
  for this milestone (root README is the product story).
- Hosted deployment / a real live-demo URL, real browser screenshots, GIFs,
  or badge services (shields.io etc.).
- CONTRIBUTING, CHANGELOG, LICENSE, code of conduct, docs sites.
- `docs/decisions/*` and `docs/plan/*` — referenced, not modified.

---

## 2. File inventory

| File | Action | Role |
| --- | --- | --- |
| `README.md` (repo root) | rewrite | Portfolio front door. Section order fixed by §3.1. |
| `docs/architecture.md` | create | System documentation matching the code. §3.2. |
| `docs/security.md` | create | BYOK/security documentation matching the code. §3.3. |
| `docs/assets/workbench.svg` | create | Self-contained SVG screenshot embedded by the README hero. §4.3. |
| `apps/web/readme.test.ts` | create (tester) | Verifies README + SVG acceptance criteria (AC1–AC17). |
| `apps/web/docs.test.ts` | create (tester) | Verifies `docs/architecture.md` + `docs/security.md` criteria (AC18–AC22). |

**Components**: none. This milestone ships no React components, so nothing is
added to `packages/ai` (reusable presentational) or `apps/web` (composition).
The test files live in `apps/web` purely because that workspace already runs
Vitest with the right include pattern (`**/*.{test,spec}.{ts,tsx}`) and
already depends on `@repo/demo-data` and the content modules the tests
cross-check against.

Prose in the three documents must quote UI copy **verbatim from the existing
content modules** (single source of truth, never retyped variants):

- `apps/web/lib/workbench-content.ts` — workbench copy, notably
  `settings.persistenceNotice` and `settings.description`.
- `apps/web/lib/landing-content.ts` — title, tagline, supporting line, the
  nine capability names.
- `packages/demo-data/src/roofing-run.ts` (via `@repo/demo-data`) — the
  recorded run and `evalSummary` numbers.
- `apps/web/lib/runtime/stub-adapter.ts` — `RUNTIME_NOT_INTEGRATED_CODE`
  (`"runtime_not_integrated"`).

---

## 3. Behavior (content requirements)

Docs have no interactions or states; "behavior" here is: exact structure,
exact copy where it matters, and which `@repo/contracts` types are documented
where. All claims must match the code as it exists on this branch.

### 3.0 Reality notes — facts every document must respect

These are true today and the prose must not contradict them:

- The live execution path is a **typed stub**: `POST /api/agent/run` validates
  the body with `agentRunRequestSchema` (from `apps/web/lib/schemas.ts`), runs
  an Effect pipeline against the `RuntimeAdapter` interface, and the v0.1
  adapter returns a well-formed **failed** `AgentRunResult` with error code
  `runtime_not_integrated`. The README must say this plainly — a senior
  reviewer will run the app.
- The **recorded demo is the working path**: "Try Recorded Demo" replays
  `roofingDemoRun` (Peak Ridge Roofing) through the same graph / trace /
  architecture / evals / JSON surfaces with timed playback, no API key needed.
- There is **no hosted deployment**. The "Live demo" section must be honest
  about that and route the reader to the recorded demo + running locally.
- BYOK: keys live in React memory only, are cleared on reload, attach to
  `AgentRunRequest.credentials` at request time only, and are never persisted
  or logged. The exact UI copy is
  `workbenchContent.settings.persistenceNotice`:
  "API credentials are sent only with the execution request and are not
  persisted by the application."
- Workflow topology (fixed, non-editable): Intake → [AI Architect, Automation
  Architect, Integration Architect] in parallel → Synthesis → Approval Gate.
- The recorded trace contains one `model.fallback`: Anthropic
  `claude-opus-4-5` hits a 429 (`rate_limit`) on the automation architect and
  falls back to OpenAI `gpt-5.1`.
- Strategies: Quality | Balanced | Fast presets plus a UI-only Custom mode.
  The frozen contract has no "custom" strategy: a custom run is sent as the
  base strategy `"balanced"` plus a **single** `providerOverride` +
  `modelOverride` pair (the primary slot). Fallback rows in Custom mode are a
  preview of intent, not contract data.
- Recorded eval summary (`roofingDemoRun.evalSummary`): dataset
  `solution-architect-briefs-v1`, 12 cases, scores completeness 0.92,
  groundedness 0.88, structure 0.96, actionability 0.85, overall 0.90,
  baseline 0.86, two failures (`brief-007`, `brief-011`).
- A run that executes and fails is a valid **200** response carrying a failed
  `AgentRunResult`; non-2xx responses are reserved for boundary failures and
  are always an `ApiErrorEnvelope` (`{ error: { code, message, details? } }`).
- Client run lifecycle is a pure reducer (`apps/web/lib/run-machine.ts`) over
  the phases `idle → running → completed | approval | failed`.
- Tooling truth: pnpm only (pinned via `packageManager`), Turborepo tasks
  `lint`, `check-types`, `test`, `build`, `dev`; the web app runs on
  `http://localhost:3000`.

### 3.1 `README.md`

Document skeleton — the H1 and the twelve H2 headings, **exactly these
strings, exactly this order, each exactly once** (H3 subheadings are free):

```
# Production Agent Lab
## Live demo
## What this demonstrates
## Architecture
## Example workflow
## Evaluation results
## Multi-provider routing and fallback
## Human-in-the-loop
## Project structure
## Running locally
## Security and BYOK
## Design decisions
## Roadmap
```

Section-by-section requirements. Copy given in quotes is **exact**; the rest
is directional and the writer has latitude within the voice rules of §4.

**Hero (above "Live demo", no heading besides the H1).**

- First line of the file: `# Production Agent Lab`.
- Tagline on its own line, bold: `**Build. Observe. Evaluate.**`
- A short paragraph whose first sentence is exactly:
  "A production-oriented reference implementation for multi-agent AI
  systems." Follow with one or two sentences: a Next.js workbench that
  configures and runs a multi-agent solution-architect workflow, then makes
  every run inspectable — graph, trace, structured architecture, evals, raw
  JSON — across one frozen, typed contract.
- The screenshot, embedded with markdown image syntax and meaningful alt
  text, exactly this path:
  `![Production Agent Lab workbench — configuration panel, client brief, and run trace](docs/assets/workbench.svg)`
- No shield/badge images, no external images anywhere in the file.

**Live demo.** Honest and useful. Must contain the exact sentence:
"There is no hosted deployment yet." Then route the reader: run it locally
(link to the `#running-locally` anchor) and press "Try Recorded Demo" (quote
the button name exactly) — a full recorded run replays through every surface
with no API key required.

**What this demonstrates.** All nine capability names from
`landingContent.capabilities` must appear verbatim (e.g. as a table of
`name — description`, descriptions may be reworded or reused): Multi-agent
orchestration, Multi-provider routing, Model fallback, Structured outputs,
Tool execution, Human approval, Tracing, Automated evals, Regression testing.
State clearly which are live in v0.1 UI + recorded data and which arrive with
the runtime integration.

**Architecture.** A short orientation paragraph plus one `mermaid` flowchart
(GitHub renders ```mermaid fences natively; use default theme, no custom
colors so light/dark both work). The diagram must contain the six node
labels: `Intake`, `AI Architect`, `Automation Architect`,
`Integration Architect`, `Synthesis`, `Approval Gate` — showing the parallel
fan-out and the merge into Synthesis → Approval Gate. Mention that all
runtime-facing data crosses as `@repo/contracts` types and link to
`docs/architecture.md` for the full picture.

**Example workflow.** Walk the recorded Peak Ridge Roofing run as a
narrative: brief in → intake extracts a structured brief → three architects
fan out in parallel (overlapping timestamps in the trace) → the automation
architect's Anthropic call is rate limited (`429`) and a `model.fallback`
event records the switch to OpenAI → synthesis merges the plans → the
approval gate pauses for the owner → run completes after approval. Must
mention `model.fallback`, `429`, Anthropic, and OpenAI. Note that pressing
"Run System" against the live endpoint in v0.1 returns a structured
`runtime_not_integrated` failure by design (stub adapter), and the recorded
demo is the executable story.

**Evaluation results.** Present `roofingDemoRun.evalSummary` as a small
table, clearly framed as the recorded demo dataset (the word "recorded" must
appear in the README). Percentages are rendered as `Math.round(score * 100)`
followed by `%`:

| Metric | Score |
| --- | --- |
| Completeness | 92% |
| Groundedness | 88% |
| Structure | 96% |
| Actionability | 85% |

Plus: dataset name `solution-architect-briefs-v1`, 12 cases, overall `90%`
vs baseline `86%` (a +4-point delta), and the two failing cases listed with
their caseIds `brief-007` and `brief-011` and reasons (verbatim from the
data). One sentence on the mechanism: eval baselines and deltas exist to
catch quality regressions.

**Multi-provider routing and fallback.** Name all five providers (OpenAI,
Anthropic, Google, xAI, OpenRouter) and all four strategy options (Quality,
Balanced, Fast, Custom). Explain the preset chains (primary → fallback 1 →
fallback 2, defined in one config module, `apps/web/lib/provider-config.ts`)
and the contract truth: presets send `strategy` alone; Custom sends the base
strategy plus a single `providerOverride` + `modelOverride` pair. Both field
names must appear. Reference the recorded 429 → fallback sequence as the
observable behavior.

**Human-in-the-loop.** The workflow ends at an Approval Gate: the contract
models it as run status `approval_required` and trace event type
`approval.required`; the client state machine has a dedicated `approval`
phase; the recorded run completes only after the recorded human approved.
All three tokens — `approval_required`, `approval.required`, "Approval
Gate" — must appear.

**Project structure.** A fenced tree (language tag `text`) with one-line
annotations, at minimum these paths: `apps/web`, `apps/docs`, `packages/ai`,
`packages/contracts`, `packages/demo-data`, `packages/eslint-config`,
`packages/typescript-config`. The `packages/contracts` line must carry the
word "frozen" (e.g. "typed contract — frozen, owned by the runtime lane").
Note `apps/docs` is an untouched template placeholder.

**Running locally.** pnpm only — no npx/npm/yarn/bun anywhere in the README.
Requirements line (Node 20+; pnpm is pinned via the root `packageManager`
field, so `corepack enable` is sufficient), then a single `sh` fence
containing at least:

```sh
pnpm install
pnpm dev
```

State the app serves on `http://localhost:3000` and list the quality gates:
`pnpm lint`, `pnpm check-types`, `pnpm test` (Turborepo fans them out
workspace-wide). Mention no environment variables or database are needed —
API keys are entered in the UI (link ahead to Security and BYOK).

**Security and BYOK.** Must contain, verbatim, the UI's persistence notice:
"API credentials are sent only with the execution request and are not
persisted by the application." Also state: keys are held in browser memory
only and cleared on reload; they attach to `AgentRunRequest.credentials` at
request time only; nothing user-entered is persisted; no analytics. The
phrase "browser memory" must appear. Link to `docs/security.md`.

**Design decisions.** Short bullets, each traceable to code (see §3.2 for the
same claims documented at length): frozen types-only contract mirrored by Zod
schemas with `satisfies z.ZodType` so drift fails typecheck; Effect confined
to effectful boundaries (the API route) while the React tree stays idiomatic;
a pure reducer for the run lifecycle; copy in typed content modules shared by
components and tests; a recorded demo instead of a mocked backend; shared
presentational UI in `@repo/ai`. Link to the decision records directory
`docs/decisions/` (both existing records: `0001-contracts-shim.md`,
`0002-shared-ui-package-is-ai.md`).

**Roadmap.** Honest, short, unchecked task list. Must include integrating the
Mastra runtime behind the existing `RuntimeAdapter` interface (replacing the
`runtime_not_integrated` stub — the word "Mastra" must appear). Suggested
further items: streaming trace events during live runs, additional recorded
scenarios, evals wired into CI on the runtime lane.

**Links required somewhere in the README** (relative, so they work on
GitHub): `docs/architecture.md`, `docs/security.md`, `docs/decisions/`.
Repo/source links use `https://github.com/teddarling/production-agent-lab`.
**Forbidden residue**: the strings "Turborepo starter" and "create-turbo"
must be gone; no external image embeds; no `npx`, `npm` (except as the
substring of "pnpm"), `yarn`, or `bun` commands.

### 3.2 `docs/architecture.md`

H1: `# Architecture`. H2 headings, exactly these, exactly this order, each
exactly once:

```
## System overview
## Request lifecycle
## Workflow topology
## Contract boundary
## Client state
## Package map
## Testing strategy
```

Content requirements per section:

- **System overview** — one paragraph: a Turborepo monorepo; `apps/web` is
  the product; all runtime-facing data crosses one frozen, types-only
  contract (`@repo/contracts`); the UI lane and runtime lane meet only at
  that boundary. A `mermaid` flowchart of package dependencies
  (`apps/web` → `@repo/ai`, `@repo/contracts`, `@repo/demo-data`;
  `@repo/demo-data` → `@repo/contracts`).
- **Request lifecycle** — a `mermaid` sequence diagram plus prose covering:
  Workbench builds an `AgentRunRequest` (brief + strategy/overrides +
  optional credentials) → `POST /api/agent/run` → body parsed and validated
  with `agentRunRequestSchema` → Effect pipeline (`runAgent`) invokes the
  `RuntimeAdapter` → typed `AgentRunResult` back to the client. Must state
  the status-code semantics: an executed-but-failed run is a 200 carrying a
  failed `AgentRunResult`; non-2xx is a boundary failure carrying an
  `ApiErrorEnvelope`. Must state that the v0.1 adapter is a stub returning
  the structured `runtime_not_integrated` failure and that the interface is
  the seam where the Mastra runtime lands.
- **Workflow topology** — the fixed graph (Intake → three architects in
  parallel → Synthesis → Approval Gate), node states derived purely from
  `TraceEvent[]`, per-node durations from completion events, and the recorded
  `model.fallback` sequence as the example.
- **Contract boundary** — enumerate the contract types and where each is
  used: `AgentRunRequest` (client → route), `AgentRunResult` +
  `SolutionArchitecture` + `UsageSummary` + `TraceEvent` (route → client,
  rendered in the tabs), `EvalSummary` (evals tab), `ProviderCredentials`
  (BYOK drawer → request). Explain that `packages/contracts` is types-only by
  design and runtime validation lives in `apps/web/lib/schemas.ts`, where
  every schema is declared `satisfies z.ZodType<ContractType>` so any drift
  from the frozen shapes fails typecheck. All eight type names, the literal
  path `apps/web/lib/schemas.ts`, and the literal text `satisfies z.ZodType`
  must appear.
- **Client state** — the pure run reducer and its five phases (`idle`,
  `running`, `completed`, `approval`, `failed`); the five result tabs
  (Graph, Trace, Architecture, Evals, JSON); demo playback as a timed replay
  of the recorded trace feeding the same surfaces; credentials kept in React
  state and shaped into the contract only at request time.
- **Package map** — a table of workspace packages (`apps/web`, `apps/docs`,
  `packages/ai`, `packages/contracts`, `packages/demo-data`,
  `packages/eslint-config`, `packages/typescript-config`) with a one-line
  responsibility each; contracts marked frozen/runtime-lane-owned.
- **Testing strategy** — Vitest + Testing Library in jsdom, semantic queries;
  pure logic (reducers, view models, config mapping) tested without the DOM;
  copy lives in typed content modules so components, docs, and tests assert
  the same strings; `turbo run lint check-types test` as the gate.

At least **two** ```mermaid fences overall (default theme, no custom
colors). Must link to `security.md` (relative — same directory). Voice rules
of §4 apply.

### 3.3 `docs/security.md`

H1: `# Security`. H2 headings, exactly these, exactly this order, each
exactly once:

```
## Scope and threat model
## Key lifecycle
## What the application never does
## Trace and log hygiene
## Error handling
## Out of scope
## Reporting
```

Content requirements:

- **Scope and threat model** — v0.1 is a reference implementation intended to
  run locally; there is no authentication, no user accounts, and no server-side
  secret storage, so the security story is deliberately narrow: handle
  user-supplied provider API keys (BYOK) without ever persisting or leaking
  them.
- **Key lifecycle** — the full path, matching the code: keys are typed into
  the settings drawer → held in React component state (browser memory) only →
  trimmed, blank entries dropped, and shaped into the contract's
  `ProviderCredentials` at the moment a run is submitted → sent once in the
  `AgentRunRequest.credentials` field of the POST body → cleared on page
  reload by design. Quote both UI strings verbatim:
  "Bring your own key. Keys are held in browser memory only and are cleared
  when the page reloads." and "API credentials are sent only with the
  execution request and are not persisted by the application."
- **What the application never does** — bullets, each true of the code: no
  database; no cookies; no `localStorage` or `sessionStorage`; no analytics;
  keys never logged, echoed in responses, or written to disk; nothing
  user-entered is persisted in v0.1. The literal tokens `localStorage` and
  `cookies` must appear.
- **Trace and log hygiene** — the contract documents that `TraceEvent.data`
  must never contain credentials; the stub adapter neither reads nor echoes
  the brief or credentials; server-side logging of keys is prohibited. The
  token `TraceEvent` must appear.
- **Error handling** — boundary failures return a typed `ApiErrorEnvelope`
  with a machine-readable `code` and a human-readable `message`; error
  messages never include request contents or credentials.
- **Out of scope** — explicit: no rate limiting, no authentication/authorization,
  no CSP/security-header hardening, no key encryption at rest (there is no
  "at rest"), provider-side key handling is the provider's domain. Honest
  framing beats implied guarantees.
- **Reporting** — route issues to
  `https://github.com/teddarling/production-agent-lab/issues`.

Must link to `architecture.md` (relative — same directory).

---

## 4. Design direction

References reviewed (21st.dev catalog): the **Agent Elements "Markdown"**
renderer (disciplined GFM: real heading hierarchy, tables, fenced code with
language tags, safe links), the **"Minimalist Hero"** pattern (monochrome,
one large statement, a single supporting line, zero ornament), and the dense
engineering-table idiom of **"GitHub Inline Diff" / contributors-table**
components (compact rows, monospace identifiers, status chips). Distilled
below concretely — no external asset from any reference is used.

### 4.1 Voice and typography (all three documents)

GitHub renders these documents, so "design" is structure and restraint:

- **Hierarchy**: one H1 per file; H2 for the mandated sections; H3 sparingly
  inside them. Headings are sentence case except product/proper nouns.
- **Density**: paragraphs of at most ~4 lines; prefer tables and lists over
  prose walls. Every claim traceable to a file in the repo — when naming a
  mechanism, name the path (e.g. `apps/web/lib/run-machine.ts`).
- **Monospace as accent**: identifiers, types, event names, statuses, field
  names, and paths always in backticks (`AgentRunResult`, `model.fallback`,
  `approval_required`). This is the docs-world equivalent of the app's
  `font-mono` accent on a neutral palette.
- **Tone**: technical, first person avoided, no marketing superlatives
  ("blazingly", "beautiful", "powerful" are banned). Honesty is a feature:
  the stub runtime and missing deployment are stated, not hidden.
- **Callouts**: GitHub alert syntax (`> [!NOTE]`, `> [!IMPORTANT]`) at most
  once or twice per document — reserve for the stub-runtime honesty note and
  the BYOK notice.
- **Diagrams**: ```mermaid fences with the default theme and no hardcoded
  colors, so GitHub's light and dark themes both render legibly.
- **No external anything**: no badge services, no CDN images, no hotlinked
  assets. The only image in any document is the local
  `docs/assets/workbench.svg`.

### 4.2 Section rhythm for the README

Modeled on the minimalist-hero reference: the reader gets identity (H1 +
bold tagline + one paragraph), proof (screenshot), then a strict
portfolio-story order where every section earns the next — capabilities →
architecture → a concrete run → measured quality → reliability mechanics →
governance — before any installation text. Tables carry the data-dense
sections (capabilities, eval scores, package map); fences carry commands and
the project tree; the diagram carries topology. No section exceeds roughly
one screen of rendered markdown.

### 4.3 `docs/assets/workbench.svg`

A hand-drawn wireframe screenshot of the workbench, honest about being an
illustration but faithful to the real UI's layout and copy. Because GitHub
strips styling from README HTML, the SVG paints its own background so it
reads identically on light and dark GitHub themes.

- **Canvas**: `viewBox="0 0 1200 760"`, `width="1200" height="760"`,
  `role="img"`, and a `<title>` element (first child) reading
  "Production Agent Lab workbench". Root background rect `#0a0a0a` with a
  `1` px `#262626` stroke and `rx="12"` — mirroring the app's dark tokens
  (`--background`, `--border`, `--radius-lg`) as flat hex equivalents of the
  neutral oklch ramp.
- **Palette** (dark-theme token equivalents, monochrome plus two status
  hues): background `#0a0a0a`; panel/card `#141414`; borders `#262626`;
  foreground text `#fafafa`; muted text `#a3a3a3`; primary button fill
  `#fafafa` with `#0a0a0a` text; success dot `#22c55e`; approval/fallback
  amber `#f59e0b`. Nothing else.
- **Type**: `<text>` elements only, `font-family="ui-monospace, SFMono-Regular, Menlo, monospace"`
  for the wordmark/identifiers and
  `font-family="system-ui, -apple-system, sans-serif"` for labels. No
  `@font-face`, no webfonts.
- **Layout** (mirrors the real workbench composition): a full-width header
  bar (wordmark `production-agent-lab` left; an "API keys" pill right); a
  left configuration panel (~300 px) with the labels "Configuration",
  "Scenario" over "Agency Solution Architect", "Strategy" over a four-segment
  control reading Quality / Balanced / Fast / Custom, and "Routing chain"
  rows; a main area with "Client brief" over a textarea block containing two
  or three truncated lines of the Peak Ridge Roofing brief, a filled
  "Run System" button and an outlined "Try Recorded Demo" button; a tab strip
  reading Graph · Trace · Architecture · Evals · JSON with Trace active; and
  four or five trace rows below it, one of which is the amber fallback row
  ("model.fallback · Anthropic rate limited (429) — falling back to OpenAI
  gpt-5.1") and the last of which carries a green completed dot.
- **Strictly self-contained**: no `<image>`, `<script>`, `<foreignObject>`,
  `@import`, or `https://` URLs anywhere in the file (the `xmlns`
  namespace declaration uses `http://www.w3.org/2000/svg` and is expected).

---

## 5. Acceptance criteria

Conventions used by every criterion:

- `readme` = UTF-8 contents of root `README.md`; `arch` = of
  `docs/architecture.md`; `sec` = of `docs/security.md`; `svg` = of
  `docs/assets/workbench.svg` — each read with `node:fs` `readFileSync`
  from the repo root (resolve `path.resolve(import.meta.dirname, "..", "..")`
  from a test file at `apps/web/`). A missing file fails the criterion.
- "H2 list" = every match of `/^## (.+)$/gm` over the file, in order.
- `percent(n)` = `` `${Math.round(n * 100)}%` ``.
- All contains-checks are plain `String.prototype.includes` unless a regex is
  shown.

### README (`apps/web/readme.test.ts`)

- **AC1 — Hero identity.** `readme` starts with `# Production Agent Lab`
  (first non-whitespace line), and contains both `**Build. Observe.
  Evaluate.**` and the exact sentence fragment
  `A production-oriented reference implementation for multi-agent AI systems`.
- **AC2 — Screenshot embed, no external images.** `readme` matches
  `/!\[[^\]]+\]\(docs\/assets\/workbench\.svg\)/` (non-empty alt text); does
  **not** match `/!\[[^\]]*\]\(https?:/`; does not contain `<img`; does not
  contain `shields.io`.
- **AC3 — Self-contained SVG asset.** `svg` (at `docs/assets/workbench.svg`)
  contains `<svg`, `viewBox`, and `<title>`; and contains none of:
  `https://`, `<image`, `<script`, `<foreignObject`, `@import`.
- **AC4 — Section order.** The H2 list of `readme` is exactly, in order:
  `["Live demo", "What this demonstrates", "Architecture", "Example workflow",
  "Evaluation results", "Multi-provider routing and fallback",
  "Human-in-the-loop", "Project structure", "Running locally",
  "Security and BYOK", "Design decisions", "Roadmap"]` (twelve entries — no
  extras, no duplicates), and `/^# (.+)$/m` first matches
  `# Production Agent Lab` before any H2.
- **AC5 — Honest live-demo copy.** `readme` contains the exact sentence
  `There is no hosted deployment yet.`, contains `Try Recorded Demo`, and
  contains `no API key`.
- **AC6 — Capabilities coverage.** For every entry of
  `landingContent.capabilities` (imported from `@/lib/landing-content`),
  `readme` contains `capability.name`.
- **AC7 — Architecture diagram.** `readme` contains a ```` ```mermaid ````
  fence and all six node labels: `Intake`, `AI Architect`,
  `Automation Architect`, `Integration Architect`, `Synthesis`,
  `Approval Gate`.
- **AC8 — Fallback narrative.** `readme` contains `model.fallback`, `429`,
  `Anthropic`, and `OpenAI`.
- **AC9 — Recorded eval numbers.** With `summary =
  roofingDemoRun.evalSummary` (imported from `@repo/demo-data`, non-null
  asserted): `readme` contains `summary.dataset`; contains
  `percent(summary.scores[k])` for every key `k` of `summary.scores`;
  contains `percent(summary.overallScore)` and
  `percent(summary.baselineScore!)`; contains every `failure.caseId`; and
  contains the word `recorded` (case-insensitive regex `/recorded/i`).
- **AC10 — Provider/strategy truth.** `readme` contains all of: `OpenAI`,
  `Anthropic`, `Google`, `xAI`, `OpenRouter`, `Quality`, `Balanced`, `Fast`,
  `Custom`, `providerOverride`, `modelOverride`.
- **AC11 — Human-in-the-loop tokens.** `readme` contains `approval_required`,
  `approval.required`, and `Approval Gate`.
- **AC12 — Project structure.** `readme` contains all of: `apps/web`,
  `apps/docs`, `packages/ai`, `packages/contracts`, `packages/demo-data`,
  `packages/eslint-config`, `packages/typescript-config`, and matches
  `/frozen/i`.
- **AC13 — pnpm-only local setup.** `readme` contains `pnpm install`,
  `pnpm dev`, and `localhost:3000`; and does **not** match any of:
  `/\bnpx\b/`, `/(?<!p)npm\b/`, `/\byarn\b/`, `/\bbun\b/`.
- **AC14 — BYOK copy verbatim.** `readme` contains
  `workbenchContent.settings.persistenceNotice` (imported from
  `@/lib/workbench-content`) verbatim, and contains the phrase
  `browser memory`.
- **AC15 — Stub honesty.** `readme` contains `RUNTIME_NOT_INTEGRATED_CODE`
  (imported from `@/lib/runtime/stub-adapter`, i.e. `runtime_not_integrated`)
  and matches `/stub/i`.
- **AC16 — Contract vocabulary.** `readme` contains each of:
  `AgentRunRequest`, `AgentRunResult`, `TraceEvent`, `SolutionArchitecture`,
  `EvalSummary`.
- **AC17 — Links present, template residue gone.** `readme` contains
  `docs/architecture.md`, `docs/security.md`, and `docs/decisions/`; and
  contains neither `Turborepo starter` nor `create-turbo`.

### docs (`apps/web/docs.test.ts`)

- **AC18 — architecture.md skeleton.** `arch` starts with `# Architecture`
  (first non-whitespace line) and its H2 list is exactly, in order:
  `["System overview", "Request lifecycle", "Workflow topology",
  "Contract boundary", "Client state", "Package map", "Testing strategy"]`.
- **AC19 — architecture.md mechanics.** `arch` contains at least two
  occurrences of the substring ` ```mermaid ` (fence opener, i.e.
  `(arch.match(/```mermaid/g) ?? []).length >= 2`); and contains all of:
  `POST /api/agent/run`, `agentRunRequestSchema`, `RuntimeAdapter`,
  `ApiErrorEnvelope`, `runtime_not_integrated`, `Intake`, `AI Architect`,
  `Automation Architect`, `Integration Architect`, `Synthesis`,
  `Approval Gate`, `model.fallback`.
- **AC20 — architecture.md boundary and client state.** `arch` contains the
  seven contract type names (`AgentRunRequest`, `AgentRunResult`,
  `TraceEvent`, `SolutionArchitecture`, `EvalSummary`, `UsageSummary`,
  `ProviderCredentials`) and the literal `@repo/contracts`, the literal
  path `apps/web/lib/schemas.ts`, the literal text `satisfies z.ZodType`;
  the five phase tokens `idle`, `running`, `completed`, `approval`, `failed`;
  the five tab labels `Graph`, `Trace`, `Architecture`, `Evals`, `JSON`; and
  the link target `security.md`.
- **AC21 — security.md skeleton.** `sec` starts with `# Security` (first
  non-whitespace line); its H2 list is exactly, in order:
  `["Scope and threat model", "Key lifecycle",
  "What the application never does", "Trace and log hygiene",
  "Error handling", "Out of scope", "Reporting"]`; and it contains the link
  target `architecture.md`.
- **AC22 — security.md substance.** `sec` contains
  `workbenchContent.settings.persistenceNotice` verbatim and
  `workbenchContent.settings.description` verbatim; and contains all of:
  `ProviderCredentials`, `credentials`, `localStorage`, `cookies`,
  `TraceEvent`, `ApiErrorEnvelope`, and
  `https://github.com/teddarling/production-agent-lab/issues`.

Every criterion is a pure file-content assertion — runnable headlessly in the
existing Vitest jsdom setup with no browser, network, screenshots, or pixel
comparison.

---

## 6. Test guidance

**Files to create** (tester; both match the required
`**/*.{test,spec}.{ts,tsx}` pattern and sit inside the `apps/web` Vitest
project, which already has `environment: "jsdom"`, the `@` alias, and
`include: ["**/*.{test,spec}.{ts,tsx}"]`):

1. `apps/web/readme.test.ts` — AC1–AC17.
2. `apps/web/docs.test.ts` — AC18–AC22.

**Imports** — from `vitest`: `describe`, `it`, `expect` (explicit imports,
no globals). From `node:fs`: `readFileSync`. From `node:path`: `path`
(or named `resolve`). Cross-check imports so docs and product copy can never
drift apart:

- `import { landingContent } from "@/lib/landing-content";` (AC6)
- `import { workbenchContent } from "@/lib/workbench-content";` (AC14, AC22)
- `import { roofingDemoRun } from "@repo/demo-data";` (AC9)
- `import { RUNTIME_NOT_INTEGRATED_CODE } from "@/lib/runtime/stub-adapter";`
  (AC15)

**Reading the documents** — resolve the repo root from the test file's
location (the test files live at `apps/web/*`, two directories below the
root), then read synchronously at module or test scope:

```ts
import { readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..", "..");
const read = (rel: string): string =>
  readFileSync(path.join(repoRoot, rel), "utf-8");
```

Read inside `it` blocks (or a lazily-invoked helper), so a missing file
fails that test with a clear ENOENT rather than crashing collection of the
whole suite.

**Helpers to define inline** (test files may not add non-test modules):

```ts
const h2List = (md: string): string[] =>
  [...md.matchAll(/^## (.+)$/gm)].map((m) => (m[1] as string).trim());

const firstLine = (md: string): string =>
  md.trimStart().split("\n", 1)[0] as string;

const percent = (n: number): string => `${Math.round(n * 100)}%`;
```

Use `expect(h2List(readme)).toEqual([...])` for AC4/AC18/AC21 (this enforces
order, uniqueness, and absence of extra H2s in one assertion), `toContain`
for substring checks, and `toMatch` / `not.toMatch` for the regexes given in
§5 (`/(?<!p)npm\b/` uses a lookbehind — supported by the repo's Node/Vitest
toolchain).

**Structure** — one `describe` per document (`describe("README.md", …)`,
`describe("docs/architecture.md", …)`, `describe("docs/security.md", …)`,
plus `describe("docs/assets/workbench.svg", …)` for AC3), one `it` per
acceptance criterion, named `"AC<n> — <short title>"` so reviewer mapping is
mechanical. No snapshots, no network, no timers, no mocking. Components are
not involved in this milestone, so nothing needs Testing Library rendering;
the shared jsdom environment is simply the harness these files run in.

**Developer notes** — the developer makes these tests pass by writing the
four documents in §2 only; no source-code or config changes are expected or
covered by tests. Run `pnpm --filter web test` while writing, then the full
gate `turbo run lint check-types test`. Prettier formats markdown in this
repo (`pnpm format`) — run it before hand-off so the gate stays clean; it
does not affect any AC (all assertions are whitespace-tolerant substrings,
line-anchored heading regexes, or exact single-line sentences).
