import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";

test("downloads a readable enrollment workbook after reloading a /cedcd deep link", async ({ page }) => {
  const row = { Ethnicity: "Hispanic/Latino", Race: "Asian", ACS: 120, BHC: 45, GNS: "N/P", total: 165 };
  const backend = await mockBackend(page, [
    ["POST", /^\/api\/export\/enrollment$/, () => ({
      status: 200,
      data: {
        filename: "enrollment_20250304.xlsx",
        list: {
          Enrollment_Counts: {
            header: [["Enrollment Counts"]],
            sections: [{ header: [["Enrollment: Females"]], rows: [row] }],
          },
          Criteria: { header: [["Sex:"], [" - Female"]] },
        },
      },
    })],
  ]);
  await page.goto("/cedcd/enrollment");
  const button = page.getByRole("button", { name: "Export Table" });
  await expect(button).toBeVisible();
  await page.reload();
  const download = page.waitForEvent("download");
  await button.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("enrollment_20250304.xlsx");
  const book = XLSX.read(await readFile(await file.path()), { type: "buffer" });
  expect(book.SheetNames).toEqual(["Enrollment_Counts", "Criteria"]);
  expect(XLSX.utils.sheet_to_json(book.Sheets.Enrollment_Counts, { range: 2 })).toEqual([row]);
  expect(book.Sheets.Criteria.A1.v).toBe("Sex:");
  expect(book.Sheets.Criteria.A2.v).toBe(" - Female");
  expect(backend.unhandled).toEqual([]);
});

test("cancer workbook labels the original Gender data column Sex", async ({ page }) => {
  const row = { Cancer: "Breast", Gender: "Female", Ethnicity: "Hispanic/Latino", Race: "Asian", ACS: 12 };
  await mockBackend(page, [
    ["POST", /^\/api\/export\/cancer$/, () => ({
      status: 200,
      data: {
        filename: "cancer_20250304.xlsx",
        list: {
          Cancer_Counts: { header: [["Cancer Counts"]], rows: [row] },
          Criteria: { header: [["Sex:"], [" - Female"]] },
        },
      },
    })],
  ]);
  await page.goto("/cancer");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Table" }).click();
  const file = await download;
  const book = XLSX.read(await readFile(await file.path()), { type: "buffer" });
  expect(book.Sheets.Cancer_Counts.B2.v).toBe("Sex");
  expect(book.Sheets.Cancer_Counts.B3.v).toBe("Female");
});
