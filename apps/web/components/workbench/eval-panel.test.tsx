import type { EvalSummary } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { EvalPanel } from "@/components/workbench/eval-panel";

/**
 * Milestone H — AC10–AC14: the Evals tab surface over an `EvalSummary`.
 *
 * Everything is queried semantically inside the panel's region so text that
 * also appears elsewhere can never satisfy an assertion by accident.
 */

const demoSummary = roofingDemoRun.evalSummary;

if (demoSummary === undefined) {
  throw new Error("The roofing recorded run is missing its eval summary");
}

const FAILURES = [
  {
    caseId: "brief-007",
    reason: "Implementation plan omitted a rollout and change-management phase.",
  },
  {
    caseId: "brief-011",
    reason: "Integration list missed the client's existing accounting system.",
  },
] as const;

const region = () => screen.getByRole("region", { name: "Eval results" });

const normalize = (value: string | null): string =>
  (value ?? "").replace(/\s+/g, " ").trim();

/**
 * Matches the innermost element whose whole text content equals `expected` —
 * so a value composed of several text nodes (badge, dataset meta) still
 * resolves to a single element.
 */
const exactText =
  (expected: string) =>
  (_content: string, element: Element | null): boolean => {
    if (element === null) {
      return false;
    }

    return (
      normalize(element.textContent) === expected &&
      !Array.from(element.children).some(
        (child) => normalize(child.textContent) === expected,
      )
    );
  };

const failuresToggle = () =>
  within(region()).getByRole("button", { name: "2 failing cases" });

const queryFailuresList = () =>
  within(region()).queryByRole("list", { name: "Failing cases" });

describe("H-AC10: EvalPanel header stats", () => {
  it("H-AC10: shows the overall score, the baseline, the delta badge, and the dataset meta", () => {
    render(<EvalPanel summary={demoSummary} />);

    const panel = region();

    expect(within(panel).getByText("90%")).toBeVisible();
    expect(within(panel).getByText("Overall score")).toBeVisible();
    expect(within(panel).getByText("86%")).toBeVisible();
    expect(within(panel).getByText("Baseline")).toBeVisible();
    expect(
      within(panel).getByText(exactText("+4.0 pts vs baseline")),
    ).toBeVisible();
    expect(
      within(panel).getByText(
        exactText("solution-architect-briefs-v1 · 12 cases"),
      ),
    ).toBeVisible();
  });
});

describe("H-AC11: EvalPanel metric bars", () => {
  it("H-AC11: renders one bar per metric, in order, with the scored percent", () => {
    render(<EvalPanel summary={demoSummary} />);

    const metrics = within(region()).getByRole("list", {
      name: "Metric scores",
    });
    const rows = within(metrics).getAllByRole("listitem");

    expect(rows).toHaveLength(4);

    const expected: ReadonlyArray<readonly [string, string]> = [
      ["Completeness", "92"],
      ["Groundedness", "88"],
      ["Structure", "96"],
      ["Actionability", "85"],
    ];

    expected.forEach(([label, valueNow], index) => {
      const row = rows[index];
      if (row === undefined) {
        throw new Error(`Expected a metric row at index ${String(index)}`);
      }

      expect(within(row).getByRole("progressbar", { name: label })).toHaveAttribute(
        "aria-valuenow",
        valueNow,
      );
    });
  });
});

describe("H-AC12: failures are collapsed by default", () => {
  it("H-AC12: renders a collapsed toggle and no failures list or reasons", () => {
    render(<EvalPanel summary={demoSummary} />);

    expect(failuresToggle()).toHaveAttribute("aria-expanded", "false");
    expect(queryFailuresList()).toBeNull();
    expect(screen.queryByText(FAILURES[0].reason)).toBeNull();
    expect(screen.queryByText(FAILURES[1].reason)).toBeNull();
  });
});

describe("H-AC13: failures expand and collapse", () => {
  it("H-AC13: clicking the toggle reveals the failing cases, clicking again hides them", async () => {
    const user = userEvent.setup();
    render(<EvalPanel summary={demoSummary} />);

    await user.click(failuresToggle());

    expect(failuresToggle()).toHaveAttribute("aria-expanded", "true");

    const list = queryFailuresList();
    if (list === null) {
      throw new Error("Expected the failing cases list to be revealed");
    }

    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);

    rows.forEach((row, index) => {
      const failure = FAILURES[index];
      if (failure === undefined) {
        throw new Error(`Unexpected failure row at index ${String(index)}`);
      }

      expect(row).toHaveTextContent(failure.caseId);
      expect(row).toHaveTextContent(failure.reason);
    });

    await user.click(failuresToggle());

    expect(failuresToggle()).toHaveAttribute("aria-expanded", "false");
    expect(queryFailuresList()).toBeNull();
  });
});

describe("H-AC14: EvalPanel variants", () => {
  it("H-AC14: a summary with no failures states so and renders no toggle", () => {
    const clean: EvalSummary = { ...demoSummary, failures: [] };
    render(<EvalPanel summary={clean} />);

    const panel = region();

    expect(
      within(panel).getByText("No failing cases in this eval run."),
    ).toBeVisible();
    expect(within(panel).queryByRole("button")).toBeNull();
  });

  it("H-AC14: a summary with no baseline omits the baseline stat and the delta badge", () => {
    const { baselineScore: _baselineScore, ...withoutBaseline } = demoSummary;
    render(<EvalPanel summary={withoutBaseline} />);

    const panel = region();

    expect(within(panel).queryByText("Baseline")).toBeNull();
    expect(within(panel).queryByText(/vs baseline/)).toBeNull();
  });
});
