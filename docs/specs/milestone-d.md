# Milestone D — BYOK settings drawer

Spec for the four-role cycle (planner → tester → developer → reviewer).
Self-contained: everything the tester and developer need is in this document
plus the current code. Contract types come from `@repo/contracts`
(**FROZEN — read-only**); boundary validation reuses `apps/web/lib/schemas.ts`.

---

## 1. Scope

Milestone D adds "bring your own key" (BYOK) credential entry to the
workbench:

- A **settings drawer** (right-side sheet) opened from the workbench header,
  listing the five providers (`openai`, `anthropic`, `google`, `xai`,
  `openrouter`) with **masked key inputs** and per-input show/hide toggles.
- Keys are held **in React memory only** — component state lifted into
  `Workbench`. No database, no cookies, no `localStorage`/`sessionStorage`,
  no analytics, no logging of keys. A page refresh wipes them, by design.
- The exact copy: *"API credentials are sent only with the execution request
  and are not persisted by the application."* is visible inside the drawer.
- Keys attach to `AgentRunRequest.credentials` **at request time only**:
  empty/whitespace-only keys are dropped, and the `credentials` property is
  omitted entirely when no key is configured.
- New reusable presentational pieces in `@repo/ai`: a generic `Drawer`, a
  base `Input`, and a masked `SecretInput` with reveal toggle.
- A "Clear all keys" action, a "Done" close action, and a configured-key
  count badge on the header trigger.

### Out of scope (belongs to other milestones)

- **Milestone E** — demo mode, `packages/demo-data` recorded runs, "Try
  Recorded Demo" and "Run Live With Your API Key" affordances. Do not touch
  `packages/demo-data`.
- **Milestone F** — Graph tab rendering (topology, node states).
- **Milestone G** — Trace tab rendering (event list, fallback sequence).
- **Milestone H** — Evals tab rendering (`EvalSummary` UI).
- **Milestone I** — README and `docs/architecture.md` / `docs/security.md`.
- **Server-side changes.** `POST /api/agent/run` already validates
  `credentials` via `agentRunRequestSchema` (which embeds
  `providerCredentialsSchema`) and already never logs or echoes them. No
  changes to `apps/web/app/api/agent/run/route.ts`,
  `apps/web/lib/runtime/*`, or `apps/web/lib/schemas.ts`.
- Key **format validation** (e.g. "must start with `sk-`"): out of scope.
  Any non-empty string is accepted; providers are the source of truth.
- Persisting keys anywhere, per-key "test connection" calls, key
  import/export.
- Runtime lane packages (`packages/contracts`, `packages/model-registry`,
  `packages/mastra-runtime`, `packages/evals`) and `.github/workflows` —
  never modified by this lane.

---

## 2. File inventory

### Create — `packages/ai` (reusable presentational, no app knowledge)

| File | Role |
| --- | --- |
| `packages/ai/src/components/input.tsx` | Base shadcn (new-york) `Input` primitive. Mirrors the existing `Textarea` styling idiom. Needed by `SecretInput`; reusable everywhere. |
| `packages/ai/src/components/secret-input.tsx` | `SecretInput`: masked (`type="password"`) input with a trailing icon button that toggles visibility. Generic — knows nothing about providers. |
| `packages/ai/src/components/drawer.tsx` | `Drawer`: controlled right-side sheet with overlay, header (title + optional description), scrollable body, optional pinned footer, close button, Escape-to-close, focus-on-open. Generic — knows nothing about credentials. |

Imported by the app as `@repo/ai/components/input`,
`@repo/ai/components/secret-input`, `@repo/ai/components/drawer` (the
package's `./components/*` export map already covers these).

### Create — `apps/web` (composition + pure app logic)

| File | Role |
| --- | --- |
| `apps/web/lib/credentials.ts` | Pure module (no React, no IO): the credentials state shape, `emptyCredentials`, immutable `setCredential`, `configuredCount`, `toProviderCredentials` (maps UI state → contract `ProviderCredentials` or `undefined`), and the `CREDENTIAL_FIELDS` per-provider field descriptors derived from `PROVIDERS` in `lib/provider-config.ts`. |
| `apps/web/components/workbench/settings-drawer.tsx` | `SettingsDrawer`: composes `Drawer`, `Label`, `SecretInput`, `Button` into the five-provider key form with the persistence notice and footer actions. Controlled by props; owns no key state. |

### Modify — `apps/web`

| File | Change |
| --- | --- |
| `apps/web/lib/workbench-content.ts` | Add a `settings` section to `WorkbenchContent` (copy pinned in §3.1). No other sections change. |
| `apps/web/components/workbench/workbench-header.tsx` | Add the "API keys" trigger button (with aria-hidden count badge) between the heading and the GitHub link. Header gains props `keyCount: number` and `onOpenSettings: () => void`. |
| `apps/web/components/workbench/workbench.tsx` | Add `credentials` and `settingsOpen` state; render `SettingsDrawer`; pass trigger props to `WorkbenchHeader`; attach `toProviderCredentials(credentials)` to the `AgentRunRequest` at request time. |

### Placement rationale

`Drawer`, `Input`, and `SecretInput` are provider-agnostic presentational
building blocks → `@repo/ai`. Everything that knows about the five
providers, the copy, or the run request is app composition → `apps/web`.
No new dependencies anywhere: `@repo/ai` already has `lucide-react` for the
icons; the header trigger in `apps/web` is text-only (no icon) so `apps/web`
gains no dependency.

---

## 3. Behavior

### 3.1 Copy (exact, pinned in `lib/workbench-content.ts`)

Extend `WorkbenchContent` with:

```ts
readonly settings: {
  readonly triggerLabel: string;
  readonly title: string;
  readonly description: string;
  readonly persistenceNotice: string;
  readonly closeLabel: string;
  readonly clearAllButton: string;
  readonly doneButton: string;
};
```

Values (exact strings):

| Key | Value |
| --- | --- |
| `triggerLabel` | `API keys` |
| `title` | `API keys` |
| `description` | `Bring your own key. Keys are held in browser memory only and are cleared when the page reloads.` |
| `persistenceNotice` | `API credentials are sent only with the execution request and are not persisted by the application.` |
| `closeLabel` | `Close settings` |
| `clearAllButton` | `Clear all keys` |
| `doneButton` | `Done` |

### 3.2 Credentials module (`apps/web/lib/credentials.ts`)

Pure data + pure functions, in the style of `lib/provider-config.ts`:

```ts
import type { ProviderCredentials, ProviderId } from "@repo/contracts";
import { PROVIDERS } from "@/lib/provider-config";

/** Raw drawer form state: every provider always has a string (possibly ""). */
export type CredentialsState = Readonly<Record<ProviderId, string>>;

export interface CredentialField {
  readonly provider: ProviderId;
  /** Input element id, `workbench-key-<provider>`. */
  readonly inputId: string;
  /** Visible label / accessible name, `<Provider label> API key`. */
  readonly label: string;
  readonly placeholder: string;
  /** Accessible name of the toggle while masked, `Show <label>`. */
  readonly revealLabel: string;
  /** Accessible name of the toggle while revealed, `Hide <label>`. */
  readonly concealLabel: string;
}

export const CREDENTIAL_FIELDS: ReadonlyArray<CredentialField>;
export const emptyCredentials: CredentialsState;
export const setCredential: (
  state: CredentialsState, provider: ProviderId, value: string,
) => CredentialsState;
export const configuredCount: (state: CredentialsState) => number;
export const toProviderCredentials: (
  state: CredentialsState,
) => ProviderCredentials | undefined;
```

Rules:

- `CREDENTIAL_FIELDS` is derived by mapping over `PROVIDERS` (single source
  of provider order and labels). The resulting exact values:

  | provider | inputId | label | placeholder |
  | --- | --- | --- | --- |
  | `openai` | `workbench-key-openai` | `OpenAI API key` | `sk-…` |
  | `anthropic` | `workbench-key-anthropic` | `Anthropic API key` | `sk-ant-…` |
  | `google` | `workbench-key-google` | `Google API key` | `AIza…` |
  | `xai` | `workbench-key-xai` | `xAI API key` | `xai-…` |
  | `openrouter` | `workbench-key-openrouter` | `OpenRouter API key` | `sk-or-…` |

  Placeholders use the single-character horizontal ellipsis `…` (U+2026) and
  live in a `Record<ProviderId, string>` inside this module.
  `revealLabel`/`concealLabel` are `Show `/`Hide ` + the label, e.g.
  `Show OpenAI API key` / `Hide OpenAI API key`.
- `emptyCredentials` maps every provider to `""`.
- `setCredential` returns a new object; it never mutates its input.
- A provider counts as **configured** when `value.trim() !== ""`.
- `toProviderCredentials` trims every value, includes only configured
  providers, and returns `undefined` when none are configured. Its output
  must satisfy the contract type `ProviderCredentials` (and therefore parse
  with `providerCredentialsSchema` from `lib/schemas.ts` — that is the
  form-state-at-the-boundary check; the HTTP boundary itself is already
  validated server-side by `agentRunRequestSchema`).

### 3.3 `Drawer` (`packages/ai/src/components/drawer.tsx`)

```ts
export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Accessible name of the X close button. Default: "Close". */
  closeLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Extends the panel element's classes. */
  className?: string;
}
```

Behavior:

- `open === false` → renders **nothing** (`null`), so closed content is
  absent from the DOM (not merely hidden).
- `open === true` → renders, inline (no portal):
  - a full-viewport wrapper (`fixed inset-0 z-50`);
  - an **overlay** `div` with `aria-hidden="true"`,
    `data-slot="drawer-overlay"`, `onClick={onClose}` (class
    `absolute inset-0 bg-black/50`);
  - the **panel**: `role="dialog"`, `aria-modal="true"`,
    `aria-labelledby` → the title heading, `aria-describedby` → the
    description paragraph (attribute present only when `description` is),
    `tabIndex={-1}`, and an `onKeyDown` handler that calls `onClose()` when
    `event.key === "Escape"`.
- **Focus**: on mount of the open panel, focus moves to the panel element
  (`ref.focus()` in a `useEffect`). Hooks note for the developer: the outer
  `Drawer` returns `null` early, so the ref/effect must live in an inner
  component (e.g. `DrawerPanel`) that only mounts while open — this also
  makes the focus effect re-run on every reopen.
- **Structure inside the panel**: header (h2 title via `useId`-generated id,
  optional muted description, absolute-positioned ghost icon close button
  with `aria-label={closeLabel}` and an aria-hidden lucide `X`), scrollable
  body (`children`), and — only when `footer` is provided — a pinned footer
  region rendering it.
- Deliberately minimal for v0.1 (documented in a code comment): no focus
  trap, no body scroll lock, no portal. Escape, the close button, the
  overlay click, and the footer actions are the close paths. Overlay click
  is intentionally not AC-covered (the overlay is `aria-hidden`, so no
  semantic query reaches it).

### 3.4 `Input` and `SecretInput` (`packages/ai`)

`Input`: standard shadcn new-york input — `React.ComponentProps<"input">`,
`data-slot="input"`, `h-9 w-full rounded-md border border-input
bg-transparent px-3 py-1 text-base shadow-xs … md:text-sm dark:bg-input/30`
with the same focus/invalid/disabled classes as the existing `Textarea`.

`SecretInput`:

```ts
export interface SecretInputProps
  extends Omit<React.ComponentProps<"input">, "type"> {
  /** Accessible name of the toggle while the value is masked. */
  revealLabel: string;
  /** Accessible name of the toggle while the value is visible. */
  concealLabel: string;
}
```

- Internal `revealed` boolean state, initially `false`.
- Renders a relative wrapper containing an `Input` with
  `type={revealed ? "text" : "password"}`, `autoComplete="off"`,
  `spellCheck={false}`, `autoCapitalize="off"`, `font-mono text-sm pr-9`
  (value is monospace; padding clears the toggle), spreading the remaining
  input props (`id`, `value`, `onChange`, `placeholder`, …).
- A trailing `type="button"` toggle absolutely positioned inside the field
  (right edge), `aria-label={revealed ? concealLabel : revealLabel}`, with
  aria-hidden lucide `Eye` (masked) / `EyeOff` (revealed), toggling
  `revealed`. Change events flow through the native `onChange` prop —
  no custom `onValueChange` API.

### 3.5 `SettingsDrawer` (`apps/web/components/workbench/settings-drawer.tsx`)

```ts
export interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  credentials: CredentialsState;
  onCredentialsChange: (next: CredentialsState) => void;
}
```

Renders `Drawer` with `title`, `description`, `closeLabel` from
`workbenchContent.settings`. Inside:

- **Body** — one row per `CREDENTIAL_FIELDS` entry, in order: a `Label`
  (`htmlFor={field.inputId}`, text `field.label`) above a `SecretInput`
  (`id={field.inputId}`, `value={credentials[field.provider]}`,
  `placeholder={field.placeholder}`, `revealLabel`/`concealLabel` from the
  field, `onChange` → `onCredentialsChange(setCredential(credentials,
  field.provider, event.target.value))`).
- Below the rows: the persistence notice — a `<p role="note">` whose text is
  exactly `workbenchContent.settings.persistenceNotice`.
- **Footer** — two buttons:
  - `Clear all keys` (`Button` `variant="outline" size="sm"`), disabled when
    `configuredCount(credentials) === 0`, `onClick` →
    `onCredentialsChange(emptyCredentials)`. It does not close the drawer.
  - `Done` (`Button` `size="sm"`, default variant), `onClick` → `onClose()`.

Because the drawer unmounts its contents when closed, every `SecretInput`
remounts masked on reopen (reveal state is never remembered) while the key
values themselves persist — they live in `Workbench` state.

### 3.6 Header trigger (`workbench-header.tsx`)

`WorkbenchHeader` gains required props
`{ keyCount: number; onOpenSettings: () => void }`:

- A `Button` (`variant="outline" size="sm"`, `type="button"`) whose
  accessible name is exactly `workbenchContent.settings.triggerLabel`
  ("API keys"). It takes over the `ml-auto` slot; the GitHub link stays
  last, unchanged.
- When `keyCount > 0` the button also renders a count badge: a `span` with
  `aria-hidden="true"` showing `String(keyCount)` (so the accessible name
  stays exactly "API keys"). No badge element is rendered when
  `keyCount === 0`.
- The trigger stays **enabled during a run** — keys are read only at
  request-build time, so editing mid-run is harmless.

### 3.7 State & data flow (`workbench.tsx`)

- `const [credentials, setCredentials] = useState<CredentialsState>(emptyCredentials);`
- `const [settingsOpen, setSettingsOpen] = useState(false);`
- Header: `keyCount={configuredCount(credentials)}`,
  `onOpenSettings={() => setSettingsOpen(true)}`.
- `SettingsDrawer` rendered as a sibling of the existing layout, controlled
  by `settingsOpen` / `setSettingsOpen(false)` / `credentials` /
  `setCredentials`.
- `handleRun` builds the request:

  ```ts
  const creds = toProviderCredentials(credentials);
  const request: AgentRunRequest = {
    brief,
    ...toRunConfig(selection),
    ...(creds === undefined ? {} : { credentials: creds }),
  };
  ```

  This is the **only** place credentials leave React state, and only inside
  the `AgentRunRequest` contract shape. With no keys configured the payload
  is byte-identical to Milestone B/C behavior (no `credentials` property) —
  the existing Milestone C payload tests must keep passing unchanged.
- Nothing is ever written to `localStorage`, `sessionStorage`,
  `document.cookie`, or any logger. Keys never appear in trace events or
  the JSON tab (those render the server's `AgentRunResult`, which never
  contains credentials per the contract's documented invariant).

### 3.8 Contract types used

| Type / schema | Where |
| --- | --- |
| `ProviderId` (`@repo/contracts`) | `CredentialsState` keys, `CREDENTIAL_FIELDS` |
| `ProviderCredentials` (`@repo/contracts`) | return type of `toProviderCredentials` |
| `AgentRunRequest` (`@repo/contracts`) | request assembly in `workbench.tsx` (unchanged shape, now with `credentials`) |
| `providerCredentialsSchema` (`lib/schemas.ts`) | form-state boundary check asserted in tests (AC4) |
| `agentRunRequestSchema` (`lib/schemas.ts`) | already validates the full body server-side — unchanged |

---

## 4. Design direction

References distilled (21st.dev: shadcn/vaul-style drawers, HeroUI drawer
"with-form" placement demos, HeroUI input-group password/API-key suffix
toggles, charcoal-ink dense dashboard shells). No external assets, fonts,
images, or CDN references — tokens and lucide icons only. Both themes come
free from the existing token set in `packages/ai/src/styles/globals.css`.

- **Layout.** Right-side sheet: full-height panel, `w-full max-w-md`,
  `border-l border-border bg-background shadow-lg`, over a `bg-black/50`
  scrim. Vertical flex: header / scrollable body (`flex-1 overflow-y-auto`)
  / pinned footer. Header and footer separated with `border-b` /
  `border-t border-border`; horizontal padding `px-5`, vertical `py-4`.
  The sheet reads as a focused tool panel, matching the workbench's dense
  rail-and-border idiom, not a marketing modal.
- **Hierarchy.** Title `text-sm font-semibold` (same weight family as the
  rail's section headings); description `mt-1 text-sm text-muted-foreground`.
  Field rows stack with `space-y-5`; each row is `space-y-1.5` with a
  `text-xs font-medium` label over the input — identical rhythm to the
  existing Scenario/Strategy rows so the drawer feels native to the app.
- **Inputs.** `h-9` fields, `font-mono text-sm` values (keys are code-like
  data; monospace matches the wordmark and JSON tab tone), placeholder in
  `text-muted-foreground` showing the provider's key prefix (`sk-ant-…`).
  Trailing ghost icon toggle `size-7` (`Eye`/`EyeOff`, `size-4`,
  `text-muted-foreground hover:text-foreground`) inside the field's right
  edge; input gets `pr-9` so text never collides.
- **Persistence notice.** A quiet, always-visible note — not a dismissible
  toast: `rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs
  leading-relaxed text-muted-foreground`, placed after the field list.
  Security posture is presented as a calm fact, not a warning banner (no
  destructive/amber colors).
- **Footer.** `flex items-center justify-between`: "Clear all keys"
  (`variant="outline" size="sm"`) left, "Done" (primary, `size="sm"`)
  right. Primary action sits nearest the screen edge.
- **Header trigger.** Compact `variant="outline" size="sm"` button in the
  `h-14` header; the count badge is a `size-4` (min-width) rounded-full
  `bg-primary text-primary-foreground text-[10px] font-medium` chip —
  the same "small semantic chip" tone as `StatusPill`, signalling state at
  a glance without shouting.
- **Motion/tone.** No entrance animation required (keep it instant and
  testable); rely on the scrim + border for depth. Dark mode needs no
  bespoke styles beyond the tokens already used (`bg-background`,
  `border-border`, `bg-muted/40`, `dark:bg-input/30` on inputs).

---

## 5. Acceptance criteria

Every criterion is verifiable with Vitest + Testing Library in jsdom using
semantic queries (roles, accessible names, labels, text). No real browser,
network, screenshots, or pixel comparisons. "The drawer" below means the
element with `role="dialog"`; scope queries inside it with `within(...)`.

**Content & pure logic**

- **AC1** — `workbenchContent.settings` exposes exactly the seven strings
  pinned in §3.1 (`triggerLabel`, `title`, `description`,
  `persistenceNotice`, `closeLabel`, `clearAllButton`, `doneButton`), each
  matching its pinned value verbatim.
- **AC2** — `CREDENTIAL_FIELDS` has five entries whose `provider` order
  equals the order of `PROVIDERS` from `lib/provider-config.ts`, and whose
  `inputId`, `label`, `placeholder`, `revealLabel`, and `concealLabel`
  match §3.2's table exactly (e.g. the `anthropic` entry is
  `workbench-key-anthropic` / `Anthropic API key` / `sk-ant-…` /
  `Show Anthropic API key` / `Hide Anthropic API key`).
- **AC3** — `emptyCredentials` maps all five providers to `""`;
  `setCredential(state, p, v)` returns a new object with only `p` changed
  and does not mutate its input; `configuredCount` returns 0 for
  `emptyCredentials`, does not count a whitespace-only value (`"   "`), and
  counts each provider with a non-blank value once.
- **AC4** — `toProviderCredentials`: returns `undefined` for
  `emptyCredentials` and for a state whose values are all blank/whitespace;
  for a state with `openai: "  sk-a  "` and `google: "g-key"` (others `""`)
  it returns exactly `{ openai: "sk-a", google: "g-key" }` (trimmed, no
  other properties); every non-`undefined` result parses successfully with
  `providerCredentialsSchema` from `lib/schemas.ts`.

**`@repo/ai` components (in isolation)**

- **AC5** — `Drawer` with `open={false}` renders no dialog
  (`queryByRole("dialog")` is null) and none of its title/children text;
  with `open={true}` it renders a `role="dialog"` element whose accessible
  name is the `title` prop and whose accessible description is the
  `description` prop.
- **AC6** — In an open `Drawer`: a button whose accessible name is the
  `closeLabel` prop calls `onClose` when clicked; pressing Escape (keyboard
  event reaching the dialog) calls `onClose`; `children` and `footer`
  content are rendered inside the dialog.
- **AC7** — When `Drawer` opens, focus is on the dialog element
  (`expect(screen.getByRole("dialog")).toHaveFocus()`).
- **AC8** — `SecretInput` labeled "Test key" (external `Label htmlFor` +
  `id`): `getByLabelText("Test key")` finds an input with
  `type="password"`; typing updates its value; a button named by
  `revealLabel` is present; clicking it switches the input to
  `type="text"` and the button's accessible name to `concealLabel`;
  clicking again restores `type="password"` and the `revealLabel` name.

**Workbench integration (rendering `WorkbenchPage` in jsdom)**

- **AC9** — The banner contains a button whose accessible name is exactly
  "API keys"; no dialog exists initially; clicking the button opens a
  dialog named "API keys" that contains the description text and a
  `role="note"` element whose text is exactly "API credentials are sent
  only with the execution request and are not persisted by the
  application.".
- **AC10** — The open drawer contains exactly five textboxes-by-label:
  `OpenAI API key`, `Anthropic API key`, `Google API key`, `xAI API key`,
  `OpenRouter API key` (in that DOM order), each with `type="password"`,
  empty value, and its pinned placeholder from §3.2.
- **AC11** — Clicking "Show Anthropic API key" switches only the Anthropic
  input to `type="text"` (the other four stay `type="password"`) and the
  toggle's name becomes "Hide Anthropic API key".
- **AC12** — Values survive close/reopen and the trigger shows a count:
  initially the trigger contains no digit text (`within(trigger)
  .queryByText(/^\d+$/)` is null); after typing keys into two providers and
  clicking "Done" the dialog is gone and the trigger contains the text
  "2"; reopening shows both inputs still holding the typed values (masked
  again).
- **AC13** — "Clear all keys" is disabled while no key is configured;
  after typing a key it is enabled; clicking it empties all five inputs,
  becomes disabled again, keeps the drawer open, and the trigger badge
  digit disappears after closing.
- **AC14** — Run payload with credentials: with `"  sk-test-openai  "`
  typed into OpenAI and `"sk-ant-test"` into Anthropic (drawer then
  closed), running a brief POSTs to `/api/agent/run` a JSON body whose
  `credentials` equals exactly
  `{ openai: "sk-test-openai", anthropic: "sk-ant-test" }` — trimmed and
  with no other provider properties — alongside the usual `brief` and
  strategy fields.
- **AC15** — Run payload without credentials: with no keys ever entered,
  the POSTed body deep-equals `{ brief, strategy: "balanced" }` — the
  `credentials` property is absent, preserving Milestone C's exact
  payloads.
- **AC16** — Storage isolation: with spies installed on
  `Storage.prototype.setItem` before rendering, the full flow (open drawer
  → type keys → close → run) never calls `setItem` on either storage, and
  `document.cookie` remains `""` afterwards.
- **AC17** — Escape closes the drawer from the page (dialog removed from
  the DOM, "API keys" trigger still present), and reopening afterwards
  still shows the previously typed values — proving key state lives in
  `Workbench`, not in the drawer.

---

## 6. Test guidance

Test files (all match `**/*.{test,spec}.{ts,tsx}`; import
`describe`/`it`/`expect`/`vi` from `vitest` explicitly — no globals). All
components under test are client components, sync-renderable in jsdom.

| File | Covers | Notes |
| --- | --- | --- |
| `apps/web/lib/workbench-content.test.ts` (**extend existing**) | AC1 | Add a `describe` for the `settings` section; import `workbenchContent` from `@/lib/workbench-content`. |
| `apps/web/lib/credentials.test.ts` (**new**) | AC2–AC4 | Import `CREDENTIAL_FIELDS`, `emptyCredentials`, `setCredential`, `configuredCount`, `toProviderCredentials` from `@/lib/credentials`; `PROVIDERS` from `@/lib/provider-config`; `providerCredentialsSchema` from `@/lib/schemas`. Pure unit tests, no DOM. |
| `packages/ai/src/components/drawer.test.tsx` (**new**) | AC5–AC7 | Import `{ Drawer }` from `@repo/ai/components/drawer` (the package vitest alias maps `@repo/ai` → `src`; file must live under `src/` to match the package's include glob). Use `render`/`screen` from `@testing-library/react`, `userEvent` for clicks, `user.keyboard("{Escape}")` for the escape path (focus is already on the dialog per AC7). Accessible name/description via `toHaveAccessibleName` / `toHaveAccessibleDescription` from jest-dom (wired in `vitest.setup.ts`). |
| `packages/ai/src/components/secret-input.test.tsx` (**new**) | AC8 | Import `{ SecretInput }` from `@repo/ai/components/secret-input` and `{ Label }` from `@repo/ai/components/label`; render `<Label htmlFor="k">Test key</Label><SecretInput id="k" … />` in a small controlled wrapper so typing works. |
| `apps/web/app/workbench/page.test.tsx` (**extend existing**) | AC9–AC17 | Add a clearly-marked "Milestone D" block of `describe`s. Reuse the file's existing fixtures and fetch-stub helpers (`stubFetchResolving`, `failedFixture`) for AC14/AC15. Import `workbenchContent` and `CREDENTIAL_FIELDS` for names/placeholders. |

Query notes for the tester:

- **Password inputs have no ARIA role** — `getByRole("textbox")` will NOT
  find them. Use `getByLabelText("OpenAI API key")` (label association via
  `htmlFor`/`id`) and assert `toHaveAttribute("type", "password")`.
- Scope drawer queries with
  `within(screen.getByRole("dialog"))`; scope trigger-badge queries with
  `within(screen.getByRole("button", { name: "API keys" }))`.
- The count badge is `aria-hidden`, so assert it via text
  (`getByText("2")` inside the trigger), never via the trigger's accessible
  name — the name must remain exactly "API keys".
- For AC14/AC15 parse the fetch mock's `init.body` with `JSON.parse` and
  use `toEqual` for exact deep equality (mirrors the existing Milestone C
  payload tests).
- For AC16: `const spy = vi.spyOn(Storage.prototype, "setItem")` before
  `render`, assert `spy` not called after the flow, and
  `expect(document.cookie).toBe("")`. Restore with `vi.restoreAllMocks()`
  in `afterEach`.
- Do not test overlay-click closing (the overlay is `aria-hidden` by
  design); Escape, the close button, and "Done" are the covered close
  paths.
- Milestone C's existing payload/lockout tests must continue to pass — do
  not modify them; Milestone D changes are purely additive to the page.
