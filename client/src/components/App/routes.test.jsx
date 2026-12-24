import { act } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";
import { cohortProfile, cohorts, lookups } from "../../test/fixtures/api";
import Details from "../Details/Details";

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
  it.each([
    ["/enrollment", ["Males", "Females", "Unknown/Not Reported"]],
    ["/cancer", ["Males", "Females"]],
    ["/select", ["All", "Males", "Females"]],
  ])("preserves the field-specific Sex options on %s", async (route, expected) => {
    // Match lu_gender in cedcd_Tables.sql, including separate IDs for Unknown and All.
    const gender = ["Female", "Male", "Unknown", "All"].map((gender, i) => ({ id: i + 1, gender }));
    api = mockFetch([
      ["POST", /^\/api\/cohort\/lookup$/, (_, { category }) => ({
        status: 200,
        data: { list: category === "gender" ? gender : lookups[category] || [] },
      })],
    ]);
    await renderApp(route);
    const button = await screen.findByRole("button", { name: /^Sex\b/ });
    if (button.getAttribute("aria-expanded") === "false") fireEvent.click(button);
    await waitFor(() => {
      const boxes = document.querySelectorAll('input[id^="gender_checkbox_"]');
      expect(Array.from(boxes, (box) => box.labels[0].textContent)).toEqual(expected);
    });
  });

  it("identifies the Sex filter in the Advanced Search operator tooltip", async () => {
    await renderApp("/select");
    fireEvent.click(await screen.findByRole("button", { name: "Advanced Search" }));
    expect(await screen.findByTitle("Boolean operation between options in the Sex filter")).toBeVisible();
  });

  it("renders /home", async () => {
    await renderApp("/home");
    for (const name of ["Search Cohorts", "Enrollment Counts", "Cancer Counts", "Biospecimen Counts"]) {
      expect(screen.getAllByRole("heading", { level: 2, name }).length).toBeGreaterThan(0);
    }
    await waitFor(() => expect(api.unhandled).toEqual([]));
  });

  it("keeps the retired table and export off Home", async () => {
    await renderApp("/home");
    await screen.findByRole("heading", { name: "Search Cohorts", level: 2 });
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText(/Export Table/i)).not.toBeInTheDocument();
    expect(api.calls.map((call) => call.path)).not.toContain("/api/cohort/list");
    expect(api.calls.map((call) => call.path)).not.toContain("/api/export/home");
    expect(api.unhandled).toEqual([]);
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
    // React 18 no longer warns about updates after unmount, so check the _isMounted guard directly.
    const setState = vi.spyOn(Details.prototype, "setState");
    await act(async () => {
      release({ data: { list: [], total: 0 } });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(setState).not.toHaveBeenCalled();
    setState.mockRestore();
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

  describe("dates (formerly react-moment, values checked against moment)", () => {
    beforeEach(() => vi.stubEnv("TZ", "America/New_York"));
    afterEach(() => vi.unstubAllEnvs());

    it("shows the cohort profile Last Updated date in local time", async () => {
      api = mockFetch([
        ["GET", /^\/api\/cohort\/1$/, () => ({ status: 200, data: { ...cohortProfile, update_time: "2024-03-05T03:30:00.000Z" } })],
      ]);
      await renderApp("/cohort?id=1");
      await waitFor(() => expect(document.querySelector("#cd_name")).toHaveTextContent("Alpha Cohort Study"));
      const time = document.querySelector("#cd_lastupdate time");
      expect(time).toHaveTextContent(/^03\/04\/2024$/);
      expect(time).toHaveAttribute("dateTime", "2024-03-04");
      expect(api.unhandled).toEqual([]);
    });

    it("leaves the cohort profile Last Updated date empty when it is missing", async () => {
      api = mockFetch([["GET", /^\/api\/cohort\/1$/, () => ({ status: 200, data: { ...cohortProfile, update_time: null } })]]);
      await renderApp("/cohort?id=1");
      await waitFor(() => expect(document.querySelector("#cd_name")).toHaveTextContent("Alpha Cohort Study"));
      expect(document.querySelector("#cd_lastupdate")).toHaveTextContent(/^$/);
      expect(screen.queryByText(/Invalid date/)).toBeNull();
    });

    it("shows /select publish dates in local time", async () => {
      const list = [
        { ...cohorts[0], publish_time: "2024-03-05T03:30:00.000Z" },
        { ...cohorts[1], publish_time: "2023-11-20" },
        { ...cohorts[2], publish_time: null },
      ];
      api = mockFetch([["POST", /^\/api\/cohort\/select$/, () => ({ status: 200, data: { list, total: list.length } })]]);
      await renderApp("/select");
      await screen.findByText("Alpha Cohort Study");
      const dates = [...document.querySelectorAll("tbody tr")]
        .filter((row) => row.querySelector("time"))
        .map((row) => row.querySelector("time").textContent);
      expect(dates).toEqual(["03/04/2024", "11/20/2023", ""]);
      expect(screen.queryByText(/Invalid date/)).toBeNull();
    });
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
