import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderWithProviders } from "../../test/renderApp";
import { COHORT_ID, questionnaireRoutes } from "../../test/fixtures/questionnaire";
import EnrollmentCountsForm from "./EnrollmentCountsForm";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EnrollmentCountsForm B.2 date picker", () => {
  it("clears the warning when a typed date matches the loaded calendar day", async () => {
    mockFetch([
      ["POST", /^\/api\/questionnaire\/enrollment_counts\/1$/, () => ({
        data: { mostRecentDate: "2024-03-01T12:00:00" },
      })],
    ]);
    const store = createStore({ cohortIDReducer: COHORT_ID, cohortStatusReducer: "draft", user: { id: 7 } });
    renderWithProviders(<EnrollmentCountsForm sectionPicker={() => {}} />, { store, route: "/cohort/questionnaire/1" });
    const date = await screen.findByDisplayValue("03/01/2024");
    fireEvent.change(date, { target: { value: "03/15/2024" } });
    expect(store.getState().unsavedChangesReducer).toBe(true);
    fireEvent.change(date, { target: { value: "03/01/2024" } });
    expect(store.getState().unsavedChangesReducer).toBe(false);
  });

  it("flags the empty date after Save, then accepts a typed and a picked date", async () => {
    const api = mockFetch(questionnaireRoutes);
    const store = createStore({ cohortIDReducer: COHORT_ID, cohortStatusReducer: "draft", user: { id: 7 } });
    renderWithProviders(<EnrollmentCountsForm sectionPicker={() => {}} />, { store, route: "/cohort/questionnaire/1" });
    const dateInput = () => screen.getByPlaceholderText("MM/DD/YYYY");

    await waitFor(() =>
      expect(api.calls.some((c) => c.path === `/api/questionnaire/enrollment_counts/${COHORT_ID}`)).toBe(true),
    );
    await waitFor(() => expect(store.getState().enrollmentCountsReducer.mostRecentDate).toBe(""));
    expect(store.getState().enrollmentCountErrorReducer.mostRecentDate).toBe("Required Field");
    expect(dateInput()).not.toHaveClass("errorDate");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dateInput()).toHaveClass("form-control", "errorDate"));
    fireEvent.focus(dateInput());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Required Field");

    fireEvent.change(dateInput(), { target: { value: "03/15/2024" } });
    const typed = store.getState().enrollmentCountsReducer.mostRecentDate;
    expect([typed.getFullYear(), typed.getMonth(), typed.getDate()]).toEqual([2024, 2, 15]);
    expect(store.getState().enrollmentCountErrorReducer.mostRecentDate).toBeUndefined();
    expect(dateInput()).toHaveValue("03/15/2024");
    expect(dateInput()).not.toHaveClass("errorDate");

    fireEvent.click(dateInput());
    const popper = await waitFor(() => {
      const el = document.querySelector(".react-datepicker-popper");
      expect(el).not.toBeNull();
      return el;
    });
    // Fixed positioning keeps the calendar visible outside the panel's overflow.
    expect(popper.style.position).toBe("fixed");
    expect(popper.querySelector(".react-datepicker__current-month")).toHaveTextContent("March 2024");

    fireEvent.click(popper.querySelector(".react-datepicker__day--001:not(.react-datepicker__day--outside-month)"));
    expect(dateInput()).toHaveValue("03/01/2024");
    const picked = store.getState().enrollmentCountsReducer.mostRecentDate;
    expect([picked.getFullYear(), picked.getMonth(), picked.getDate()]).toEqual([2024, 2, 1]);
    await waitFor(() => expect(document.querySelector(".react-datepicker-popper")).toBeNull());
  });
});
