import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ValidationModal from "./modal";

describe("ValidationModal", () => {
  it("opens with the default validation prompt and calls back from its buttons", () => {
    const handleClose = vi.fn();
    const handleContentSave = vi.fn();
    render(<ValidationModal show handleClose={handleClose} handleContentSave={handleContentSave} />);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Validation Errors")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("There were validation errors. Do you still wish to save your current progress?");

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(handleClose).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(handleContentSave).toHaveBeenCalledTimes(1);
  });

  it("does not close on backdrop click or Escape, and closes when show turns false", async () => {
    const handleClose = vi.fn();
    const { rerender } = render(<ValidationModal show handleClose={handleClose} />);
    const dialog = screen.getByRole("dialog");

    fireEvent.click(dialog);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(handleClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(<ValidationModal show={false} handleClose={handleClose} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
