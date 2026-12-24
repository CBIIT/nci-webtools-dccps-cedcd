import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";
import { cohorts } from "../../src/test/fixtures/api";

for (const [route, sheet] of [
  ["select", "Cohort_Selection"],
  ["advancedSelect", "Cohort_Selection"],
  ["enrollment", "Enrollment_Counts"],
  ["cancer", "Cancer_Counts"],
  ["biospecimen", "Biospecimen_Counts"],
]) {
  test(route + " keeps the selected filter and only downloads on a successful retry", async ({ page }) => {
    const requests = [];
    const downloads = [];
    page.on("download", (file) => downloads.push(file.suggestedFilename()));
    const search = sheet === "Cohort_Selection";
    const row = search ? cohorts[0] : { ACS: 24, Cancer: "Breast", Gender: "Female", Race: "Asian" };
    const records = route === "enrollment" ? { sections: [{ header: [["Females"]], rows: [row] }] } : { rows: [row] };
    const backend = await mockBackend(page, [
      ["POST", new RegExp("^/api/export/" + route + "$"), (_, body) => {
        requests.push(body);
        if (requests.length === 1) return { status: 500, message: "private failure details" };
        return {
          status: 200,
          data: {
            filename: route + ".xlsx",
            list: { [sheet]: { header: [[sheet]], ...records }, Criteria: { header: [] } },
          },
        };
      }],
    ]);

    await page.goto("/cedcd/" + (search ? "select" : route));
    if (route === "advancedSelect") await page.getByRole("button", { name: "Advanced Search" }).click();
    const button = page.getByRole("button", { name: "Export Table" });
    await expect(button).toBeVisible();
    const specimen = route === "biospecimen";
    const filter = page.getByRole("button", { name: specimen ? /^Specimen Type\b/ : /^Sex\b/ });
    await filter.click();
    await page.getByRole("checkbox", { name: specimen ? "Serum and/or Plasma" : "Females", exact: true }).check();
    await filter.click();

    await button.click();
    const alert = page.getByRole("alert");
    await expect(alert).toHaveText(/unable to export.*try again/i);
    await expect(alert).not.toContainText("private failure details");
    expect(downloads).toEqual([]);
    await expect(filter).toContainText("1");
    if (route === "select") expect(requests[0].filter.participant.gender).toEqual([1]);
    else if (route === "advancedSelect") expect(requests[0].advancedFilter.gender).toEqual([1]);
    else expect(requests[0].filter[specimen ? "specimen" : "gender"]).toEqual([1]);

    const download = page.waitForEvent("download");
    await button.click();
    expect(await (await download).failure()).toBeNull();
    expect(downloads).toEqual([route + ".xlsx"]);
    expect(requests).toEqual([requests[0], requests[0]]);
    await expect(alert).toHaveCount(0);
    expect(backend.unhandled).toEqual([]);
  });
}
