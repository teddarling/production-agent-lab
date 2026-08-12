import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TraceRow } from "@repo/ui/components/trace-row";

/**
 * Milestone G — AC2, AC3: the reusable presentational trace row.
 *
 * `TraceRow` takes preformatted display strings only — no contract types, no
 * derivation — so every assertion here is about rendering, not about traces.
 * Rows are rendered inside a real `<ol>` so the `listitem` role resolves.
 */

const OPTIONAL_TEXTS = {
  node: "automation-architect",
  model: "anthropic · claude-opus-4-5",
  duration: "8.9 s",
  badge: "Fallback",
  detail: "429 rate_limit · anthropic claude-opus-4-5 → openai gpt-5.1",
} as const;

describe("G-AC2: TraceRow core", () => {
  it("G-AC2: renders a listitem whose text includes the timestamp and label", () => {
    render(
      <ol>
        <TraceRow
          timestamp="14:03:12.000"
          label="Run accepted"
          tone="neutral"
        />
      </ol>,
    );

    const row = screen.getByRole("listitem");

    expect(row).toHaveTextContent("14:03:12.000");
    expect(row).toHaveTextContent("Run accepted");
  });

  it("G-AC2: renders the timestamp inside <time dateTime> when dateTime is given", () => {
    const { container } = render(
      <ol>
        <TraceRow
          timestamp="14:03:12.000"
          dateTime="2026-08-05T14:03:12.000Z"
          label="Run accepted"
          tone="neutral"
        />
      </ol>,
    );

    const time = container.querySelector("time");

    expect(time).not.toBeNull();
    expect(time).toHaveAttribute("datetime", "2026-08-05T14:03:12.000Z");
    expect(time).toHaveTextContent("14:03:12.000");
  });
});

describe("G-AC3: TraceRow optional props", () => {
  it("G-AC3: renders every optional text when the prop is provided", () => {
    render(
      <ol>
        <TraceRow
          timestamp="14:03:16.104"
          label="Anthropic rate limited (429)"
          tone="fallback"
          node={OPTIONAL_TEXTS.node}
          model={OPTIONAL_TEXTS.model}
          duration={OPTIONAL_TEXTS.duration}
          badge={OPTIONAL_TEXTS.badge}
          detail={OPTIONAL_TEXTS.detail}
        />
      </ol>,
    );

    for (const text of Object.values(OPTIONAL_TEXTS)) {
      expect(screen.getByText(text)).toBeVisible();
    }
  });

  it("G-AC3: renders none of the optional texts when the props are omitted", () => {
    render(
      <ol>
        <TraceRow
          timestamp="14:03:12.000"
          label="Run accepted"
          tone="neutral"
        />
      </ol>,
    );

    for (const text of Object.values(OPTIONAL_TEXTS)) {
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it.each([
    ["neutral"],
    ["success"],
    ["fallback"],
    ["approval"],
    ["failure"],
  ] as const)("G-AC3: carries data-tone=%p from the tone prop", (tone) => {
    render(
      <ol>
        <TraceRow timestamp="14:03:12.000" label="Run accepted" tone={tone} />
      </ol>,
    );

    expect(screen.getByRole("listitem")).toHaveAttribute("data-tone", tone);
  });
});
