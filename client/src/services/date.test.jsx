import React from "react";
import { render } from "@testing-library/react";
import FormattedDate from "../components/controls/FormattedDate";
import { FILE_DATE, formatDate, toDate } from "./date";

// Expected values were produced by moment 2.30 (`moment(value).format("MM/DD/YYYY")`) before it was removed.
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("formatDate", () => {
  const newYork = [
    ["UTC noon", "2024-03-04T12:00:00.000Z", "03/04/2024"],
    ["UTC instant before local midnight", "2024-03-05T03:30:00.000Z", "03/04/2024"],
    ["UTC midnight (previous local day)", "2024-03-04T00:00:00.000Z", "03/03/2024"],
    ["UTC new year (previous local year)", "2024-01-01T03:00:00Z", "12/31/2023"],
    ["explicit offset", "2024-03-04T00:00:00+05:30", "03/03/2024"],
    ["date only (local)", "2024-03-04", "03/04/2024"],
    ["space-separated local time", "2024-03-04 23:59:59", "03/04/2024"],
    ["local time without offset", "2024-03-04T00:00:00", "03/04/2024"],
    ["non-ISO string (Date fallback)", "03/04/2024", "03/04/2024"],
    ["RFC 2822 string", "Mon, 04 Mar 2024 12:00:00 GMT", "03/04/2024"],
    ["Date object", new Date(2024, 2, 4, 0, 0), "03/04/2024"],
    ["epoch milliseconds", 1709553600000, "03/04/2024"],
  ];

  it.each(newYork)("matches moment in America/New_York: %s", (_, value, expected) => {
    vi.stubEnv("TZ", "America/New_York");
    expect(formatDate(value)).toBe(expected);
  });

  it.each([
    ["2024-03-04T12:00:00.000Z", "03/04/2024"],
    ["2024-03-04T20:00:00.000Z", "03/05/2024"],
    ["2024-03-04", "03/04/2024"],
  ])("matches moment in Asia/Kolkata: %s", (value, expected) => {
    vi.stubEnv("TZ", "Asia/Kolkata");
    expect(formatDate(value)).toBe(expected);
  });

  it("formats with other patterns", () => {
    vi.stubEnv("TZ", "America/New_York");
    expect(formatDate("2024-03-05T03:30:00.000Z", FILE_DATE)).toBe("20240304");
  });

  it.each([null, undefined, "", "not a date", {}])("returns an empty string for %p", (value) => {
    expect(formatDate(value)).toBe("");
    expect(toDate(value)).toBeNull();
  });
});

describe("FormattedDate", () => {
  it("renders a <time> element with an ISO date attribute", () => {
    vi.stubEnv("TZ", "America/New_York");
    const { container } = render(<FormattedDate value="2024-03-05T03:30:00.000Z" />);
    const time = container.querySelector("time");
    expect(time).toHaveTextContent("03/04/2024");
    expect(time).toHaveAttribute("dateTime", "2024-03-04");
  });

  it("renders an empty <time> without a dateTime for a missing date", () => {
    const { container } = render(<FormattedDate value={null} />);
    const time = container.querySelector("time");
    expect(time).toHaveTextContent("");
    expect(time).not.toHaveAttribute("dateTime");
  });
});
