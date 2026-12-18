import React, { act } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/renderApp";
import QuestionnaireHeader from "./QuestionnaireHeader";

function renderHeader({ isReadOnly = false, route = "/cohort/questionnaire/1" } = {}) {
  return renderWithProviders(<QuestionnaireHeader isReadOnly={isReadOnly} activeSection="A" handler={() => {}} />, {
    route,
  });
}

function leaveDialog() {
  return screen.queryByRole("dialog");
}

describe("QuestionnaireHeader unsaved-changes prompt", () => {
  it("asks for confirmation when leaving the questionnaire, and leaves when confirmed", async () => {
    const { router } = renderHeader();
    act(() => void router.navigate("/home"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Leaving Page")).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/^Leaving PageMake sure all the changes were saved/);
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/1");

    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
  });

  it("stays on the page when the user cancels", async () => {
    const { router } = renderHeader();
    act(() => void router.navigate("/home"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(leaveDialog()).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/1");
  });

  it("asks when going back to a page outside the questionnaire", async () => {
    const { router } = renderWithProviders(<QuestionnaireHeader activeSection="A" handler={() => {}} />, {
      initialEntries: ["/home", "/cohort/questionnaire/1"],
    });
    act(() => void router.navigate(-1));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
  });

  // Step 0 recorded a react-router 5 quirk: <Prompt>'s message returned `false` for questionnaire
  // paths, which silently blocked router moves between questionnaire pages. Those moves are now
  // allowed without asking, so a save that creates a draft copy can navigate to the new cohort id.
  it("moves between questionnaire pages without asking", async () => {
    const { router } = renderHeader();
    act(() => void router.navigate("/cohort/questionnaire/2"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/cohort/questionnaire/2"));
    expect(leaveDialog()).not.toBeInTheDocument();
  });

  it("still asks when going to the cohort picker", async () => {
    const { router } = renderHeader();
    act(() => void router.navigate("/cohort/questionnaire"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("does not prompt in read-only mode", async () => {
    const { router } = renderHeader({ isReadOnly: true, route: "/admin/viewcohort/1" });
    act(() => void router.navigate("/home"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    expect(leaveDialog()).not.toBeInTheDocument();
  });
});
