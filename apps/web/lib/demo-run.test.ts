import { AgentRunResultSchema, EvalSummarySchema } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { describe, expect, it } from "vitest";

import { workbenchContent } from "@/lib/workbench-content";

/**
 * Milestone E — AC2, AC3 and AC23: the recorded run seen from the web app —
 * the brief it replays, its conformance to the boundary schemas, and the demo
 * copy the workbench renders.
 */

describe("AC2: the recorded brief is the workbench example brief", () => {
  it("AC2: matches workbenchContent.scenario.exampleBrief exactly", () => {
    expect(roofingDemoRun.brief).toBe(
      workbenchContent.scenario.exampleBrief,
    );
  });
});

describe("AC3: the recorded run validates against the contract schemas", () => {
  it("AC3: the result parses with AgentRunResultSchema", () => {
    expect(AgentRunResultSchema.safeParse(roofingDemoRun.result).success).toBe(
      true,
    );
  });

  it("AC3: the eval summary parses with EvalSummarySchema", () => {
    expect(
      EvalSummarySchema.safeParse(roofingDemoRun.evalSummary).success,
    ).toBe(true);
  });
});

describe("AC23: the demo copy section", () => {
  it("AC23: workbenchContent.demo exists", () => {
    expect(workbenchContent.demo).toBeDefined();
  });

  it("AC23: every demo string matches §3.4 exactly", () => {
    const { demo } = workbenchContent;

    expect(demo.tryButton).toBe("Try Recorded Demo");
    expect(demo.panelHeading).toBe("Recorded demo");
    expect(demo.playingNotice).toBe(
      "Replaying a recorded run of the Agency Solution Architect scenario. No API key required.",
    );
    expect(demo.progressLabel).toBe("Demo playback progress");
    expect(demo.feedLabel).toBe("Demo event feed");
    expect(demo.playingPill).toBe("Replaying");
    expect(demo.finishedPill).toBe("Recorded");
    expect(demo.finishedNotice).toBe(
      "Demo complete. The tabs below show the recorded run exactly as a live run would.",
    );
    expect(demo.runLiveButton).toBe("Run Live With Your API Key");
  });
});
