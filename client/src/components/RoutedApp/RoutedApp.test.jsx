import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, useLocation } from "react-router-dom";
import RoutedApp from "./RoutedApp";
import LeavePagePrompt from "./LeavePagePrompt";

vi.mock("../App/App", () => ({
  default: function App() {
    const location = useLocation();
    return (
      <>
        <LeavePagePrompt
          shouldBlock={location.pathname.startsWith("/cohort/questionnaire")}
          message="Make sure all the changes were saved before leaving the page."
        />
        <Link to="/home">Home</Link>
        <Link to="/cohort?id=3">Cohort</Link>
        <span data-testid="path">{location.pathname + location.search}</span>
      </>
    );
  },
}));

function leavePage(start = "/cohort/questionnaire/1") {
  window.history.replaceState(null, "", start);
  render(<RoutedApp />);
  fireEvent.click(screen.getByRole("link", { name: "Home" }));
  return screen.getByRole("dialog");
}

afterEach(() => window.history.replaceState(null, "", "/"));

describe("RoutedApp leave-page modal", () => {
  it("asks before leaving and stays on the page when cancelled", async () => {
    const dialog = leavePage();
    expect(within(dialog).getByText("Leaving Page")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Make sure all the changes were saved before leaving the page.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("path")).toHaveTextContent("/cohort/questionnaire/1");
    expect(window.location.pathname).toBe("/cohort/questionnaire/1");
  });

  it("navigates away when confirmed", async () => {
    const dialog = leavePage();

    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("path")).toHaveTextContent("/home");
    expect(window.location.pathname).toBe("/home");
  });
});

describe("RoutedApp /cedcd basename", () => {
  it("strips /cedcd from routes and keeps it in links and the URL", async () => {
    window.history.replaceState(null, "", "/cedcd/about");
    render(<RoutedApp />);
    expect(screen.getByTestId("path")).toHaveTextContent(/^\/about$/);
    expect(screen.getByRole("link", { name: "Cohort" })).toHaveAttribute("href", "/cedcd/cohort?id=3");

    fireEvent.click(screen.getByRole("link", { name: "Cohort" }));
    await waitFor(() => expect(screen.getByTestId("path")).toHaveTextContent(/^\/cohort\?id=3$/));
    expect(window.location.pathname + window.location.search).toBe("/cedcd/cohort?id=3");
  });

  it("asks before leaving under /cedcd, and keeps a single prefix", async () => {
    const dialog = leavePage("/cedcd/cohort/questionnaire/1");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(window.location.pathname).toBe("/cedcd/home"));
  });

  it("doesn't treat a path that only starts with the letters cedcd as prefixed", () => {
    window.history.replaceState(null, "", "/cedcdx/home");
    render(<RoutedApp />);
    expect(screen.getByTestId("path")).toHaveTextContent(/^\/cedcdx\/home$/);
  });
});
