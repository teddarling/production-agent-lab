# `@repo/contracts`

Shared runtime and compile-time contracts between the web app, agent
orchestration, and evals. This package is the single typed boundary between
those layers.

Zod schemas are authoritative. Exported TypeScript types are inferred from
those schemas so runtime validation and static types cannot drift. Consumers
must import from `@repo/contracts`, not internal source modules.

## These contracts are frozen

**Do not modify them without stopping and documenting why.**

The contracts were frozen before implementation work started so independently
developed packages can build against one stable boundary. If a change is
required:

1. Stop implementation work that depends on the change.
2. Document why the current contract cannot express the requirement and the
   smallest sufficient change.
3. Describe compatibility impact and the migration plan for every consumer.
4. Make the change in a dedicated contracts commit and update every consumer in
   the same integration branch.

Additive changes follow the same process. Convenience alone is not sufficient
motivation.

## Contents

| Contract                                              | Purpose                                                                                  |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `AgentRunRequestSchema` / `AgentRunRequest`           | Brief, model strategy, optional provider/model overrides, and request-scoped credentials |
| `AgentRunResultSchema` / `AgentRunResult`             | Discriminated completed, approval-required, and failed run results                       |
| `SolutionArchitectureSchema` / `SolutionArchitecture` | Structured solution-architecture deliverable                                             |
| `ProposedActionSchema` / `ProposedAction`             | Descriptive consequential action requiring approval                                      |
| `TraceEventSchema` / `TraceEvent`                     | JSON-safe observability events emitted during a run                                      |
| `UsageSummarySchema` / `UsageSummary`                 | Token, duration, and optional cost accounting                                            |
| `EvalSummarySchema` / `EvalSummary`                   | Aggregated results of an eval dataset run                                                |
| Provider and strategy schemas/types                   | Provider selection and request-scoped credentials                                        |

## Semantics

- Objects reject unknown fields at documented runtime boundaries.
- User-provided text is trimmed and empty text is rejected.
- `modelOverride` requires `providerOverride`.
- Trace metadata accepts JSON-safe values only. Credentials and executable
  action payloads are deliberately outside trace and result contracts.
- Completed and approval-required results contain output; failed results contain
  an error. Every result contains usage and trace data.
- Approval-required results contain at least one descriptive proposed action.
  They do not authorize or execute that action.
- Eval scores are finite values from zero through one, and failures cannot
  exceed the number of cases.

`ProviderCredentials` are request-scoped pass-through values. They must never
be persisted, logged, or embedded in trace events.

## Usage

```ts
import {
  AgentRunRequestSchema,
  type AgentRunRequest,
  type AgentRunResult,
} from "@repo/contracts";
```

Add `"@repo/contracts": "workspace:*"` to the consuming package's
dependencies.
