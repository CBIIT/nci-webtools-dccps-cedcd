import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { cohorts } from "../../src/test/fixtures/api";
import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";

test("Search Cohorts exports populated basic and advanced workbooks from Home", async ({ page }) => {
  const backend = await mockBackend(page, [
    ["POST", /^\/api\/export\/(select|advancedSelect)$/, ([, mode]) => ({
      status: 200,
      data: {
        filename: mode + ".xlsx",
        list: {
          Cohort_Selection: { header: [["Cohort Selection"]], rows: [cohorts[0]] },
          Criteria: { header: [[mode]] },
        },
      },
    })],
  ]);
  await page.goto("/cedcd/home");
  await page.getByRole("heading", { level: 2, name: "Search Cohorts" }).click();
  await expect(page.getByText(cohorts[0].cohort_name).first()).toBeVisible();

  for (const mode of ["select", "advancedSelect"]) {
    if (mode === "advancedSelect") await page.getByRole("button", { name: "Advanced Search" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Table" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(mode + ".xlsx");
    const book = XLSX.read(await readFile(await file.path()), { type: "buffer" });
    expect(book.SheetNames).toEqual(["Cohort_Selection", "Criteria"]);
    expect(book.Sheets.Cohort_Selection.A3.v).toBe(cohorts[0].cohort_name);
    expect(book.Sheets.Cohort_Selection.B3.v).toBe(cohorts[0].cohort_acronym);
    expect(book.Sheets.Cohort_Selection.D3.v).toBe(cohorts[0].enrollment_total);
    expect(book.Sheets.Criteria.A1.v).toBe(mode);
  }
  expect(backend.unhandled).toEqual([]);
});
