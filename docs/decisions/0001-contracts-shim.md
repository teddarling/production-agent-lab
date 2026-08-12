# 0001 — Temporary `packages/contracts-shim`

**Status**: superseded (2026-08-12) · **Date**: 2026-08-12

## Context

The shared contract (`AgentRunRequest`, `AgentRunResult`, `TraceEvent`,
`SolutionArchitecture`, `EvalSummary`, …) is frozen and owned by the runtime
team. At the time the workbench lane started, their `packages/contracts` had
not landed, so this lane briefly carried a verbatim mirror in
`packages/contracts-shim` to stay unblocked.

## Resolution

`packages/contracts` (`@repo/contracts`, types-only by design) landed on
`main` the same day and was merged into this branch. The shim was deleted;
all imports now point at `@repo/contracts`.

The Zod schemas that lived in the shim moved to `apps/web/lib/schemas.ts` —
the web boundary is where runtime validation happens, and the contracts
package intentionally has no runtime dependencies. Each schema remains
`satisfies z.ZodType<ContractType>`, so any drift from the frozen contract
fails typecheck.
