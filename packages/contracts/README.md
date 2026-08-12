# @repo/contracts

Shared type contracts between the web app, agent orchestration, and evals.
This is the single typed boundary between those layers — nothing crosses it
that is not defined here.

## These contracts are frozen

**Do not modify them without stopping and documenting why.**

The contracts were frozen before any implementation work started so that
independently developed packages (UI, orchestration, evals) can build against
a stable boundary without coordinating. If you believe a change is required:

1. Stop implementation work that depends on the change.
2. Document the motivation: what you were building, why the current contract
   cannot express it, and what the smallest sufficient change is.
3. Make the change in a dedicated commit that touches only this package, with
   the motivation in the commit message.
4. Update every consumer in the same PR — a contract change must never leave
   consumers behind.

Additive, backwards-compatible changes (a new optional field, a new event
type) follow the same process. "It was convenient" is not a motivation.

## Contents

| Type                                                   | Purpose                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| `AgentRunRequest`                                      | Input to a run: brief, model strategy, optional overrides and credentials |
| `AgentRunResult`                                       | Output of a run: status, `SolutionArchitecture`, usage, trace             |
| `SolutionArchitecture`                                 | The structured deliverable an agent run produces                          |
| `TraceEvent` / `TraceEventType`                        | Observability events emitted during a run                                 |
| `UsageSummary`                                         | Token, duration, and cost accounting for a run                            |
| `EvalSummary`                                          | Aggregated results of an eval dataset run                                 |
| `ProviderId` / `ModelStrategy` / `ProviderCredentials` | Provider and model selection                                              |

## Rules

- Types only. No runtime code, no dependencies, no build step.
- `ProviderCredentials` are request-scoped pass-through. They must never be
  persisted, logged, or embedded in trace events.

## Usage

```ts
import type { AgentRunRequest, AgentRunResult } from "@repo/contracts";
```

Add `"@repo/contracts": "workspace:*"` to the consuming package's
dependencies.
