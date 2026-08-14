/**
 * The runtime lane ships @repo/contracts, @repo/model-registry, and
 * @repo/mastra-runtime as TypeScript source whose internal imports use NodeNext
 * `.js` specifiers (`export * from "./request.js"`). Turbopack maps those onto
 * the `.ts` files only when the project tsconfig declares NodeNext resolution,
 * so the bundler is pointed at `tsconfig.turbopack.json`.
 *
 * That config exists for module resolution only — the app cannot type check
 * under NodeNext (path aliases and `next/font/local` do not resolve there) —
 * so the build-time type check is off and `pnpm check-types`
 * (`next typegen && tsc --noEmit` against `tsconfig.json`) stays the gate.
 *
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  typescript: {
    tsconfigPath: "tsconfig.turbopack.json",
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
