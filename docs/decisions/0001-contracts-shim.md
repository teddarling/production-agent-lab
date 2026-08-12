# 0001 — Temporary `packages/contracts-shim`

**Status**: accepted (temporary) · **Date**: 2026-08-12

## Context

The shared contract (`AgentRunRequest`, `AgentRunResult`, `TraceEvent`,
`SolutionArchitecture`, `EvalSummary`, …) is frozen and owned by the runtime
team, which will publish it as `packages/contracts`. That package has not
landed yet, and the workbench lane must not create it — but every workbench
surface types against the contract.

## Decision

Carry a verbatim mirror of the frozen interfaces in
`packages/contracts-shim` (`@repo/contracts-shim`), plus Zod schemas derived
from them (each schema is `satisfies z.ZodType<ContractType>`, so any drift
from the frozen shapes fails typecheck). All workbench code imports the
contract exclusively from this one package.

## Consequences

- The workbench builds and tests without the runtime lane.
- When `packages/contracts` lands: swap `@repo/contracts-shim` imports to the
  real package, relocate the Zod schemas per team decision, delete the shim.
  Single-package blast radius by construction.
- The shim must never gain surface beyond the frozen contract + schemas.
