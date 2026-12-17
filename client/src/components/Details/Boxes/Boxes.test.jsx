import React from "react";
import { render, waitFor } from "@testing-library/react";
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
    ref.current.loadingData(next);
    vi.useRealTimers();

    expect(next).toHaveBeenCalledTimes(1);
    const data = next.mock.calls[0][0];
    expect(data.filename).toMatch(/^compare_.+_20250304\.xlsx$/);
    const [sheet] = Object.values(data.list);
    expect(sheet.header).toContainEqual(["Export Date:", "03/04/2025"]);
    expect(data).toMatchSnapshot();
  });
});
