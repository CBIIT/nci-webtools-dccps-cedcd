import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";

let api;
let consoleError;

// Warnings fixed for React 19 readiness; any of these coming back means a regression.
const readinessWarnings = [
  /javascript: URLs/,
  /`checked` prop to a form field without an `onChange` handler/,
  /unique "key" prop/,
  /Failed prop type/,
  /state update on an unmounted component/,
];

beforeEach(() => {
  api = mockFetch();
  window.sessionStorage.clear();
  consoleError = vi.spyOn(console, "error");
});

afterEach(() => {
  const messages = consoleError.mock.calls.map((args) => args.join(" "));
  consoleError.mockRestore();
  vi.unstubAllGlobals();
  expect(messages.filter((m) => readinessWarnings.some((re) => re.test(m)))).toEqual([]);
});

function expectNoJavascriptUrls(container) {
  expect(container.querySelectorAll('[href^="javascript:" i]')).toHaveLength(0);
}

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
    const { container } = await renderApp(route);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    await waitFor(() => expect(api.unhandled).toEqual([]));
    expectNoJavascriptUrls(container);
  });

  it("renders /select with fixture cohorts", async () => {
    await renderApp("/select");
    expect(await screen.findByText("Alpha Cohort Study")).toBeInTheDocument();
    expect(screen.getByText("03/04/2024")).toBeInTheDocument();
    expect(api.calls.some((c) => c.path === "/api/cohort/select")).toBe(true);
    expect(api.unhandled).toEqual([]);
  });

  it("uses buttons for the /select page actions", async () => {
    const { container } = await renderApp("/select");
    await screen.findByText("Alpha Cohort Study");
    expectNoJavascriptUrls(container);
    for (const name of ["Advanced Search", "Clear All", /Export Table/, "View All", /Cohort Name/]) {
      const buttons = screen.getAllByRole("button", { name });
      for (const button of buttons) expect(button).toHaveAttribute("type", "button");
    }
  });

  it("toggles a filter checkbox through onChange", async () => {
    await renderApp("/select");
    await screen.findByText("Alpha Cohort Study");
    const checkbox = await waitFor(() => {
      const el = document.querySelector("#gender_checkbox_1");
      expect(el).not.toBeNull();
      return el;
    });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(document.querySelector("#gender_checkbox_1")).toBeChecked();
  });

  it("ignores cohort search results that arrive after /select unmounts", async () => {
    let release;
    const pending = new Promise((resolve) => (release = resolve));
    api = mockFetch([["POST", /^\/api\/cohort\/select$/, () => pending]]);
    const { unmount } = await renderApp("/select");
    await waitFor(() => expect(api.calls.some((c) => c.path === "/api/cohort/select")).toBe(true));
    unmount();
    await act(async () => {
      release({ data: { list: [], total: 0 } });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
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

  it("opens the cohort profile from a /select list link", async () => {
    await renderApp("/select");
    fireEvent.click(await screen.findByRole("link", { name: /Alpha Cohort Study/ }));
    await waitFor(() => expect(document.querySelector("#cd_name")).toHaveTextContent("Alpha Cohort Study"));
    expect(api.calls.some((c) => c.method === "GET" && c.path === "/api/cohort/1")).toBe(true);
    expect(api.unhandled).toEqual([]);
  });

  it("reads the id from a query string with other and encoded parameters", async () => {
    await renderApp("/cohort?tab=1&id=%31");
    await waitFor(() => expect(document.querySelector("#cd_name")).toHaveTextContent("Alpha Cohort Study"));
    expect(api.calls.some((c) => c.path === "/api/cohort/1")).toBe(true);
    expect(api.unhandled).toEqual([]);
  });

  it("shows the invalid-ID message for an unknown id", async () => {
    await renderApp("/cohort?id=999");
    expect(await screen.findByText(/999 is an invalid Cohort ID\./)).toBeInTheDocument();
    expect(document.querySelector("#cd_name")).toBeNull();
    expect(api.unhandled).toEqual([]);
  });

  it("requests /api/cohort/undefined and shows the invalid-ID message when id is missing", async () => {
    api = mockFetch([["GET", /^\/api\/cohort\/undefined$/, () => ({ status: 200 })]]);
    await renderApp("/cohort");
    expect(await screen.findByText(/is an invalid Cohort ID\./)).toBeInTheDocument();
    expect(api.calls.some((c) => c.path === "/api/cohort/undefined")).toBe(true);
    expect(api.unhandled).toEqual([]);
  });
});
