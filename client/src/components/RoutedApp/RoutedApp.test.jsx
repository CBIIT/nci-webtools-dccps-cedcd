import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, Prompt, useLocation } from "react-router-dom";
import RoutedApp from "./RoutedApp";

vi.mock("../App/App", () => ({
  default: function App() {
    const location = useLocation();
    return (
      <>
        <Prompt message="Make sure all the changes were saved before leaving the page." />
        <Link to="/home">Home</Link>
        <span data-testid="path">{location.pathname}</span>
      </>
    );
  },
}));

function leavePage() {
  window.history.replaceState(null, "", "/cohort/questionnaire/1");
  render(<RoutedApp />);
  fireEvent.click(screen.getByRole("link", { name: "Home" }));
  return screen.getByRole("dialog");
}

describe("RoutedApp leave-page modal", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("asks before leaving and stays on the page when cancelled", async () => {
    const dialog = leavePage();
    expect(within(dialog).getByText("Leaving Page")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Make sure all the changes were saved before leaving the page.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("path")).toHaveTextContent("/cohort/questionnaire/1");
  });

  it("navigates away when confirmed", async () => {
    const dialog = leavePage();

    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("path")).toHaveTextContent("/home");
  });
});
