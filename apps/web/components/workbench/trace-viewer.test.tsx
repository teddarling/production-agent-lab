import { roofingDemoRun } from "@repo/demo-data";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TraceViewer } from "@/components/workbench/trace-viewer";

/**
 * Milestone G — AC10–AC13: the trace viewer composition over the recorded run.
 *
 * The viewer is queried semantically: the region by its accessible name, the
 * list within it, and the rows within the list — so text that also appears
 * elsewhere on the page can never satisfy an assertion by accident.
 */

const trace = roofingDemoRun.result.trace;

const traceRegion = () => screen.getByRole("region", { name: "Run trace" });

const traceRows = () =>
  within(
    within(traceRegion()).getByRole("list", { name: "Trace events" }),
  ).getAllByRole("listitem");

const rowContaining = (rows: readonly HTMLElement[], text: string) => {
  const row = rows.find((candidate) => candidate.textContent?.includes(text));
  if (row === undefined) {
    throw new Error(`No trace row containing ${text}`);
  }
  return row;
};

const indexOfRow = (rows: readonly HTMLElement[], text: string) =>
  rows.findIndex((candidate) => candidate.textContent?.includes(text));

describe("G-AC10: viewer structure", () => {
  it("G-AC10: renders one listitem per trace event inside the named region and list", () => {
    render(<TraceViewer trace={trace} />);

    expect(traceRows()).toHaveLength(trace.length);
  });

  it("G-AC10: renders the region, the zero summary, and no rows for an empty trace", () => {
    render(<TraceViewer trace={[]} />);

    expect(traceRegion()).toBeInTheDocument();
    expect(screen.getByText("0 events · 0 ms")).toBeVisible();
    expect(
      within(traceRegion()).queryAllByRole("listitem"),
    ).toHaveLength(0);
  });
});

describe("G-AC11: viewer content over the recorded trace", () => {
  it("G-AC11: shows the summary line", () => {
    render(<TraceViewer trace={trace} />);

    expect(
      within(traceRegion()).getByText(
        `${String(trace.length)} events · 17.1 s`,
      ),
    ).toBeVisible();
  });

  it("G-AC11: the first and last rows carry their timestamps, labels, and duration", () => {
    render(<TraceViewer trace={trace} />);

    const rows = traceRows();
    const first = rows.at(0);
    const last = rows.at(-1);

    expect(first).toHaveTextContent("14:03:12.000");
    expect(first).toHaveTextContent("Run accepted");
    expect(last).toHaveTextContent("14:03:29.052");
    expect(last).toHaveTextContent("Run completed after human approval");
    expect(last).toHaveTextContent("17.1 s");
  });

  it("G-AC11: shows model chips and completion durations on the rows that have them", () => {
    render(<TraceViewer trace={trace} />);

    const rows = traceRows();
    const modelRows = rows.filter(
      (row) =>
        within(row).queryByText("anthropic · claude-sonnet-4-5") !== null,
    );

    expect(modelRows.length).toBeGreaterThan(0);
    expect(rowContaining(rows, "Intake agent completed")).toHaveTextContent(
      "2.7 s",
    );
  });
});

describe("G-AC12: parallel architect starts interleave", () => {
  it("G-AC12: all three starts appear before the first architect completion", () => {
    render(<TraceViewer trace={trace} />);

    const rows = traceRows();
    const aiStarted = indexOfRow(rows, "AI architect started");
    const automationStarted = indexOfRow(rows, "Automation architect started");
    const integrationStarted = indexOfRow(
      rows,
      "Integration architect started",
    );
    const aiCompleted = indexOfRow(rows, "AI architect completed");

    expect(aiStarted).toBeGreaterThanOrEqual(0);
    expect(aiStarted).toBeLessThan(automationStarted);
    expect(aiStarted).toBeLessThan(integrationStarted);
    expect(automationStarted).toBeLessThan(aiCompleted);
    expect(integrationStarted).toBeLessThan(aiCompleted);
  });
});

describe("G-AC13: the fallback sequence is visibly distinct", () => {
  it("G-AC13: the fallback row carries the badge and the detail line", () => {
    render(<TraceViewer trace={trace} />);

    const fallbackRow = rowContaining(
      traceRows(),
      "Anthropic rate limited (429) — falling back to OpenAI gpt-5.1",
    );

    expect(within(fallbackRow).getByText("Fallback")).toBeVisible();
    expect(
      within(fallbackRow).getByText(
        "429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1",
      ),
    ).toBeVisible();
  });

  it("G-AC13: the following request row shows the fallback provider and model", () => {
    render(<TraceViewer trace={trace} />);

    const requestRow = rowContaining(traceRows(), "Requesting openai gpt-5.1");

    expect(within(requestRow).getByText("openai · gpt-5.1")).toBeVisible();
  });
});
