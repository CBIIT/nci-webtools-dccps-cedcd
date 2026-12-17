import { screen, waitFor } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";

let api;

beforeEach(() => {
  api = mockFetch();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const pages = [
  ["/about", "About"],
  ["/contact", "Contact Us"],
  ["/select", "Search Cohorts"],
  ["/enrollment", "Enrollment Counts"],
  ["/cancer", "Cancer Counts"],
  ["/biospecimen", "Biospecimen Counts"],
  ["/unauthorized", "Unauthorized"],
  ["/no-such-page", "Page Not Found"],
];

describe("public routes", () => {
  it("renders /home", async () => {
    await renderApp("/home");
    for (const name of ["Search Cohorts", "Enrollment Counts", "Cancer Counts", "Biospecimen Counts"]) {
      expect(screen.getAllByRole("heading", { level: 2, name }).length).toBeGreaterThan(0);
    }
    await waitFor(() => expect(api.unhandled).toEqual([]));
  });

  it.each(pages)("renders %s", async (route, heading) => {
    await renderApp(route);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    await waitFor(() => expect(api.unhandled).toEqual([]));
  });

  it("renders /select with fixture cohorts", async () => {
    await renderApp("/select");
    expect(await screen.findByText("Alpha Cohort Study")).toBeInTheDocument();
    expect(screen.getByText("03/04/2024")).toBeInTheDocument();
    expect(api.calls.some((c) => c.path === "/api/cohort/select")).toBe(true);
    expect(api.unhandled).toEqual([]);
  });

  it("renders /enrollment with fixture counts", async () => {
    await renderApp("/enrollment");
    await waitFor(() => expect(api.calls.some((c) => c.path === "/api/cohort/enrollment")).toBe(true));
    expect(api.unhandled).toEqual([]);
  });

  it("renders the cohort profile for /cohort?id=1", async () => {
    await renderApp("/cohort?id=1");
    await waitFor(() => expect(document.querySelector("#cd_name")).toHaveTextContent("Alpha Cohort Study"));
    expect(document.querySelector("#cd_acronym")).toHaveTextContent("ACS");
    expect(screen.getByText("03/04/2024")).toBeInTheDocument();
    expect(api.unhandled).toEqual([]);
  });
});
