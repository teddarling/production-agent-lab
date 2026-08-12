import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Label } from "@repo/ai/components/label";
import { SecretInput } from "@repo/ai/components/secret-input";

/**
 * Milestone D — AC8: the masked SecretInput with its reveal toggle, tested in
 * isolation with an external Label for the accessible name.
 */

const REVEAL_LABEL = "Show test key";
const CONCEAL_LABEL = "Hide test key";

function ControlledSecretInput() {
  const [value, setValue] = useState("");

  return (
    <div>
      <Label htmlFor="k">Test key</Label>
      <SecretInput
        id="k"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="sk-…"
        revealLabel={REVEAL_LABEL}
        concealLabel={CONCEAL_LABEL}
      />
    </div>
  );
}

describe("AC8: SecretInput", () => {
  it("AC8: renders a masked input associated with its label", () => {
    render(<ControlledSecretInput />);

    const input = screen.getByLabelText("Test key");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("");
  });

  it("AC8: typing updates the value", async () => {
    const user = userEvent.setup();
    render(<ControlledSecretInput />);

    await user.type(screen.getByLabelText("Test key"), "sk-typed");

    expect(screen.getByLabelText("Test key")).toHaveValue("sk-typed");
  });

  it("AC8: the toggle reveals and re-conceals the value, swapping its name", async () => {
    const user = userEvent.setup();
    render(<ControlledSecretInput />);

    expect(screen.getByLabelText("Test key")).toHaveAttribute(
      "type",
      "password",
    );

    const toggle = screen.getByRole("button", { name: REVEAL_LABEL });
    await user.click(toggle);

    expect(screen.getByLabelText("Test key")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: CONCEAL_LABEL })).toBeVisible();
    expect(screen.queryByRole("button", { name: REVEAL_LABEL })).toBeNull();

    await user.click(screen.getByRole("button", { name: CONCEAL_LABEL }));

    expect(screen.getByLabelText("Test key")).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByRole("button", { name: REVEAL_LABEL })).toBeVisible();
    expect(screen.queryByRole("button", { name: CONCEAL_LABEL })).toBeNull();
  });
});
