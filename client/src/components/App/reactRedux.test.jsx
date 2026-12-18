import React from "react";
import { act } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider, useSelector } from "react-redux";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderApp } from "../../test/renderApp";
import { COHORT_ID, cohortAdminQuestionnaireRoutes, systemAdminQuestionnaireRoutes } from "../../test/fixtures/questionnaire";
import { setUser } from "../../reducers/user";

// react-redux 9 runs these useSelector checks in development and reports them with console.warn.
const selectorWarning = /^Selector .* returned (a different result|the root state)/;

let consoleWarn;

const selectorWarnings = () =>
  consoleWarn.mock.calls.map((args) => String(args[0])).filter((message) => selectorWarning.test(message));

beforeEach(() => {
  window.sessionStorage.clear();
  consoleWarn = vi.spyOn(console, "warn");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useSelector development checks", () => {
  it("are active in tests, so the checks below can catch unstable selectors", () => {
    consoleWarn.mockImplementation(() => {});
    function Probe() {
      useSelector((state) => ({ user: state.user }));
      useSelector((state) => state);
      return null;
    }
    render(
      <Provider store={createStore()}>
        <Probe />
      </Provider>,
    );
    expect(selectorWarnings()).toEqual([
      expect.stringContaining("returned a different result"),
      expect.stringContaining("returned the root state"),
    ]);
  });

  it("stay quiet across questionnaire sections A–G", async () => {
    const api = mockFetch(cohortAdminQuestionnaireRoutes);
    await renderApp(`/cohort/questionnaire/${COHORT_ID}`);
    await waitFor(() => expect(document.querySelector("#sectionG")).not.toBeNull());

    const sectionEndpoints = {
      A: "cohort_basic_info",
      B: "enrollment_counts",
      C: "major_content",
      E: "mortality",
      F: "dlh",
      G: "get_specimen",
    };
    for (const section of ["A", "B", "C", "D", "E", "F", "G"]) {
      const tabs = document.querySelectorAll(`#section${section}`);
      // The last match is the desktop header; the mobile header repeats the ids.
      fireEvent.click(tabs[tabs.length - 1]);
      const endpoint = sectionEndpoints[section];
      if (endpoint) {
        await waitFor(() =>
          expect(api.calls.some((c) => c.path.startsWith(`/api/questionnaire/${endpoint}/`))).toBe(true),
        );
      }
    }
    await waitFor(() => expect(api.unhandled).toEqual([]));
    expect(selectorWarnings()).toEqual([]);
  });

  it.each(["/admin/managecohort", "/admin/manageuser", "/admin/newcohort", "/admin/editcohort", "/cohort/questionnaire"])(
    "stay quiet on %s",
    async (route) => {
      mockFetch(systemAdminQuestionnaireRoutes);
      await renderApp(route);
      await waitFor(() => expect(screen.getAllByRole("heading", { level: 1 }).length).toBeGreaterThan(0));
      expect(selectorWarnings()).toEqual([]);
    },
  );
});

describe("connect(mapStateToProps)", () => {
  it("gives ManageCohort the current user id and follows user changes in the store", async () => {
    // Review sets a submitted cohort to "in review", then leaves the SPA, which jsdom doesn't implement.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = mockFetch([
      ...systemAdminQuestionnaireRoutes,
      ["POST", /^\/api\/questionnaire\/reset_cohort_status\/\d+\/in(%20| )review\/\d+$/, () => ({ status: 200 })],
    ]);
    const { store } = await renderApp("/admin/managecohort");
    const resets = () => api.calls.filter((c) => c.path.includes("/reset_cohort_status/")).map((c) => c.path);
    const review = async () => {
      const row = (await screen.findByText("Alpha Cohort Study")).closest("tr");
      fireEvent.click(within(row).getByText("Review"));
    };

    await review();
    await waitFor(() => expect(resets()).toHaveLength(1));
    expect(resets()[0]).toMatch(/\/reset_cohort_status\/1\/in(%20| )review\/1$/);

    act(() => store.dispatch(setUser({ ...store.getState().user, id: 42 })));
    await review();
    await waitFor(() => expect(resets()).toHaveLength(2));
    expect(resets()[1]).toMatch(/\/reset_cohort_status\/1\/in(%20| )review\/42$/);
  });
});
