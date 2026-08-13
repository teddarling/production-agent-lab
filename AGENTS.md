This repository is a public engineering portfolio project.

Optimize for:

- production-quality TypeScript (functional style preferred)
- clear architecture
- typed boundaries
- testability
- maintainability
- useful documentation
- visible reliability practices
- use `pnpm` for the package manager.
- prefer catalog packages when used in more than one place.

Do not:

- introduce unnecessary abstractions
- build generic framework layers we do not need
- duplicate Vercel AI SDK functionality
- bypass packages/contracts
- persist user API keys
- commit API credentials
- silently change shared contracts
- mix presentation and agent orchestration

Prefer explicit, boring, understandable code over clever code.

The types in packages/contracts are frozen. Do not modify them without
stopping and documenting why — see packages/contracts/README.md for the
change policy.

This repository will be reviewed by senior engineers.
