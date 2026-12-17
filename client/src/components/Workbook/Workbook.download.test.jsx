import React from "react";
import { render, fireEvent } from "@testing-library/react";
import * as XLSX from "xlsx";
import Workbook from "./Workbook";

// Uses the real file-saver to cover the browser download path (anchor with a
// `download` attribute and an object URL), unlike Workbook.test.jsx which mocks it.

function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

it("downloads the xlsx through an anchor click without adding a BOM", async () => {
  vi.useFakeTimers();
  const blobs = [];
  const createObjectURL = vi.fn((blob) => {
    blobs.push(blob);
    return "blob:mock-url";
  });
  const revokeObjectURL = vi.fn();
  Object.assign(URL, { createObjectURL, revokeObjectURL });

  const clicks = [];
  vi.spyOn(HTMLAnchorElement.prototype, "dispatchEvent").mockImplementation(function (event) {
    clicks.push({ type: event.type, download: this.download, href: this.href, rel: this.rel });
    return true;
  });

  const dataSource = (next) =>
    next({ filename: "compare_Basic_20250304.xlsx", list: { Rows: { header: [], rows: [{ name: "Alpha" }] } } });

  const { getByText } = render(
    <Workbook dataSource={dataSource} element={<button>Export</button>}>
      <Workbook.Sheet name="Rows">
        <Workbook.Column label="Name" value="name" />
      </Workbook.Sheet>
    </Workbook>,
  );

  fireEvent.click(getByText("Export"));
  vi.advanceTimersByTime(0);

  expect(clicks).toEqual([
    { type: "click", download: "compare_Basic_20250304.xlsx", href: "blob:mock-url", rel: "noopener" },
  ]);
  expect(blobs).toHaveLength(1);
  expect(blobs[0].type).toBe("application/octet-stream");

  vi.useRealTimers();
  const bytes = await readBlob(blobs[0]);
  // xlsx is a zip: it must start with "PK", not a UTF-8 BOM (EF BB BF).
  expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
  const workbook = XLSX.read(bytes, { type: "array" });
  expect(XLSX.utils.sheet_to_json(workbook.Sheets.Rows, { header: 1 })).toEqual([["Name"], ["Alpha"]]);
});
