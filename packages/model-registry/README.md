# `@repo/model-registry`

`@repo/model-registry` turns a logical model strategy into ordered Vercel AI
SDK `LanguageModel` candidates. It supports OpenAI, Anthropic, Google Gemini,
xAI, and OpenRouter without introducing another model abstraction.

Import the public API from `@repo/model-registry`. Internal source modules are
not package entrypoints.

## Resolution semantics

- Strategy resolution preserves the published fallback order and skips
  providers without credentials.
- A provider override returns only that provider's recommendation for the
  selected strategy. Supplying a model override also requires a provider
  override and returns only that explicit model.
- Request credentials take precedence for their matching provider. Other
  providers may still use environment credentials.
- Passing `options.environment` replaces the ambient process environment; an
  empty object intentionally makes all ambient credentials unavailable.
- Blank request credentials are invalid. Blank environment credentials are
  treated as unavailable.
- Resolution constructs provider-specific AI SDK models but makes no model or
  network request. It does not execute fallbacks, cache providers, or log.
- Errors expose only fixed safe messages and an optional provider identifier.
  Provider SDK errors and credentials are never attached or serialized.

Credentials are used only to construct call-scoped provider instances. This
package does not persist them.
