import React from "react";
import { screen, fireEvent, waitFor, within } from "@testing-library/react";
import InitialStates from "../../states";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderAtUrl } from "../../test/renderApp";
import CohortForm from "./CohortForm";

const NEW_ID = 42;

const cohortAdmin = { role: "CohortAdmin", cohorts: [{ id: NEW_ID, acronym: "ACS", name: "Alpha Cohort Study" }] };

function setupApi({ investigators = InitialStates.cohort.investigators, error = {} } = {}) {
  return mockFetch([
    [
      "POST",
      /^\/api\/questionnaire\/cohort_basic_info\/(\d+)$/,
      () => ({
        data: {
          ...InitialStates.cohort,
          investigators,
          cohort_name: "Alpha Cohort Study",
          cohort_acronym: "ACS",
          cohortStatus: "draft",
          sectionStatus: [{ page_code: "A", section_status: "incomplete" }],
        },
        error,
      }),
    ],
    [
      "POST",
      /^\/api\/questionnaire\/update_cohort_basic\/(\d+)$/,
      (_, body) => ({
        status: 200,
        newCohortInfo: {
          newCohortID: NEW_ID,
          sectionStatusList: [],
          investigators: body.investigators.map((row, index) => ({ ...row, personId: row.personId || 100 + index })),
          status: "draft",
        },
      }),
    ],
    ["GET", /^\/api\/user-session$/, () => ({ user: cohortAdmin })],
    ["GET", /^\/api\/questionnaire\/cohort\/(\d+)$/, (match) => ({ id: +match[1], status: "draft" })],
  ]);
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

// Saving creates a draft. Navigate once with the /cedcd prefix kept once, then refresh the session.
// (In react-router 5 the form also called window.history.pushState, which added a second entry.)
describe.each([
  ["at the site root", ""],
  ["under /cedcd", "/cedcd"],
])("CohortForm save navigation %s", (_, prefix) => {
  it("moves to the new cohort id", async () => {
    const api = setupApi();
    window.history.replaceState(null, "", `${prefix}/cohort/questionnaire/5`);
    const startLength = window.history.length;
    const store = createStore({
      cohortIDReducer: 5,
      user: { ...cohortAdmin, cohorts: [{ ...cohortAdmin.cohorts[0], id: 5 }] },
    });
    renderAtUrl(<CohortForm sectionPicker={() => {}} />, {
      url: `${prefix}/cohort/questionnaire/5`,
      path: "/cohort/questionnaire/:id",
      store,
    });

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
    expect(window.history.length - startLength).toBe(1);
    await waitFor(() => expect(store.getState().user).toEqual(cohortAdmin));
    expect(api.unhandled).toEqual([]);
  });
});

it("keeps incomplete investigators and their errors aligned when removing a middle row", async () => {
  const investigators = [
    { personId: 11, name: "", institution: "QA", email: "qa@example.invalid" },
    { personId: 12, name: "Removed PI", institution: "", email: "pi@example.invalid" },
    { personId: 13, name: "Last PI", institution: "Test", email: "" },
  ];
  const api = setupApi({
    investigators,
    error: { investigator_name_0: "Required", investigator_inst_1: "Required", investigator_email_2: "Required" },
  });
  const store = createStore({ user: cohortAdmin, cohortIDReducer: NEW_ID });
  const { container } = renderAtUrl(<CohortForm sectionPicker={() => {}} />, {
    url: `/cohort/questionnaire/${NEW_ID}`,
    path: "/cohort/questionnaire/:id",
    store,
  });
  await screen.findByDisplayValue("Removed PI");
  fireEvent.click(container.querySelector("#investigator_1 .inspectorClose"));
  expect(store.getState().unsavedChangesReducer).toBe(true);
  expect(store.getState().cohortErrorReducer).toEqual({
    investigator_name_0: "Required",
    investigator_email_1: "Required",
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(store.getState().unsavedChangesReducer).toBe(false));
  const save = api.calls.find((call) => call.path === `/api/questionnaire/update_cohort_basic/${NEW_ID}`);
  expect(save.body.investigators).toEqual([investigators[0], investigators[2]]);
  expect(store.getState().cohortReducer.investigators).toEqual(save.body.investigators);
  expect(screen.getByDisplayValue("qa@example.invalid")).toBeInTheDocument();
  expect(screen.queryByDisplayValue("Removed PI")).not.toBeInTheDocument();
});

it("keeps the assigned ID of a new unnamed investigator for the next save", async () => {
  const api = setupApi({
    investigators: [{ personId: 5, name: "PI", institution: "QA", email: "pi@example.invalid" }],
  });
  const store = createStore({ user: cohortAdmin, cohortIDReducer: NEW_ID });
  const { container } = renderAtUrl(<CohortForm sectionPicker={() => {}} />, {
    url: `/cohort/questionnaire/${NEW_ID}`,
    path: "/cohort/questionnaire/:id",
    store,
  });
  await screen.findByDisplayValue("PI");
  fireEvent.click(screen.getByText("Add New Investigator"));
  expect(store.getState().unsavedChangesReducer).toBe(true);
  const institution = container.querySelector('[name="investigator_inst_1"]');
  fireEvent.change(institution, { target: { value: "Second institution" } });
  fireEvent.blur(institution);
  for (let i = 0; i < 2; i++) {
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(store.getState().unsavedChangesReducer).toBe(false));
  }
  const saves = api.calls.filter((call) => call.path === `/api/questionnaire/update_cohort_basic/${NEW_ID}`);
  const partial = { name: "", institution: "Second institution", email: "" };
  expect(saves.map((call) => call.body.investigators[1])).toEqual([
    { ...partial, personId: 0 },
    { ...partial, personId: 101 },
  ]);
});

describe("CohortForm radio checks", () => {
  it("selects an answer from its label and keeps the Bootstrap 4 check markup", async () => {
    setupApi();
    const { container } = renderAtUrl(<CohortForm sectionPicker={() => {}} />, {
      url: "/cohort/questionnaire/5",
      path: "/cohort/questionnaire/:id",
    });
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

it("clears the warning only after both a nested investigator edit and a description are reverted", async () => {
  setupApi({ investigators: [{ personId: 5, name: "Original PI", institution: "QA", email: "pi@example.invalid" }] });
  const store = createStore({ user: cohortAdmin, cohortIDReducer: NEW_ID });
  renderAtUrl(<CohortForm sectionPicker={() => {}} />, {
    url: `/cohort/questionnaire/${NEW_ID}`,
    path: "/cohort/questionnaire/:id",
    store,
  });
  const investigator = await screen.findByDisplayValue("Original PI");
  const description = screen.getByPlaceholderText("Max of 5000 characters");
  fireEvent.change(investigator, { target: { value: "Edited PI" } });
  expect(store.getState().unsavedChangesReducer).toBe(true);
  fireEvent.change(description, { target: { value: "Description" } });
  fireEvent.change(investigator, { target: { value: "Original PI" } });
  expect(store.getState().unsavedChangesReducer).toBe(true);
  fireEvent.change(description, { target: { value: "" } });
  expect(store.getState().unsavedChangesReducer).toBe(false);
});
