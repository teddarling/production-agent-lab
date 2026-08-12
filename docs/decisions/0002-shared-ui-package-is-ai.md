# 0002 — Shared UI package renamed `packages/ui` → `packages/ai`

**Status**: accepted · **Date**: 2026-08-12

## Context

The repo was seeded from a Turborepo + shadcn/ui template that ships the
shared component library as `packages/ui` (`@repo/ui`). Project direction is
that shared UI lives in `packages/ai`, shadcn + Tailwind CSS v4 based.

## Decision

`git mv packages/ui packages/ai`; package renamed `@repo/ui` → `@repo/ai`;
all imports, shadcn `components.json` aliases, and tsconfig paths updated.
Style (new-york, neutral base, CSS variables) and the unified `radix-ui`
dependency are unchanged from the template.

## Consequences

- Shared components import as `@repo/ai/components/<name>`; utils as
  `@repo/ai/lib/utils`.
- shadcn CLI additions continue to work via the updated aliases in both
  `apps/web/components.json` and `packages/ai/components.json`.
