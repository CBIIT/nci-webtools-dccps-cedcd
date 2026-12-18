import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ValidationModal from "./modal";
import FileModal from "./FileModal";
import { failOnConsoleError } from "../../../test/failOnConsoleError";

describe("ValidationModal", () => {
  failOnConsoleError();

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

describe("FileModal", () => {
  failOnConsoleError();

  it("opens without an animation and closes when show turns false", () => {
    const body = <p>questionnaire.pdf</p>;
    const { rerender } = render(<FileModal show body={body} footer={<button type="button">Close</button>} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("questionnaire.pdf");
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();

    rerender(<FileModal show={false} body={body} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
