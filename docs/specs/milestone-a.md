# Milestone A — Landing page (`/`)

Spec for the four-role cycle (planner → tester → developer → reviewer). This
document is self-contained: the tester and developer read only this file plus
the current code.

Quality gate: `turbo run lint check-types test` green workspace-wide, plus
`turbo run build --filter=web`.

---

## 1. Scope

Replace the Turborepo starter page at `apps/web/app/page.tsx` with a
portfolio-grade technical landing page for Production Agent Lab. Technical,
dense, readable — not an admin template, not marketing fluff.

The page contains, top to bottom:

1. **Site header** — mono wordmark + GitHub link.
2. **Hero** — eyebrow, "Production Agent Lab", "Build. Observe. Evaluate.",
   one supporting sentence, two CTAs ("Launch Workbench" → `/workbench`,
   "View Source" → GitHub repo).
3. **Stack strip** — Next.js, Mastra, Vercel AI SDK, OpenAI, Anthropic,
   Gemini, xAI, OpenRouter.
4. **Capabilities grid** — nine capability cards.
5. **Footer** — one line of portfolio framing.

All copy lives in one typed content module (`apps/web/lib/landing-content.ts`)
so tests and components share a single source.

The page is a **synchronous server component** (no `async`, no hooks, no
client components, no data fetching) so it renders directly in jsdom.

### Out of scope (belongs to other milestones)

- `/workbench` route, workbench shell, header bar, config panel, Client Brief
  textarea, "Run System", tab strip (Milestone B). The "Launch Workbench" CTA
  links to `/workbench` even though that route does not exist yet — that is
  intentional and acceptable for this milestone.
- `POST /api/agent/run`, runtime adapter, Effect pipelines, run state machine
  (Milestone B). Milestone A has no effectful boundary, therefore **no Effect
  usage** in this milestone.
- Strategy selector / provider+model pickers (Milestone C).
- BYOK settings drawer, credentials handling (Milestone D).
- Demo mode, recorded runs, any change to `packages/demo-data` (Milestone E).
- Graph visualization (F), trace viewer (G), evals UI (H).
- README / docs rewrite (I).
- Any change to `packages/contracts` (FROZEN), `apps/web/lib/schemas.ts`,
  `packages/ai`, or `packages/demo-data`.
- `apps/web/app/layout.tsx` stays untouched (its stale metadata description is
  overridden by page-level metadata; layout cleanup lands with Milestone B's
  header work). Tests must NOT import `layout.tsx` — `next/font/local` does
  not run outside the Next compiler.
- Deleting the unused starter assets in `apps/web/public/` (deferred cleanup;
  not testable, so not part of this milestone).
- Theme toggle UI. Dark/light both already work via the token layer in
  `packages/ai/src/styles/globals.css` (`.dark` class variant); the page must
  use only semantic tokens so both themes work with zero extra code.
- No new dependencies, no catalog changes, no icon library in `apps/web`
  (capability cards use mono index labels instead of icons — see §4).

---

## 2. File inventory

### Create

| File | Role |
| --- | --- |
| `apps/web/lib/landing-content.ts` | Typed content module: all landing copy (hero strings, repo URL, stack items, capabilities). Pure data, no React. Single source of truth for tests and components. |
| `apps/web/components/landing/hero.tsx` | Hero section: eyebrow, h1, tagline, supporting line, CTA row. Presentational; receives content via props. |
| `apps/web/components/landing/stack-strip.tsx` | Stack strip section: "Stack" heading + badge list. Presentational; receives items via props. |
| `apps/web/components/landing/capabilities-grid.tsx` | Capabilities section: heading, intro line, 9-card hairline grid. Presentational; receives capabilities via props. |

### Modify

| File | Role |
| --- | --- |
| `apps/web/app/page.tsx` | Replace starter content entirely. Composes header (inline), `<Hero>`, `<StackStrip>`, `<CapabilitiesGrid>`, footer (inline). Exports `metadata` (title + description). Synchronous default export `Home`. |

### packages/ai vs apps/web

**No new components in `packages/ai` for this milestone.** The landing page
is app-specific composition, which belongs in `apps/web`. The reusable
presentational pieces that belong in `@repo/ai` (trace rows, status pills,
graph nodes, score bars) arrive with later milestones. Milestone A reuses the
existing primitives:

- `Button` from `@repo/ai/components/button` (CTAs, via `asChild`),
- `Badge` from `@repo/ai/components/badge` (eyebrow, stack items).

The three `apps/web/components/landing/*` files are page composition, not
reusable UI — they stay in the app.

### Contracts and validation

**No `@repo/contracts` types are used in Milestone A.** The landing page is
static; no runtime data crosses a typed boundary, so `apps/web/lib/schemas.ts`
is neither used nor modified. (First contract consumption arrives with the
workbench and `/api/agent/run` in Milestone B.)

---

## 3. Behavior

No interactivity beyond links. No client state, no effects, no forms. All
elements below are static server-rendered markup.

### 3.1 Content module — `apps/web/lib/landing-content.ts`

Exact shape (names matter — tests import these):

```ts
export interface Capability {
  readonly name: string;
  readonly description: string;
}

export interface LandingContent {
  readonly eyebrow: string;
  readonly title: string;
  readonly tagline: string;
  readonly supportingLine: string;
  readonly repoUrl: string;
  readonly stack: readonly string[];
  readonly capabilities: readonly Capability[];
}

export const landingContent: LandingContent = { /* values below */ };
```

Exact values:

| Field | Value |
| --- | --- |
| `eyebrow` | `v0.1 · reference implementation` |
| `title` | `Production Agent Lab` |
| `tagline` | `Build. Observe. Evaluate.` |
| `supportingLine` | `A production-oriented reference implementation for multi-agent AI systems.` |
| `repoUrl` | `https://github.com/teddarling/production-agent-lab` |
| `stack` | `["Next.js", "Mastra", "Vercel AI SDK", "OpenAI", "Anthropic", "Gemini", "xAI", "OpenRouter"]` (this order) |

`capabilities` — exactly nine, in this order, with these exact strings:

| # | `name` | `description` |
| --- | --- | --- |
| 1 | Multi-agent orchestration | An intake agent fans out to specialist architects in parallel, then a synthesis step merges their work into one deliverable. |
| 2 | Multi-provider routing | One typed request contract routes across OpenAI, Anthropic, Google, xAI, and OpenRouter. |
| 3 | Model fallback | Rate limits and provider outages fall back to the next configured model instead of failing the run. |
| 4 | Structured outputs | Every run produces a typed solution architecture, validated at the boundary with Zod. |
| 5 | Tool execution | Agents invoke typed tools, with inputs, outputs, and durations captured in the trace. |
| 6 | Human approval | Runs pause at an approval gate so a human signs off before results are final. |
| 7 | Tracing | Every model call, tool call, and fallback is recorded as a structured trace event with millisecond timestamps. |
| 8 | Automated evals | Recorded datasets score output quality per metric on every change. |
| 9 | Regression testing | Eval baselines and deltas catch quality regressions before they ship. |

### 3.2 Page structure and semantics — `apps/web/app/page.tsx`

Data flow: `page.tsx` imports `landingContent` and passes slices to the
section components as props (`<Hero content={…}>` may take the whole object
or individual fields — developer's choice — but section components must not
import `landingContent` themselves; the page is the composition point).

Landmark structure (exactly one of each):

- `<header>` (role `banner`) — top of page, outside `<main>`. Contains:
  - wordmark text `production-agent-lab` (mono styling, plain text, not a
    link — there is nowhere to navigate "home" from `/`),
  - a link with accessible name `GitHub`, `href` = `repoUrl`,
    `target="_blank"`, `rel="noopener noreferrer"`.
- `<main>` — contains hero, stack strip, capabilities sections.
- `<footer>` (role `contentinfo`) — contains the exact text:
  `Built as a public engineering portfolio project. No analytics, no persistence.`

Page metadata — `page.tsx` exports:

```ts
export const metadata = {
  title: landingContent.title,
  description: landingContent.supportingLine,
} satisfies Metadata; // type-only import from "next"
```

(Page-level metadata overrides the layout's stale description for `/`.)

### 3.3 Hero — `apps/web/components/landing/hero.tsx`

Rendered inside `<main>`, in order:

1. Eyebrow: exact text `v0.1 · reference implementation` (rendered with
   `Badge` variant `outline` or a styled `<span>` — either is fine; it is
   queried by text, not role).
2. `<h1>`: `Production Agent Lab` (the only h1 on the page).
3. Tagline paragraph: `Build. Observe. Evaluate.`
4. Supporting paragraph: `A production-oriented reference implementation for
   multi-agent AI systems.`
5. CTA row — two links styled as buttons (`Button asChild`):
   - **Launch Workbench** — primary (`variant="default"`, `size="lg"`),
     `next/link` `Link` with `href="/workbench"`. Internal link: no `target`,
     no `rel`. (`Link` renders as a plain `<a>` in jsdom; tests query it by
     role `link` and never click it, so no router mocking is needed.)
   - **View Source** — `variant="outline"`, `size="lg"`, plain `<a>` with
     `href` = `repoUrl`, `target="_blank"`, `rel="noopener noreferrer"`.

### 3.4 Stack strip — `apps/web/components/landing/stack-strip.tsx`

- `<h2>` with exact text `Stack` (visible, styled as a mono micro-label —
  see §4).
- `<ul aria-label="Technology stack">` with exactly 8 `<li>` children, one
  per stack item, in the order given in §3.1. Each `<li>` contains the item
  name as its text (rendered inside a `Badge` variant `outline`; the `<li>`
  wraps the badge so list semantics stay intact).

### 3.5 Capabilities grid — `apps/web/components/landing/capabilities-grid.tsx`

- `<h2>` with exact text `Capabilities`.
- Intro paragraph with exact text
  `What the workbench demonstrates end to end.`
- `<ul aria-label="Capabilities">` with exactly 9 `<li>` children in the
  order given in §3.1. Each `<li>` contains:
  - an index label: zero-padded position in mono (`01` … `09`),
  - `<h3>` with the capability `name`,
  - a paragraph with the capability `description`.

### 3.6 States and interactions

None. The page has no state machine, no loading/error states, and its only
interactions are standard link navigation. Keyboard/focus behavior comes for
free from native `<a>` elements plus the existing focus-ring styles on
`Button`/`Badge`.

---

## 4. Design direction

References (21st.dev, distilled — nothing is copied, no external assets,
fonts, images, or CDN references may appear in the implementation):

- **"DevTool Landing Page" (@mokshithcodez)** — engineering-dense landing:
  mono uppercase micro-labels, hairline-bordered feature cards, numbered
  items, restrained near-monochrome palette.
- **"Feature Bento" (@uilayout.contact)** — uniform hairline grid rhythm:
  small bold card headings, muted body text, strong section spacing.
- **"Feature Hero" (@uilayout.contact)** — page skeleton: dominant heading,
  short subtext, CTA pair, capabilities card grid directly below.

Distilled direction: a quiet, near-monochrome, spec-sheet aesthetic. No
gradients, no imagery, no decorative SVG. Hierarchy comes from type scale and
the `muted-foreground` token only; texture comes from hairline borders and
mono micro-labels. Everything uses the existing semantic tokens
(`background`, `foreground`, `card`, `muted-foreground`, `border`, `primary`)
so dark mode works automatically. Fonts are the already-loaded Geist
variables via `font-sans` / `font-mono` — no new fonts.

Concrete Tailwind/shadcn treatment (developer follows this; tests do not
assert classes):

- **Page frame**: `min-h-svh bg-background text-foreground`. All sections
  share one content column: `mx-auto w-full max-w-5xl px-6`.
- **Header**: `border-b border-border`; inner row `flex h-14 items-center
  justify-between`. Wordmark `font-mono text-sm text-foreground`. GitHub link
  `text-sm text-muted-foreground hover:text-foreground`.
- **Hero**: left-aligned (technical tone, not centered marketing);
  `pt-20 pb-16 md:pt-28 md:pb-20`. Eyebrow as `Badge variant="outline"` with
  `font-mono text-xs uppercase tracking-widest text-muted-foreground`. H1
  `mt-5 text-4xl md:text-6xl font-semibold tracking-tight text-balance`.
  Tagline `mt-3 text-xl md:text-2xl font-medium text-muted-foreground`.
  Supporting line `mt-4 max-w-xl text-base leading-relaxed
  text-muted-foreground`. CTA row `mt-8 flex flex-wrap items-center gap-3`.
- **Stack strip**: `border-t border-border py-10`. `Stack` h2 styled as a
  micro-label: `font-mono text-xs uppercase tracking-widest
  text-muted-foreground`. List `mt-4 flex flex-wrap gap-2`; each badge
  `font-mono text-xs`.
- **Capabilities**: `border-t border-border py-16 md:py-20`. H2 `text-2xl
  font-semibold tracking-tight`; intro `mt-2 text-sm text-muted-foreground`.
  Grid is the hairline-cell pattern: `mt-8 grid gap-px overflow-hidden
  rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3`;
  each `<li>` cell `flex flex-col gap-2 bg-card p-6`. Index label `font-mono
  text-xs text-muted-foreground`. Card `<h3>` `text-sm font-medium`.
  Description `text-sm leading-relaxed text-muted-foreground`.
- **Footer**: `border-t border-border`; inner `py-8 font-mono text-xs
  text-muted-foreground`.
- **Density/tone**: generous vertical rhythm between sections, dense inside
  the grid. No animation beyond the primitives' built-in hover/focus
  transitions.

---

## 5. Acceptance criteria

All page criteria are verified by rendering the default export of
`apps/web/app/page.tsx` with Testing Library in jsdom and using semantic
queries (roles, accessible names, text). No browser, network, screenshots, or
pixel assertions.

- **AC1 — Page renders synchronously with landmark structure.** `Home` (the
  default export of `apps/web/app/page.tsx`) is a synchronous function
  component; `render(<Home />)` completes without throwing, and the document
  contains exactly one `banner`, one `main`, and one `contentinfo` landmark.
- **AC2 — Title.** There is exactly one level-1 heading and its accessible
  name is `Production Agent Lab`.
- **AC3 — Tagline.** The text `Build. Observe. Evaluate.` is visible inside
  the `main` landmark.
- **AC4 — Supporting line.** The text `A production-oriented reference
  implementation for multi-agent AI systems.` is visible inside the `main`
  landmark.
- **AC5 — Eyebrow.** The text `v0.1 · reference implementation` is visible
  inside the `main` landmark.
- **AC6 — Workbench CTA.** A link with accessible name `Launch Workbench`
  exists with `href="/workbench"`.
- **AC7 — Source CTA.** A link with accessible name `View Source` exists with
  `href="https://github.com/teddarling/production-agent-lab"`,
  `target="_blank"`, and a `rel` attribute containing both `noopener` and
  `noreferrer`.
- **AC8 — Header.** The `banner` landmark contains the text
  `production-agent-lab` and a link with accessible name `GitHub` whose
  `href` is `https://github.com/teddarling/production-agent-lab`, with
  `target="_blank"` and `rel` containing `noopener` and `noreferrer`.
- **AC9 — Stack strip.** A level-2 heading named `Stack` exists, and a list
  with accessible name `Technology stack` contains exactly 8 list items
  whose text content, in DOM order, is: `Next.js`, `Mastra`,
  `Vercel AI SDK`, `OpenAI`, `Anthropic`, `Gemini`, `xAI`, `OpenRouter`.
- **AC10 — Capabilities section heading.** A level-2 heading named
  `Capabilities` exists, and the text
  `What the workbench demonstrates end to end.` is visible.
- **AC11 — Capability cards.** A list with accessible name `Capabilities`
  contains exactly 9 list items; the i-th list item contains a level-3
  heading whose accessible name is the i-th capability name from §3.1
  (order preserved).
- **AC12 — Capability card content.** The i-th capability list item contains
  the i-th `description` string from `landingContent.capabilities` and the
  zero-padded index text (`01` for the first item … `09` for the ninth).
- **AC13 — Footer.** The `contentinfo` landmark contains the exact text
  `Built as a public engineering portfolio project. No analytics, no
  persistence.`
- **AC14 — Page metadata.** `apps/web/app/page.tsx` exports a `metadata`
  object with `title === "Production Agent Lab"` and
  `description === landingContent.supportingLine` (verified by plain module
  import — no rendering required).
- **AC15 — Content module shape.** `landingContent` exported from
  `apps/web/lib/landing-content.ts` satisfies: `repoUrl ===
  "https://github.com/teddarling/production-agent-lab"`; `title`, `tagline`,
  `supportingLine`, and `eyebrow` equal the exact strings in §3.1; `stack`
  has exactly the 8 items in the order in §3.1; `capabilities` has exactly 9
  entries whose `name`s match §3.1 in order and whose `description`s are the
  exact §3.1 strings (all non-empty).

---

## 6. Test guidance

Vitest is already configured for `apps/web` (`vitest.config.mts`:
jsdom environment, setup file with jest-dom matchers + auto `cleanup`,
include pattern `**/*.{test,spec}.{ts,tsx}`, alias `@` → `apps/web/`).
Import `describe` / `it` / `expect` from `vitest` explicitly — no globals.

### Test files to create

| File | Covers |
| --- | --- |
| `apps/web/app/page.test.tsx` | AC1–AC14 (rendered page + metadata export) |
| `apps/web/lib/landing-content.test.ts` | AC15 (pure data module) |

Both paths match the include pattern and are colocated with the code under
test (Next.js app-router colocation permits non-route files in `app/`).

### Imports

```ts
// apps/web/app/page.test.tsx
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import Home, { metadata } from "@/app/page";
import { landingContent } from "@/lib/landing-content";

// apps/web/lib/landing-content.test.ts
import { describe, expect, it } from "vitest";
import { landingContent } from "@/lib/landing-content";
```

### Techniques

- Render once per test (setup auto-cleans): `render(<Home />)`. `Home` is a
  sync server component, so it renders like any React component in jsdom —
  do **not** mark tests async for rendering.
- Landmarks: `screen.getByRole("banner")`, `getByRole("main")`,
  `getByRole("contentinfo")`; use `getAllByRole(...).length === 1` for the
  "exactly one" assertions in AC1.
- Scope queries with `within(...)`: e.g.
  `within(screen.getByRole("main")).getByText("Build. Observe. Evaluate.")`,
  or `within(list).getAllByRole("listitem")` for AC9/AC11/AC12.
- Lists by accessible name:
  `screen.getByRole("list", { name: "Technology stack" })` and
  `screen.getByRole("list", { name: "Capabilities" })`.
- Headings by level + name:
  `screen.getByRole("heading", { level: 1, name: "Production Agent Lab" })`,
  level 2 for `Stack` / `Capabilities`, level 3 for capability names.
- Links: `screen.getByRole("link", { name: "Launch Workbench" })` etc., then
  `expect(link).toHaveAttribute("href", "/workbench")`. For `rel`, assert
  substrings (attribute order-agnostic): read `link.getAttribute("rel")` and
  check it contains `noopener` and `noreferrer`.
- Data-driven assertions: iterate `landingContent.capabilities` /
  `landingContent.stack` from the content module rather than duplicating the
  nine descriptions in the test file; assert exact expected values for the
  §3.1 copy in `landing-content.test.ts` (AC15), which pins the strings once.
- Index labels (AC12): `String(i + 1).padStart(2, "0")` and
  `within(item).getByText("01")`-style queries.
- Metadata (AC14): plain object assertions on the imported `metadata` export;
  no rendering.

### Constraints for the tester

- Never import `apps/web/app/layout.tsx` (its `next/font/local` call does not
  run under Vitest).
- Do not click links or use `user-event` — `next/link` renders as an `<a>` in
  jsdom, but click navigation would require a mocked app router. Nothing in
  this milestone needs interaction.
- No snapshots, no `container.querySelector` for things reachable via
  semantic queries, no class-name assertions (design is spec-governed but not
  test-enforced).
- The tests must fail against the current starter page and pass only when
  §2–§3 are implemented.
