import React, { act } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createStore, renderWithProviders } from "../../test/renderApp";
import QuestionnaireHeader from "./QuestionnaireHeader";

function renderHeader({ dirty = true, status = "draft", isReadOnly = false, route = "/cohort/questionnaire/1" } = {}) {
  return renderWithProviders(<QuestionnaireHeader isReadOnly={isReadOnly} activeSection="A" handler={() => {}} />, {
    route,
    store: createStore({ cohort: { status }, unsavedChangesReducer: dirty }),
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
      store: createStore({ unsavedChangesReducer: true }),
      initialEntries: ["/home", "/cohort/questionnaire/1"],
    });
    act(() => void router.navigate(-1));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
  });

  it.each(["/home", "/cohort/questionnaire", "/cohort/questionnaire/2"])(
    "leaves a clean questionnaire for %s without asking",
    async (path) => {
      const { router } = renderHeader({ dirty: false });
      await act(() => router.navigate(path));
      expect(router.state.location.pathname).toBe(path);
      expect(leaveDialog()).not.toBeInTheDocument();
    },
  );

  it("protects unsaved changes when switching cohort IDs", async () => {
    const { router } = renderHeader();
    act(() => void router.navigate("/cohort/questionnaire/2"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("still asks when going to the cohort picker", async () => {
    const { router } = renderHeader();
    act(() => void router.navigate("/cohort/questionnaire"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it.each(["submitted", "in review"])("does not prompt for a locked %s cohort", async (status) => {
    const { router } = renderHeader({ status });
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
    await act(() => router.navigate("/home"));
    expect(router.state.location.pathname).toBe("/home");
    expect(leaveDialog()).not.toBeInTheDocument();
  });

  it("does not prompt in read-only mode", async () => {
    const { router } = renderHeader({ isReadOnly: true, route: "/admin/viewcohort/1" });
    act(() => void router.navigate("/home"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
    expect(leaveDialog()).not.toBeInTheDocument();
  });
});
