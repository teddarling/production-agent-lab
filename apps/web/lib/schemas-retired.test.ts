import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Milestone J — AC1: the local Zod mirror is retired.
 *
 * `@repo/contracts` is Zod-first, so the app parses at its boundaries with the
 * contract schemas. The mirror file must be gone; that the boundary code
 * compiles against `@repo/contracts` is enforced by the typecheck gate.
 */

describe("J-AC1: apps/web/lib/schemas.ts is deleted", () => {
  it("J-AC1: the local Zod mirror file does not exist", () => {
    const mirror = path.join(import.meta.dirname, "schemas.ts");

    expect(existsSync(mirror)).toBe(false);
  });
});
