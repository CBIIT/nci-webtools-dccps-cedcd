import { fireEvent, screen, waitFor } from "@testing-library/react";
import { saveAs } from "file-saver";
import { cohorts } from "../../test/fixtures/api";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";

vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  saveAs.mockReset();
  sessionStorage.clear();
});

it.each([
  ["select", "Cohort_Selection"],
  ["advancedSelect", "Cohort_Selection"],
  ["enrollment", "Enrollment_Counts"],
  ["cancer", "Cancer_Counts"],
  ["biospecimen", "Biospecimen_Counts"],
])("%s checks both statuses before downloading and accepts a valid empty retry", async (route, sheet) => {
  const records = route === "enrollment" ? { sections: [] } : { rows: [] };
  const data = {
    filename: route + ".xlsx",
    list: { [sheet]: { header: [["Title"]], ...records }, Criteria: { header: [] } },
  };
  // Include valid workbook data on both failures so neither status check can be skipped.
  const responses = [
    { __status: 500, body: { status: 200, data } },
    { status: 500, message: "private database error", data },
    { status: 200, data },
  ];
  const api = mockFetch([["POST", new RegExp("^/api/export/" + route + "$"), () => responses.shift()]]);
  await renderApp(route === "advancedSelect" ? "/select" : "/" + route);
  if (route === "advancedSelect") fireEvent.click(await screen.findByRole("button", { name: "Advanced Search" }));
  const button = await screen.findByRole("button", { name: "Export Table" });
  for (let attempt = 0; attempt < 2; attempt++) {
    fireEvent.click(button);
    expect(button).toBeDisabled();
    const alert = await screen.findByRole("alert");
    expect(button).toBeEnabled();
    expect(alert).toHaveTextContent(/unable to export.*try again/i);
    expect(alert).not.toHaveTextContent(/private database error/i);
    expect(saveAs).not.toHaveBeenCalled();
  }
  fireEvent.click(button);
  await waitFor(() => expect(saveAs).toHaveBeenCalledTimes(1));
  expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), data.filename);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(api.unhandled).toEqual([]);
});

it("exports all search pages without changing the current page or selection on failure", async () => {
  const api = mockFetch([
    ["POST", /^\/api\/cohort\/select$/, () => ({ status: 200, data: { list: cohorts, total: 18 } })],
    ["POST", /^\/api\/export\/select$/, () => ({ status: 500 })],
  ]);
  await renderApp("/select");
  fireEvent.click((await screen.findAllByRole("button", { name: "2" }))[0]);
  await screen.findAllByText("Viewing 16-18 of 18");
  fireEvent.click(screen.getByRole("checkbox", { name: "1" }));
  fireEvent.click(await screen.findByRole("button", { name: "Export Table" }));
  await screen.findByRole("alert");
  const request = api.calls.find((call) => call.path === "/api/export/select");
  expect(request.body.paging.page).toBe(0);
  // Selecting another row re-renders the page summary with the current paging state.
  fireEvent.click(screen.getByRole("checkbox", { name: "2" }));
  expect(screen.getByRole("checkbox", { name: "1" })).toBeChecked();
  expect(screen.getAllByText("Viewing 16-18 of 18")).toHaveLength(2);
  expect(saveAs).not.toHaveBeenCalled();
});

it.each([
  ["network failure", () => Promise.reject(new TypeError("offline"))],
  ["missing sheets", () => ({ status: 200, data: { filename: "invalid.xlsx", list: {} } })],
])("reports a %s without creating a workbook", async (_, respond) => {
  mockFetch([["POST", /^\/api\/export\/select$/, respond]]);
  await renderApp("/select");
  fireEvent.click(await screen.findByRole("button", { name: "Export Table" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/unable to export/i);
  expect(saveAs).not.toHaveBeenCalled();
});
