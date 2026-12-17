import React from "react";
import { render, fireEvent } from "@testing-library/react";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import Workbook from "./Workbook";

vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

// Hide the internal SSF._table so the export can't depend on it.
vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal();
  const { _table, ...SSF } = actual.SSF;
  return { ...actual, SSF };
});

function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

afterEach(() => {
  saveAs.mockReset();
});

it("does not use the internal XLSX.SSF._table", () => {
  expect(XLSX.SSF._table).toBeUndefined();
});

it("exports rows and sections as an xlsx file", async () => {
  const dataSource = (next) =>
    next({
      filename: "export.xlsx",
      list: {
        Rows: {
          header: [["Export Date:", new Date(Date.UTC(2024, 2, 4, 12))], []],
          rows: [
            { name: "Alpha", count: 10 },
            { name: "Beta", count: 0 },
          ],
        },
        Sections: {
          header: [["Title"]],
          sections: [{ header: [["Section A"]], rows: [{ name: "Gamma", count: 3 }] }],
        },
      },
    });

  const { getByText } = render(
    <Workbook dataSource={dataSource} element={<button>Export</button>}>
      <Workbook.Sheet name="Rows">
        <Workbook.Column label="Name" value="name" />
        <Workbook.Column label="Count" value="count" />
      </Workbook.Sheet>
      <Workbook.Sheet name="Sections">
        <Workbook.Column label="Name" value="name" />
        <Workbook.Column label="Count" value="count" />
      </Workbook.Sheet>
    </Workbook>,
  );

  fireEvent.click(getByText("Export"));

  expect(saveAs).toHaveBeenCalledTimes(1);
  const [blob, filename] = saveAs.mock.calls[0];
  expect(filename).toBe("export.xlsx");

  const workbook = XLSX.read(await readBlob(blob), { type: "array", cellNF: true });
  expect(workbook.SheetNames).toEqual(["Rows", "Sections"]);

  const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Rows, { header: 1, raw: true, defval: null });
  expect(rows.slice(2)).toEqual([
    ["Name", "Count"],
    ["Alpha", 10],
    // Missing values become "" and are then written as 0, because "" == 0.
    ["Beta", 0],
  ]);
  const dateCell = workbook.Sheets.Rows.B1;
  expect(dateCell.t).toBe("n");
  expect(dateCell.z).toBe("m/d/yy");
  expect(dateCell.w).toBe("3/4/24");
  // "m/d/yy" maps to Excel's built-in short-date format, not a custom format.
  const zip = XLSX.CFB.read(await readBlob(blob), { type: "array" });
  const styles = new TextDecoder().decode(XLSX.CFB.find(zip, "/xl/styles.xml").content);
  expect(styles).toMatch(/<xf numFmtId="14"[^>]*applyNumberFormat="1"/);
  expect(styles).not.toMatch(/<numFmt numFmtId="14"/);
  expect(XLSX.SSF.parse_date_code(dateCell.v)).toMatchObject({ y: 2024, m: 3, d: 4 });

  const sections = XLSX.utils.sheet_to_json(workbook.Sheets.Sections, { header: 1, raw: true, defval: null });
  expect(sections).toEqual([["Title", null], ["Section A", null], ["Name", "Count"], ["Gamma", 3]]);
});
