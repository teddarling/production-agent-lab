# @repo/contracts-shim

**TEMPORARY package.** The canonical `packages/contracts` is owned by the runtime
team and has not landed yet. This shim carries a verbatim mirror of the frozen
contract interfaces (see `docs/decisions/0001-contracts-shim.md`) plus Zod
schemas derived from them, so the workbench side can build against typed
boundaries in the meantime.

When `packages/contracts` lands:

1. Replace every `@repo/contracts-shim` import with the real contracts package.
2. Move `src/schemas.ts` wherever the team decides validation schemas live.
3. Delete this package.

Do not add anything here beyond the frozen contract surface and its schemas.
