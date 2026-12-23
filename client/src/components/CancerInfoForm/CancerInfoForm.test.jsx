import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderWithProviders } from "../../test/renderApp";
import { COHORT_ID, questionnaireCohort, questionnaireLookup } from "../../test/fixtures/questionnaire";
import CancerInfoForm from "./CancerInfoForm";

const savePath = `/api/questionnaire/update_cancer_section/${COHORT_ID}`;
const committed = (fields = {}) => ({
  status: 200,
  data: {
    duplicated_cohort_id: COHORT_ID,
    status: "draft",
    sectionStatusList: [{ page_code: "D", status: "incomplete" }],
    ...fields,
  },
});

async function renderForm(cancerInfo, onSave = () => committed(), status = "draft") {
  const sectionPicker = vi.fn();
  const api = mockFetch([
    ["POST", new RegExp(`^${savePath}$`), onSave],
    ["GET", /^\/api\/questionnaire\/cohort\/(\d+)$/, ([, id]) => ({ ...questionnaireCohort, id: +id })],
  ]);
  const store = createStore({
    cohort: { ...questionnaireCohort, status, cancer_info: [cancerInfo] },
    lookupReducer: questionnaireLookup,
    cohortIDReducer: COHORT_ID,
    cohortStatusReducer: status,
    user: { id: 7, role: "CohortAdmin" },
  });
  const view = renderWithProviders(<CancerInfoForm sectionPicker={sectionPicker} />, { store, route: "/cohort/questionnaire/1" });
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  fireEvent.click(screen.getByText("Cancer Information"));
  // The panel scrolls itself into view 100 ms after opening; let that finish before the test unmounts it.
  await waitFor(() => expect(scrollTo).toHaveBeenCalled());
  return { ...view, api, sectionPicker, input: document.getElementById("ci_confirmed_cancer_date") };
}

const savedDate = (api) => api.calls.find((c) => c.path === savePath)?.body.info.ci_confirmed_cancer_date;

// The other D fields are empty, so Save asks for confirmation before saving.
async function save(name = "Save") {
  fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// The date is sent as a calendar day; a far east and a far west zone would shift a UTC-based format.
describe.each(["America/Los_Angeles", "Pacific/Kiritimati"])("CancerInfoForm D.2 date picker in %s", (tz) => {
  beforeEach(() => vi.stubEnv("TZ", tz));

  it("shows the loaded date, accepts a typed date and saves it as yyyy-MM-dd", async () => {
    const { api, input, store } = await renderForm({ ci_confirmed_cancer_date: "2023-06-30" });
    await waitFor(() => expect(input).toHaveValue("06/30/2023"));
    expect(input).toHaveClass("form-control");

    fireEvent.change(input, { target: { value: "01/02/2024" } });
    expect(input).toHaveValue("01/02/2024");
    const stored = store.getState().cancerInfoReducer.form.ci_confirmed_cancer_date;
    expect([stored.getFullYear(), stored.getMonth(), stored.getDate()]).toEqual([2024, 0, 2]);

    await save();
    await waitFor(() => expect(savedDate(api)).toBe("2024-01-02"));
  });

  it("picks a day from the calendar and closes it", async () => {
    const { api, input } = await renderForm({ ci_confirmed_cancer_date: "2023-06-30" });
    await waitFor(() => expect(input).toHaveValue("06/30/2023"));

    fireEvent.click(input);
    const calendar = await waitFor(() => {
      const el = document.querySelector(".react-datepicker-popper .react-datepicker");
      expect(el).not.toBeNull();
      return el;
    });
    expect(calendar.querySelector(".react-datepicker__current-month")).toHaveTextContent("June 2023");
    expect(calendar.querySelector(".react-datepicker__day--selected")).toHaveTextContent("30");

    fireEvent.click(calendar.querySelector(".react-datepicker__day--015:not(.react-datepicker__day--outside-month)"));
    expect(input).toHaveValue("06/15/2023");
    await waitFor(() => expect(document.querySelector(".react-datepicker-popper")).toBeNull());
    // Picking a day refocuses the input, which opens the (disabled) reminder tooltip.
    await waitFor(() => expect(document.querySelector('[role="tooltip"][data-popper-placement]')).not.toBeNull());

    await save();
    await waitFor(() => expect(savedDate(api)).toBe("2023-06-15"));
  });
});

describe("CancerInfoForm D.2 required reminder", () => {
  it("shows the tooltip on focus only after the date is cleared", async () => {
    mockFetch();
    const { input } = await renderForm({ ci_confirmed_cancer_date: "2023-06-30" });
    await waitFor(() => expect(input).toHaveValue("06/30/2023"));

    fireEvent.change(input, { target: { value: "" } });
    fireEvent.focus(input);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Required Field");
    expect(tooltip).not.toHaveClass("tooltip-disabled");
  });
});

describe("Section D transaction", () => {
  it.each([
    ["a rollback", { status: 500 }],
    ["an HTTP failure", { __status: 503, body: committed() }],
    ["a missing result", { status: 200 }],
    ["an invalid draft ID", committed({ duplicated_cohort_id: 0 })],
    ["a missing cohort status", committed({ status: undefined })],
    ["missing section status", committed({ sectionStatusList: [] })],
    ["a malformed section list", committed({ sectionStatusList: [{ page_code: "D", status: "incomplete" }, null] })],
    ["a mismatched status", committed({ sectionStatusList: [{ page_code: "D", status: "complete" }] })],
  ])("keeps edits and stops Save & Continue after %s", async (_, response) => {
    const { api, sectionPicker, store, input, router } = await renderForm({}, () => response);
    const before = store.getState().sectionReducer.D;
    fireEvent.change(input, { target: { value: "03/15/2024" } });
    await save("Save & Continue");
    expect(await screen.findByText("Your changes could not be saved.")).toBeVisible();
    expect(screen.queryByText("Your changes were saved.")).toBeNull();
    expect(input).toHaveValue("03/15/2024");
    expect(store.getState().unsavedChangesReducer).toBe(true);
    expect(sectionPicker).not.toHaveBeenCalled();
    expect(store.getState().sectionReducer.D).toBe(before);
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/1");
    expect(api.calls.map((call) => call.path)).toEqual([savePath]);
  });

  it("reports a complete section only after the response confirms it", async () => {
    const pending = Promise.withResolvers();
    const { api, store } = await renderForm({
      ci_confirmed_cancer_date: "2024-03-15",
      ci_ascertained_self_reporting: 1,
      ci_cancer_recurrence: 0,
      ci_second_primary_diagnosis: 0,
      ci_cancer_treatment_data: 0,
      ci_collect_other_information: 0,
      ci_cancer_staging_data: 0,
      ci_tumor_grade_data: 0,
      ci_tumor_genetic_markers_data: 0,
      ci_histologically_confirmed: 0,
    }, () => pending.promise);
    const button = screen.getByRole("button", { name: "Save" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.calls).toHaveLength(1);
    expect(api.calls[0].body.status).toBe("complete");
    expect(screen.queryByText("Your changes were saved.")).toBeNull();
    pending.resolve(committed({ sectionStatusList: [{ page_code: "D", status: "complete" }] }));
    expect(await screen.findByText("Your changes were saved.")).toBeVisible();
    expect(store.getState().sectionReducer.D).toBe("complete");
  });

  it("retries the same edit as one request and switches to the committed draft", async () => {
    const respond = vi.fn().mockResolvedValueOnce({ status: 500 }).mockResolvedValue(committed({ duplicated_cohort_id: 9 }));
    const { api, sectionPicker, store, router, input } = await renderForm({}, respond, "published");
    fireEvent.change(input, { target: { value: "03/15/2024" } });
    await save("Save & Continue");
    await screen.findByText("Your changes could not be saved.");
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/1");
    expect(sectionPicker).not.toHaveBeenCalled();
    await save("Save & Continue");
    await waitFor(() => expect(sectionPicker).toHaveBeenCalledWith("E"));
    const writes = api.calls.filter((c) => c.method === "POST");
    expect(writes.map((c) => c.path)).toEqual([savePath, savePath]);
    expect(writes[0].body).toEqual(writes[1].body);
    expect(writes[1].body).toMatchObject({
      info: { ci_confirmed_cancer_date: "2024-03-15", ci_confirmed_cancer_year: "2024" },
      counts: [{ cancer_id: 2, race_id: 5, ethnicity_id: 2, gender_id: 1, case_type_id: 1, cancer_counts: 12 }],
      status: "incomplete",
    });
    expect(store.getState().cohortIDReducer).toBe(9);
    expect(store.getState().sectionReducer.D).toBe("incomplete");
    expect(store.getState().unsavedChangesReducer).toBe(false);
    expect(router.state.location.pathname).toBe("/cohort/questionnaire/9");
  });
});
