# `@repo/contracts`

This package is the runtime and compile-time boundary shared by the workbench and
agent runtime. Zod schemas are authoritative; exported TypeScript types are
inferred from those schemas so runtime validation and static types cannot drift.

Only the package root is public. Import contracts from `@repo/contracts`, not
from internal source modules.

## Semantics

- Objects reject unknown fields at every documented boundary.
- User-provided text is trimmed and empty text is rejected.
- Trace metadata accepts JSON-safe values only. Credentials and executable
  action payloads are deliberately outside the trace and result contracts.
- Run results are a discriminated union. Completed and approval-required runs
  include output; failed runs include an error. Every result includes usage and
  trace data.
- Approval-required results contain at least one descriptive proposed action.
  They do not authorize or execute that action.
- Eval scores are finite values from 0 through 1. A summary cannot report more
  failures than cases.

## Frozen contract policy

These contracts are frozen shared interfaces. Do not change schema fields,
validation semantics, exported names, or vocabulary values as an incidental part
of feature work. A proposed change must stop normal implementation work and be
documented for both consumers, including its compatibility impact and migration
plan, before this package is modified.
