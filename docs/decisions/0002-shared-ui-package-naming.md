# 0002 — Shared UI package stays `packages/ui`

**Status**: accepted · **Date**: 2026-08-12

## Context

The repo was seeded from a Turborepo + shadcn/ui template that ships the
shared component library as `packages/ui` (`@repo/ui`). Early in the
workbench lane the package was renamed to `packages/ai` following a
misread direction; the intended name was always the template's `ui`.

## Decision

The package lives at `packages/ui` as `@repo/ui` — the brief rename to
`packages/ai` was reverted the same day. Style (new-york, neutral base,
CSS variables) and the unified `radix-ui` dependency are unchanged from
the template. The package holds only reusable presentational components
(Button, Badge, Card, Tabs, Drawer, StatusPill, GraphNode, TraceRow,
ScoreBar, …) plus `cn()` and pure formatters; app composition stays in
`apps/web`.

The unused `apps/docs` template app was removed at the same time.

## Consequences

- Shared components import as `@repo/ui/components/<name>`; utils as
  `@repo/ui/lib/utils`.
- shadcn CLI additions work via the aliases in `apps/web/components.json`
  and `packages/ui/components.json`.
- The workspace has one Next.js app (`apps/web`); ports and turbo tasks
  no longer start a placeholder docs app.
