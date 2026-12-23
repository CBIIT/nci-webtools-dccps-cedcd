import React from "react";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderAtUrl } from "../../test/renderApp";
import DataLinkageForm from "./DataLinkageForm";

const NEW_ID = 43;

// Answers that pass validateInput(): every question "No", except data available online with a website.
const dlhInfo = {
  dlh_linked_to_existing_databases: 0,
  dlh_linked_to_existing_databases_specify: "",
  dlh_harmonization_projects: 0,
  dlh_harmonization_projects_specify: "",
  dlh_nih_repository: 0,
  dlh_nih_dbgap: 0,
  dlh_nih_biolincc: 0,
  dlh_nih_other: 0,
  dlh_procedure_online: 1,
  dlh_procedure_enclave: 0,
  dlh_enclave_location: "",
};

const cohortAdmin = { role: "CohortAdmin", cohorts: [{ id: NEW_ID, acronym: "ACS", name: "Alpha Cohort Study" }] };

function setupApi() {
  return mockFetch([
    [
      "POST",
      /^\/api\/questionnaire\/dlh\/(\d+)$/,
      () => ({ data: { info: [dlhInfo], files: [], website: "https://example.org/data" } }),
    ],
    [
      "POST",
      /^\/api\/questionnaire\/update_dlh\/(\d+)$/,
      () => ({ status: 200, data: { duplicated_cohort_id: NEW_ID, sectionStatusList: [], status: "draft" } }),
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
])("DataLinkageForm save navigation %s", (_, prefix) => {
  it("moves to the new cohort id", async () => {
    const api = setupApi();
    window.history.replaceState(null, "", `${prefix}/cohort/questionnaire/5`);
    const startLength = window.history.length;
    const store = createStore({
      cohortIDReducer: 5,
      user: { ...cohortAdmin, cohorts: [{ ...cohortAdmin.cohorts[0], id: 5 }] },
    });

    renderAtUrl(<DataLinkageForm sectionPicker={() => {}} />, {
      url: `${prefix}/cohort/questionnaire/5`,
      path: "/cohort/questionnaire/:id",
      store,
    });

    await waitFor(() => expect(store.getState().dataLinkageReducer.dataOnlineURL).toBe("https://example.org/data"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(window.location.pathname).toBe(`${prefix}/cohort/questionnaire/${NEW_ID}`));
    await waitFor(() =>
      expect(api.calls.some((c) => c.path === `/api/questionnaire/cohort/${NEW_ID}`)).toBe(true),
    );
    expect(api.calls.some((c) => c.path === "/api/questionnaire/update_dlh/5")).toBe(true);
    expect(store.getState().cohortIDReducer).toBe(NEW_ID);
    expect(window.location.pathname.match(/\/cedcd/g)?.length || 0).toBe(prefix ? 1 : 0);
    expect(window.history.length - startLength).toBe(1);
    await waitFor(() => expect(store.getState().user).toEqual(cohortAdmin));
    expect(api.unhandled).toEqual([]);
  });
});
