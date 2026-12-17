import React from "react";
import { act } from "@testing-library/react";
import { useHistory } from "react-router-dom";
import { renderWithProviders } from "../../test/renderApp";
import QuestionnaireHeader from "./QuestionnaireHeader";

function renderHeader({ isReadOnly = false } = {}) {
  const getUserConfirmation = vi.fn((message, callback) => callback(true));
  let history;
  const CaptureHistory = () => {
    history = useHistory();
    return null;
  };
  renderWithProviders(
    <>
      <QuestionnaireHeader isReadOnly={isReadOnly} activeSection="A" handler={() => {}} />
      <CaptureHistory />
    </>,
    { route: "/cohort/questionnaire/1", routerProps: { getUserConfirmation } },
  );
  return { history, getUserConfirmation };
}

describe("QuestionnaireHeader unsaved-changes prompt", () => {
  it("asks for confirmation when leaving the questionnaire", () => {
    const { history, getUserConfirmation } = renderHeader();
    act(() => history.push("/home"));
    expect(getUserConfirmation).toHaveBeenCalledTimes(1);
    expect(getUserConfirmation.mock.calls[0][0]).toMatch(/^Make sure all the changes were saved/);
    expect(history.location.pathname).toBe("/home");
  });

  it("stays on the page when the user cancels", () => {
    const { history, getUserConfirmation } = renderHeader();
    getUserConfirmation.mockImplementation((message, callback) => callback(false));
    act(() => history.push("/home"));
    expect(history.location.pathname).toBe("/cohort/questionnaire/1");
  });

  // Baseline quirk: the message callback returns `false` (not `true`) for questionnaire paths, and
  // history v4 treats `false` as "block without asking". Router-driven moves between questionnaire
  // pages are therefore silently blocked while the header is mounted; the save flows work around
  // this with window.history.pushState. Revisit when Prompt is replaced in the router upgrade.
  it("does not prompt between questionnaire pages, but blocks the transition", () => {
    const { history, getUserConfirmation } = renderHeader();
    act(() => history.push("/cohort/questionnaire/2"));
    expect(getUserConfirmation).not.toHaveBeenCalled();
    expect(history.location.pathname).toBe("/cohort/questionnaire/1");
  });

  it("does not prompt in read-only mode", () => {
    const { history, getUserConfirmation } = renderHeader({ isReadOnly: true });
    act(() => history.push("/home"));
    expect(getUserConfirmation).not.toHaveBeenCalled();
  });
});
