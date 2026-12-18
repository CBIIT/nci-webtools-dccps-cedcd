import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Reminder from "./Tooltip";
import { failOnConsoleError } from "../../test/failOnConsoleError";

describe("Reminder tooltip", () => {
  failOnConsoleError();

  it("shows the message on hover and hides it when the pointer leaves", async () => {
    render(
      <Reminder message="Required Field">
        <input aria-label="Cohort name" />
      </Reminder>,
    );
    const input = screen.getByLabelText("Cohort name");

    fireEvent.mouseOver(input);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Required Field");
    expect(tooltip).toHaveClass("tooltip", "bs-tooltip-top", "tooltip-danger");
    expect(tooltip.querySelector(".tooltip-arrow")).not.toBeNull();

    fireEvent.mouseOut(input);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("shows on keyboard focus with the info style", async () => {
    render(
      <Reminder message="Incomplete" info>
        <button type="button">Section B</button>
      </Reminder>,
    );
    const button = screen.getByRole("button", { name: "Section B" });

    fireEvent.focus(button);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveClass("tooltip-info");
    expect(tooltip).not.toHaveClass("tooltip-danger");

    fireEvent.blur(button);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });
});
