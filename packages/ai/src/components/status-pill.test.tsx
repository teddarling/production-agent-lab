import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatusPill } from "@repo/ai/components/status-pill";

/**
 * Milestone B — AC20: the StatusPill presentational primitive.
 */

const DEFAULT_LABELS = [
  ["idle", "Idle"],
  ["waiting", "Waiting"],
  ["running", "Running"],
  ["completed", "Completed"],
  ["failed", "Failed"],
  ["approval", "Approval"],
] as const;

describe("AC20: StatusPill", () => {
  it.each(DEFAULT_LABELS)(
    "AC20: status %s renders the default label %s and data-status",
    (status, label) => {
      const { container } = render(<StatusPill status={status} />);

      const pill = container.querySelector('[data-slot="status-pill"]');
      expect(pill).not.toBeNull();
      expect(pill).toHaveAttribute("data-status", status);
      expect(pill).toHaveTextContent(label);
      expect(screen.getByText(label)).toBeVisible();
    },
  );

  it("AC20: an explicit label overrides the default label", () => {
    const { container } = render(
      <StatusPill status="running" label={"Running…"} />,
    );

    const pill = container.querySelector('[data-slot="status-pill"]');
    expect(pill).not.toBeNull();
    expect(pill).toHaveAttribute("data-status", "running");
    expect(pill).toHaveTextContent("Running…");
    expect(screen.getByText("Running…")).toBeVisible();
    expect(screen.queryByText("Running")).toBeNull();
  });
});
