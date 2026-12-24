import React, { act } from "react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderWithProviders } from "../../test/renderApp";
import useSaveSection from "./useSaveSection";

function setup(section, response) {
  const api = mockFetch([["POST", /^\/api\/questionnaire\//, response]]);
  const store = createStore({
    cohortIDReducer: 1,
    user: { id: 7, role: "CohortAdmin", cohorts: [{ id: 1 }] },
    unsavedChangesReducer: true,
    sectionReducer: { [section]: "incomplete" },
  });
  const callbacks = { setSuccessMsg: vi.fn(), setFailureMsg: vi.fn(), sectionPicker: vi.fn() };
  const values = Object.freeze({ answer: "edited" });
  let save;
  function Probe() {
    save = useSaveSection(section, values, callbacks).saveSection;
    return null;
  }
  const view = renderWithProviders(<Probe />, { store, route: "/cohort/questionnaire/1" });
  return { ...view, ...callbacks, api, save };
}

afterEach(() => vi.unstubAllGlobals());

describe("questionnaire section saves", () => {
  it.each([
    ["A", "update_cohort_basic"],
    ["B", "upsert_enrollment_counts"],
    ["C", "update_major_content"],
    ["E", "update_mortality"],
    ["F", "update_dlh"],
    ["G", "update_specimen"],
  ])("saves %s without modifying the form values", async (section, endpoint) => {
    const { api, store, save, setSuccessMsg } = setup(section, () => ({ status: 200 }));
    await act(() => save("complete"));
    expect(api.calls[0].path).toBe(`/api/questionnaire/${endpoint}/1`);
    expect(api.calls[0].body).toEqual({ answer: "edited", userID: 7, [`section${section}Status`]: "complete" });
    expect(store.getState().unsavedChangesReducer).toBe(false);
    expect(store.getState().sectionReducer[section]).toBe("complete");
    expect(setSuccessMsg).toHaveBeenLastCalledWith(true);
  });

  it.each([
    ["a rejected update", () => ({ status: 500 })],
    ["an HTTP failure", () => ({ __status: 500, body: { status: 200 } })],
    ["an empty result", () => null],
    ["a network error", () => Promise.reject(new Error("offline"))],
  ])("preserves unsaved changes and stops Save & Continue after %s", async (_, response) => {
    const { save, store, setFailureMsg, setSuccessMsg, sectionPicker } = setup("B", response);
    await act(() => save("complete", "C"));
    expect(setFailureMsg).toHaveBeenLastCalledWith(true);
    expect(setSuccessMsg).not.toHaveBeenCalledWith(true);
    expect(store.getState().unsavedChangesReducer).toBe(true);
    expect(store.getState().sectionReducer.B).toBe("incomplete");
    expect(sectionPicker).not.toHaveBeenCalled();
  });

  it("ignores duplicate saves and a response after leaving the form", async () => {
    const delayed = Promise.withResolvers();
    const { api, save, store, sectionPicker, unmount } = setup("B", () => delayed.promise);
    let pending;
    act(() => {
      pending = save("complete", "C");
      save("complete", "C");
    });
    expect(api.calls).toHaveLength(1);
    unmount();
    delayed.resolve({ status: 200, data: { duplicated_cohort_id: 9 } });
    await pending;
    expect(store.getState().cohortIDReducer).toBe(1);
    expect(sectionPicker).not.toHaveBeenCalled();
  });
});
