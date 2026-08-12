import { describe, expect, it } from "vitest";

import rootPackage from "../../../package.json" with { type: "json" };
import evalsPackage from "../package.json" with { type: "json" };

describe("model eval command manifests", () => {
  it("exposes one root command wired to the eval package entrypoint", () => {
    expect(rootPackage.scripts["eval:model"]).toBe(
      "pnpm --filter @repo/evals eval:model",
    );
    expect(evalsPackage.scripts["eval:model"]).toBe(
      "tsx src/cli/run-model-eval.ts",
    );
  });

  it("leaves the deterministic eval command independently addressable", () => {
    expect(rootPackage.scripts["eval:deterministic"]).toBe(
      "pnpm --filter @repo/evals eval:deterministic",
    );
    expect(evalsPackage.scripts["eval:deterministic"]).toBe(
      "tsx src/cli/run-deterministic-eval.ts",
    );
  });
});
