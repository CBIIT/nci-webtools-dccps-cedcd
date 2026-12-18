import React, { act, useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import Messenger, { AUTO_HIDE_DURATION } from "./Snackbar";
import { failOnConsoleError } from "../../test/failOnConsoleError";

// Mirrors how the forms use it: rendered while a flag is set, and changeMessage clears the flag.
function Harness({ severity = "success", message = "Your changes were saved.", onChange = () => {} }) {
  const [show, setShow] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setShow(true)}>
        Save
      </button>
      {show && (
        <Messenger
          message={message}
          severity={severity}
          open={true}
          changeMessage={(value) => {
            onChange(value);
            setShow(value);
          }}
        />
      )}
    </>
  );
}

// Lets the react-bootstrap fade transition finish (its transitionend fallback is a timer).
const finishTransition = () => act(() => vi.advanceTimersByTime(500));

describe("Messenger snackbar", () => {
  failOnConsoleError();

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([
    ["success", "text-bg-success"],
    ["error", "text-bg-danger"],
    ["warning", "text-bg-warning"],
    ["info", "text-bg-info"],
  ])("shows a %s message as an alert with the %s colors", (severity, className) => {
    render(<Harness severity={severity} message={`A ${severity} message`} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(`A ${severity} message`);
    expect(alert).toHaveClass("toast", "cedcd-snackbar", className);
    expect(alert).toHaveAttribute("aria-live", "assertive");
    expect(alert.closest(".toast-container")).toHaveClass("position-fixed", "cedcd-snackbar-container");
    expect(alert.querySelector("svg.cedcd-snackbar__icon")).toHaveAttribute("aria-hidden", "true");
  });

  it("falls back to the success style for an unknown severity", () => {
    render(<Harness severity="" />);
    expect(screen.getByRole("alert")).toHaveClass("text-bg-success");
  });

  it("hides itself after 4 seconds and calls changeMessage(false)", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    act(() => vi.advanceTimersByTime(AUTO_HIDE_DURATION - 100));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(100));
    finishTransition();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("closes with the close button, which is keyboard focusable, and can be shown again", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const close = within(screen.getByRole("alert")).getByRole("button", { name: "Close" });
    expect(close).toHaveAttribute("type", "button");
    close.focus();
    expect(close).toHaveFocus();

    fireEvent.click(close);
    finishTransition();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("closes on a click outside it, but not on a click inside it", () => {
    render(<Harness />);
    act(() => vi.advanceTimersByTime(0));

    fireEvent.click(screen.getByRole("alert"));
    finishTransition();
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.click(document.body);
    finishTransition();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("doesn't restart the auto-hide timer when the parent re-renders", () => {
    const { rerender } = render(<Messenger open message="First" severity="info" changeMessage={() => {}} />);
    act(() => vi.advanceTimersByTime(3000));
    rerender(<Messenger open message="First" severity="info" changeMessage={() => {}} />);
    act(() => vi.advanceTimersByTime(1000));
    finishTransition();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
