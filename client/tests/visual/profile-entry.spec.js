import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";

for (const source of ["enrollment", "cancer", "biospecimen", "select"]) {
  test(`open a profile from the ${source} table and return under /cedcd`, async ({ page }) => {
    const backend = await mockBackend(page);
    const path = `/cedcd/${source}`;
    await page.goto(path);
    if (source === "select") {
      await page.locator("#select_1").check();
      await page.locator("#select_2").check();
      await page.locator("#compareButton").first().click();
      await expect(page.getByText("basicInfo overview").first()).toBeVisible();
    }
    const link = page.locator("th").getByRole("link", { name: "ACS", exact: true }).first();
    await expect(link).toHaveAttribute("href", "/cedcd/cohort?id=1");
    await link.click();
    await expect(page).toHaveURL("/cedcd/cohort?id=1");
    await expect(page.locator("#cd_name")).toHaveText(/Alpha Cohort Study/);
    await page.goBack();
    await expect(page).toHaveURL(path);
    await expect(link).toBeVisible();
    expect(backend.unhandled).toEqual([]);
  });
}
