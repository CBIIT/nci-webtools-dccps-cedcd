import React, { act } from "react";
import { waitFor } from "@testing-library/react";
import { resetUser } from "../../reducers/user";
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
  it("moves to the draft and reconciles the session when only the draft is editable", async () => {
    const fresh = { id: 7, role: "CohortAdmin", cohorts: [{ ...published, id: 9 }] };
    mockFetch([["GET", /^\/api\/user-session$/, () => ({ user: fresh })]]);
    const { router, store, navigateToCohort } = renderHook({ role: "CohortAdmin", cohorts: [published] });

    await navigateToCohort(9);
    await waitFor(() => expect(store.getState().user).toEqual(fresh));
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/9");
  });

  it("ignores a delayed session response after logout", async () => {
    const refresh = Promise.withResolvers();
    const api = mockFetch([["GET", /^\/api\/user-session$/, () => refresh.promise]]);
    const { store, navigateToCohort } = renderHook({ role: "CohortAdmin", cohorts: [published] });
    await navigateToCohort(9);
    await waitFor(() => expect(api.calls).toHaveLength(1));
    act(() => store.dispatch(resetUser()));
    await act(async () => {
      refresh.resolve({ user: { role: "CohortAdmin", cohorts: [{ ...published, id: 9 }] } });
      await api.fetch.mock.results[0].value;
    });
    expect(store.getState().user).toEqual({});
  });

  it("clears cached access if the session has expired", async () => {
    mockFetch([["GET", /^\/api\/user-session$/, () => null]]);
    const { store, navigateToCohort } = renderHook({ role: "CohortAdmin", cohorts: [published] });
    await navigateToCohort(9);
    await waitFor(() => expect(store.getState().user).toEqual({}));
  });

  it("keeps the draft and other cohorts when the session can't be refreshed", async () => {
    const other = { id: 22, acronym: "BC" };
    mockFetch([["GET", /^\/api\/user-session$/, () => ({ __status: 503, body: null })]]);
    const { router, store, navigateToCohort } = renderHook(
      { role: "CohortAdmin", cohorts: [published, other] },
      "/admin/viewcohort/5",
    );

    await navigateToCohort(9);
    await waitFor(() => expect(store.getState().user.cohorts).toEqual([other, { ...published, id: 9 }]));
    expect(router.state.location.pathname).toBe("/admin/viewcohort/9");
  });
});
