import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { mockFetch } from "../../../test/mockFetch";
import BasicInfo from "./BasicInfo";
import Baseline from "./Baseline";
import Followup from "./Followup";
import Cancer from "./Cancer";
import Mortality from "./Mortality";
import Linkages from "./Linkages";
import Specimen from "./Specimen";

const boxes = [
  ["BasicInfo", BasicInfo, "basicInfo"],
  ["Baseline", Baseline, "baseline"],
  ["Followup", Followup, "followup"],
  ["Cancer", Cancer, "cancer"],
  ["Mortality", Mortality, "mortality"],
  ["Linkages", Linkages, "linkages"],
  ["Specimen", Specimen, "specimen"],
];

let api;

beforeEach(() => {
  api = mockFetch();
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Details boxes export data", () => {
  it.each(boxes)("%s shows a failed comparison without offering an empty export", async (_, Box, endpoint) => {
    mockFetch([["POST", new RegExp(`/details/${endpoint}$`), () => ({ __status: 500, body: { status: 500 } })]]);
    const container = document.createElement("div");
    container.id = "cedcd-main-content";
    document.body.appendChild(container);
    render(<MemoryRouter><Box cohorts={[1]} /></MemoryRouter>, { container });
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load/i);
    expect(screen.queryByRole("button", { name: /export table/i })).not.toBeInTheDocument();
  });

  it("distinguishes an empty comparison from a failed request", async () => {
    mockFetch([["POST", /details\/basicInfo$/, () => ({ status: 200, data: { cohorts: [], list: [] } })]]);
    const container = document.createElement("div");
    container.id = "cedcd-main-content";
    document.body.appendChild(container);
    render(<MemoryRouter><BasicInfo cohorts={[]} /></MemoryRouter>, { container });
    expect(await screen.findByRole("status")).toHaveTextContent(/no cohorts/i);
    expect(screen.queryByRole("button", { name: /export table/i })).not.toBeInTheDocument();
  });

  it.each(boxes)("%s builds a dated export", async (name, Box, endpoint) => {
    // Boxes read the width of #cedcd-main-content while rendering.
    const container = document.createElement("div");
    container.id = "cedcd-main-content";
    document.body.appendChild(container);

    const ref = React.createRef();
    render(
      <MemoryRouter>
        <Box ref={ref} cohorts={[1, 2, 3]} saveHistory={() => {}} />
      </MemoryRouter>,
      { container },
    );

    await waitFor(() => expect(ref.current.state.list.length).toBeGreaterThan(0));
    expect(api.calls.find((c) => c.path === `/api/cohort/details/${endpoint}`).body).toEqual({ cohorts: [1, 2, 3] });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2025, 2, 4, 12, 0, 0));
    const next = vi.fn();
    vi.stubGlobal("location", new URL("https://cedcd.nci.nih.gov/"));
    ref.current.loadingData(next);
    vi.useRealTimers();

    expect(next).toHaveBeenCalledTimes(1);
    const data = next.mock.calls[0][0];
    expect(data.filename).toMatch(/^compare_.+_20250304\.xlsx$/);
    const [sheet] = Object.values(data.list);
    expect(sheet.header).toContainEqual(["Export Date:", "03/04/2025"]);
    expect(data).toMatchSnapshot();
  });

  it("dates the export in local time near midnight", async () => {
    vi.stubEnv("TZ", "America/New_York");
    const container = document.createElement("div");
    container.id = "cedcd-main-content";
    document.body.appendChild(container);
    const ref = React.createRef();
    render(
      <MemoryRouter>
        <BasicInfo ref={ref} cohorts={[1]} saveHistory={() => {}} />
      </MemoryRouter>,
      { container },
    );
    await waitFor(() => expect(ref.current.state.list.length).toBeGreaterThan(0));

    vi.useFakeTimers({ toFake: ["Date"] });
    // 23:30 on March 4 in New York, already March 5 in UTC. moment() formatted this as 20250304 / 03/04/2025.
    vi.setSystemTime(new Date("2025-03-05T04:30:00.000Z"));
    vi.stubGlobal("location", new URL("https://cedcd-qa.nci.nih.gov/cedcd/"));
    const next = vi.fn();
    ref.current.loadingData(next);
    vi.useRealTimers();
    vi.unstubAllEnvs();

    const data = next.mock.calls[0][0];
    expect(data.filename).toBe("compare_Basic Info_20250304.xlsx");
    expect(data.list.Basic_Info.header[0][0]).toContain("(cedcd-qa.nci.nih.gov)");
    expect(Object.values(data.list)[0].header).toContainEqual(["Export Date:", "03/04/2025"]);
  });
});
