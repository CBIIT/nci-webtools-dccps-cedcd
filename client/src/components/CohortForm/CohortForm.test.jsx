import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import InitialStates from "../../states";
import { mockFetch } from "../../test/mockFetch";
import { createStore } from "../../test/renderApp";
import CohortForm from "./CohortForm";

const NEW_ID = 42;

function setupApi() {
  return mockFetch([
    [
      "POST",
      /^\/api\/questionnaire\/cohort_basic_info\/(\d+)$/,
      () => ({
        data: {
          ...InitialStates.cohort,
          cohort_name: "Alpha Cohort Study",
          cohort_acronym: "ACS",
          cohortStatus: "draft",
          sectionStatus: [{ page_code: "A", section_status: "incomplete" }],
        },
        error: {},
      }),
    ],
    [
      "POST",
      /^\/api\/questionnaire\/update_cohort_basic\/(\d+)$/,
      () => ({
        status: 200,
        newCohortInfo: { newCohortID: NEW_ID, sectionStatusList: [], investigators: [], status: "draft" },
      }),
    ],
    ["GET", /^\/api\/questionnaire\/cohort\/(\d+)$/, (match) => ({ id: +match[1], status: "draft" })],
  ]);
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

// Saving a published cohort creates a draft copy with a new id. The form then calls history.push
// and window.history.pushState with the same URL, which adds two history entries.
describe.each([
  ["at the site root", ""],
  ["under /cedcd", "/cedcd"],
])("CohortForm save navigation %s", (_, prefix) => {
  it("moves to the new cohort id", async () => {
    const api = setupApi();
    window.history.replaceState(null, "", `${prefix}/cohort/questionnaire/5`);
    const startLength = window.history.length;

    render(
      <Provider store={createStore()}>
        <BrowserRouter>
          <CohortForm sectionPicker={() => {}} />
        </BrowserRouter>
      </Provider>,
    );

    await waitFor(() =>
      expect(api.calls.some((c) => c.path === "/api/questionnaire/cohort_basic_info/5")).toBe(true),
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(window.location.pathname).toBe(`${prefix}/cohort/questionnaire/${NEW_ID}`));
    await waitFor(() =>
      expect(api.calls.some((c) => c.path === `/api/questionnaire/cohort/${NEW_ID}`)).toBe(true),
    );
    expect(api.calls.some((c) => c.path === "/api/questionnaire/update_cohort_basic/5")).toBe(true);
    expect(window.location.pathname.match(/\/cedcd/g)?.length || 0).toBe(prefix ? 1 : 0);
    expect(window.history.length - startLength).toBe(2);
    expect(api.unhandled).toEqual([]);
  });
});

describe("CohortForm radio checks", () => {
  it("selects an answer from its label and keeps the Bootstrap 4 check markup", async () => {
    setupApi();
    window.history.replaceState(null, "", "/cohort/questionnaire/5");
    const { container } = render(
      <Provider store={createStore()}>
        <BrowserRouter>
          <CohortForm sectionPicker={() => {}} />
        </BrowserRouter>
      </Provider>,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());

    const yes = container.querySelector("#clarification-contact-radio-yes");
    const no = container.querySelector("#clarification-contact-radio-no");
    expect(yes.closest(".form-check")).toHaveClass("form-check-inline");
    expect(yes).not.toHaveClass("form-check-input");
    expect(yes).not.toBeChecked();

    fireEvent.click(container.querySelector('label[for="clarification-contact-radio-yes"]'));
    expect(yes).toBeChecked();
    expect(no).not.toBeChecked();

    fireEvent.click(no);
    expect(no).toBeChecked();
    expect(yes).not.toBeChecked();
  });
});
