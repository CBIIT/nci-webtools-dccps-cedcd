import React, { act } from "react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderWithProviders } from "../../test/renderApp";
import useNavigateToCohort from "./useNavigateToCohort";

const published = { id: 5, acronym: "ACS", name: "Alpha Cohort Study" };

function renderHook(user, route = "/cohort/questionnaire/5") {
  let navigateToCohort;
  const Probe = () => {
    navigateToCohort = useNavigateToCohort();
    return null;
  };
  const view = renderWithProviders(<Probe />, { route, store: createStore({ user }) });
  return { ...view, navigateToCohort: (id) => act(() => navigateToCohort(id)) };
}

afterEach(() => vi.unstubAllGlobals());

describe("useNavigateToCohort", () => {
  it("uses the refreshed user session, then replaces the id in the current path", async () => {
    const fresh = { role: "CohortAdmin", cohorts: [{ ...published, id: 9 }, published] };
    mockFetch([["GET", /^\/api\/user-session$/, () => ({ user: fresh })]]);
    const { router, store, navigateToCohort } = renderHook({ role: "CohortAdmin", cohorts: [published] });

    await navigateToCohort(9);
    expect(store.getState().user).toEqual(fresh);
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/9");
  });

  it("adds the new id to the cached cohort list when the session can't be refreshed", async () => {
    mockFetch([["GET", /^\/api\/user-session$/, () => ({})]]);
    const { router, store, navigateToCohort } = renderHook(
      { role: "CohortAdmin", cohorts: [published] },
      "/admin/viewcohort/5",
    );

    await navigateToCohort(9);
    expect(store.getState().user).toEqual({ role: "CohortAdmin", cohorts: [published, { ...published, id: 9 }] });
    expect(router.state.location.pathname).toBe("/admin/viewcohort/9");
  });
});
