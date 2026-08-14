# Security

The security posture of Production Agent Lab v0.1, written to match the code on this branch. For how the system is put together, see [architecture.md](architecture.md).

## Scope and threat model

v0.1 is a reference implementation intended to be run locally by the person who cloned it. There is no authentication, no user accounts, no multi-tenancy, and no server-side secret storage. That makes the security story deliberately narrow, and it is worth stating plainly: the one asset worth protecting is the user-supplied provider API key, and the goal is to handle it without ever persisting or leaking it.

Everything else follows from that. The application holds no data it could lose, because it stores nothing.

## Key lifecycle

Keys follow one path, with no branches:

1. **Entered** in the settings drawer, one masked field per provider (`apps/web/components/workbench/settings-drawer.tsx`).
2. **Held** in React component state only — browser memory, for the lifetime of the page.
3. **Shaped** into the contract's `ProviderCredentials` at the moment a run is submitted. `toProviderCredentials` (`apps/web/lib/credentials.ts`) trims each value, drops blank entries, and returns `undefined` when nothing is configured so the request omits the field entirely.
4. **Sent** once, in the `credentials` field of the `AgentRunRequest` POST body, over the same request as the brief.
5. **Used** for that one request only: `apps/web/lib/runtime/live-adapter.ts` passes the validated request to the Mastra runner untouched, and `@repo/model-registry` uses the key solely to construct the provider client for the run. A request credential takes precedence over the corresponding server environment variable (`ANTHROPIC_API_KEY` and friends), which is the fallback for a locally configured machine.
6. **Cleared** on page reload, by design. There is nothing to clear anywhere else.

The drawer says this to the user in two places, and the code matches both:

> Bring your own key. Keys are held in browser memory only and are cleared when the page reloads.

> [!NOTE]
> API credentials are sent only with the execution request and are not persisted by the application.

## What the application never does

- No database. There is no persistence layer of any kind.
- No cookies are set by the application.
- No `localStorage`, no `sessionStorage`, no IndexedDB.
- No analytics, telemetry, or third-party scripts.
- Keys are never logged, never echoed back in a response, and never written to disk.
- Nothing the user enters — brief, configuration, or key — survives a page reload in v0.1.

## Trace and log hygiene

`@repo/contracts` documents the rule at the boundary: `TraceEvent.data` must never contain credentials. Trace events carry provider and model identifiers, statuses, durations, and error codes — never secret material.

On the live path (`apps/web/lib/runtime/live-adapter.ts`), a key never appears in a `TraceEvent`, a response body, or a log: `@repo/model-registry` uses it only to construct the provider client, and the model events the runner emits carry the provider id, model id, and error code alone. The route handler does not log request bodies. When the runner malfunctions, the adapter fails with one fixed message, so neither the brief nor a credential can reach a `500` response.

## Error handling

Boundary failures return a typed `ApiErrorEnvelope` — a machine-readable `code` and a human-readable `message`, plus optional field-level `details` from Zod. Validation details name the offending path and the reason; they never include the submitted values. No error path in the application includes request contents or credentials in a message, a response, or a stack trace surfaced to the client.

## Out of scope

Stated honestly, because implied guarantees are worse than named gaps:

- No rate limiting or abuse protection on `/api/agent/run`.
- No authentication or authorization — anyone who can reach the app can use it.
- No CSP or security-header hardening beyond framework defaults.
- No key encryption at rest, because there is no "at rest" — nothing is stored.
- Provider-side key handling (scoping, rotation, revocation, spend limits) is the provider's domain and the user's responsibility.
- No secret scanning or dependency-audit gate in this lane.

## Reporting

Report a security issue or a claim in this document that does not match the code at <https://github.com/teddarling/production-agent-lab/issues>.
