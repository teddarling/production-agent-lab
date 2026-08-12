import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Drawer } from "@repo/ai/components/drawer";

/**
 * Milestone D — AC5–AC7: the generic right-side Drawer primitive, tested in
 * isolation. Overlay-click closing is deliberately not covered (the overlay is
 * aria-hidden by design); Escape and the close button are the covered paths.
 */

const TITLE = "Drawer title";
const DESCRIPTION = "Drawer description text.";
const CLOSE_LABEL = "Close drawer";
const BODY_TEXT = "Drawer body content";
const FOOTER_TEXT = "Drawer footer content";

const renderDrawer = (open: boolean, onClose = vi.fn()) => {
  render(
    <Drawer
      open={open}
      onClose={onClose}
      title={TITLE}
      description={DESCRIPTION}
      closeLabel={CLOSE_LABEL}
      footer={<button type="button">{FOOTER_TEXT}</button>}
    >
      <p>{BODY_TEXT}</p>
    </Drawer>,
  );
  return onClose;
};

describe("AC5: Drawer open state", () => {
  it("AC5: renders nothing when open is false", () => {
    renderDrawer(false);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.queryByText(DESCRIPTION)).toBeNull();
    expect(screen.queryByText(BODY_TEXT)).toBeNull();
    expect(screen.queryByText(FOOTER_TEXT)).toBeNull();
    expect(screen.queryByRole("button", { name: CLOSE_LABEL })).toBeNull();
  });

  it("AC5: renders a dialog named and described by its props when open", () => {
    renderDrawer(true);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAccessibleName(TITLE);
    expect(dialog).toHaveAccessibleDescription(DESCRIPTION);
  });
});

describe("AC6: Drawer close paths and content", () => {
  it("AC6: the close button named by closeLabel calls onClose", async () => {
    const user = userEvent.setup();
    const onClose = renderDrawer(true);

    await user.click(screen.getByRole("button", { name: CLOSE_LABEL }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("AC6: pressing Escape calls onClose", async () => {
    const user = userEvent.setup();
    const onClose = renderDrawer(true);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("AC6: children and footer content render inside the dialog", () => {
    renderDrawer(true);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(BODY_TEXT)).toBeVisible();
    expect(
      within(dialog).getByRole("button", { name: FOOTER_TEXT }),
    ).toBeVisible();
  });
});

describe("AC7: Drawer focus on open", () => {
  it("AC7: focus moves to the dialog element when it opens", () => {
    renderDrawer(true);

    expect(screen.getByRole("dialog")).toHaveFocus();
  });
});
