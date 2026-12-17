import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderWithProviders } from "../../test/renderApp";
import { COHORT_ID, questionnaireCohort, questionnaireLookup } from "../../test/fixtures/questionnaire";
import CancerInfoForm from "./CancerInfoForm";

async function renderForm(cancerInfo) {
  const api = mockFetch([
    ["POST", /^\/api\/questionnaire\/update_cancer_info\/(\d+)$/, () => ({ status: 200, data: {} })],
    ["POST", /^\/api\/questionnaire\/update_cancer_count\/(\d+)$/, () => ({ status: 200 })],
    ["POST", /^\/api\/questionnaire\/cohort\/(\d+)$/, () => ({ status: 200 })],
    ["GET", /^\/api\/questionnaire\/cohort\/(\d+)$/, () => questionnaireCohort],
  ]);
  const store = createStore({
    cohort: { ...questionnaireCohort, cancer_info: [cancerInfo] },
    lookupReducer: questionnaireLookup,
    cohortIDReducer: COHORT_ID,
    cohortStatusReducer: "draft",
    user: { id: 7, role: "CohortAdmin" },
  });
  const view = renderWithProviders(<CancerInfoForm sectionPicker={() => {}} />, { store, route: "/cohort/questionnaire/1" });
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  fireEvent.click(screen.getByText("Cancer Information"));
  // The panel scrolls itself into view 100 ms after opening; let that finish before the test unmounts it.
  await waitFor(() => expect(scrollTo).toHaveBeenCalled());
  return { ...view, api, input: document.getElementById("ci_confirmed_cancer_date") };
}

const savedDate = (api) =>
  api.calls.find((c) => c.path === `/api/questionnaire/update_cancer_info/${COHORT_ID}`)?.body[0].ci_confirmed_cancer_date;

// The other D fields are empty, so Save asks for confirmation before saving.
async function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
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
