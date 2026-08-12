import { expect, expectTypeOf, it } from "vitest";

import packageMetadata from "../package.json" with { type: "json" };

it("declares the contracts package as side-effect free", () => {
  expect(packageMetadata.sideEffects).toBe(false);
  expectTypeOf(packageMetadata.sideEffects).toEqualTypeOf<boolean>();
});
