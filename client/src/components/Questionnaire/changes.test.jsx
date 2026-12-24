import { act } from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import actions from "../../actions";
import { setCohort } from "../../reducers/cohort";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";
import { cohortAdminQuestionnaireRoutes, questionnaireCohort } from "../../test/fixtures/questionnaire";

afterEach(() => vi.unstubAllGlobals());

async function openQuestionnaire(overrides = []) {
  mockFetch([...overrides, ...cohortAdminQuestionnaireRoutes]);
  const view = await renderApp("/cohort/questionnaire/1");
  await screen.findByDisplayValue("Alpha Cohort Study");
  const select = async (letter) => {
    fireEvent.click(view.container.querySelector(`.d-none.d-md-block #section${letter}`));
    await waitFor(() => expect(view.container.querySelector('[aria-busy="false"] form')).toBeInTheDocument());
  };
  return { ...view, select };
}

function warnsBeforeUnload() {
  return !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
}

it("tracks edits and reversions across the loaded answers of every section", async () => {
  const { store, select } = await openQuestionnaire();
  const cases = [
    ["A", actions.cohortActions.cohort_description, "Updated", ""],
    ["B", (n) => actions.enrollmentCountActions.updateEnrollmentCounts("111", n), "25", "0"],
    ["C", actions.majorContentActions.seStatusBaseLine, 1, 0],
    ["D", (n) => actions.cancerInfoActions.setCancerCount("1_2_5_2_1_1", n), 3, 12],
    ["E", actions.mortalityActions.setDeathIndex, 1, 0],
    ["F", actions.dataLinkageActions.setHaveDataLinkSpecify, "Linked", ""],
    ["G", (n) => actions.specimenActions.setSpecimenCount("1-1", n), "10", "0"],
  ];
  for (const [section, change, edit, original] of cases) {
    await select(section);
    expect(warnsBeforeUnload(), section).toBe(false);
    act(() => store.dispatch(change(edit)));
    expect(warnsBeforeUnload(), section).toBe(true);
    act(() => store.dispatch(change(original)));
    expect(warnsBeforeUnload(), section).toBe(false);
  }
});

it("preserves an unsaved Section D edit across a late cohort refresh and a canceled exit", async () => {
  const { select, store, router } = await openQuestionnaire();
  await select("D");
  const cell = "1_2_5_2_1_1";
  act(() => store.dispatch(actions.cancerInfoActions.setCancerCount(cell, 73)));
  act(() => store.dispatch(setCohort(questionnaireCohort)));
  act(() => void router.navigate("/home"));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
  expect(store.getState().cancerInfoReducer.counts[cell]).toBe(73);
  expect(warnsBeforeUnload()).toBe(true);
});

it("distinguishes restored unchecked boxes from a new No answer or numeric zero", async () => {
  const counts = Array.from({ length: 43 }, (_, i) => ({ category_id: i + 1, baseline: null, followup: null }));
  const { select, container, store } = await openQuestionnaire([
    ["POST", /^\/api\/questionnaire\/major_content\/1$/, () => ({ data: { counts, cancerInfo: {} } })],
  ]);
  await select("C");
  const na = container.querySelector("#tobaccoUseBaseLine");
  expect(na).not.toBeChecked();
  fireEvent.click(na);
  expect(warnsBeforeUnload()).toBe(true);
  fireEvent.click(na);
  expect(warnsBeforeUnload()).toBe(false);
  await select("E");
  const deaths = container.querySelector('input[name="deathNumbers"]');
  fireEvent.change(deaths, { target: { value: "0" } });
  expect(warnsBeforeUnload()).toBe(true);
  fireEvent.change(deaths, { target: { value: "" } });
  expect(warnsBeforeUnload()).toBe(false);
  act(() => store.dispatch(actions.mortalityActions.setHaveDeathDate(0)));
  expect(warnsBeforeUnload()).toBe(true);
});
