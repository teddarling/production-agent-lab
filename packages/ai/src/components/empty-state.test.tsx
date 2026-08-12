import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EmptyState } from "@repo/ai/components/empty-state";

/**
 * Milestone B — AC21: the EmptyState presentational primitive.
 */

describe("AC21: EmptyState", () => {
  it("AC21: renders the title and description as visible text inside the empty-state slot", () => {
    const { container } = render(
      <EmptyState title="No data" description="Nothing to show yet." />,
    );

    const root = container.querySelector('[data-slot="empty-state"]');
    expect(root).not.toBeNull();

    const scope = within(root as HTMLElement);
    expect(scope.getByText("No data")).toBeVisible();
    expect(scope.getByText("Nothing to show yet.")).toBeVisible();

    expect(screen.getByText("No data")).toBeVisible();
    expect(screen.getByText("Nothing to show yet.")).toBeVisible();
  });
});
