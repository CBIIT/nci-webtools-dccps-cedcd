import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";

let backend;
let pageErrors;

test.beforeEach(async ({ page }) => {
  backend = await mockBackend(page);
  pageErrors = [];
  // index.html calls _satellite.pageBottom(), which throws because Adobe Launch is blocked.
  page.on("pageerror", (error) => {
    if (!/_satellite/.test(error.message)) pageErrors.push(error.message);
  });
});

test.afterEach(() => {
  expect(backend.unhandled).toEqual([]);
  expect(pageErrors).toEqual([]);
});

async function openHelp(page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  // Font Awesome is blocked, so the help icon has no size to click on.
  await page.locator("a:has(.fa-question-circle)").dispatchEvent("click");
}

const tooltip = (page) => page.getByRole("alertdialog");

// The tooltip renders transparent while Joyride scrolls and positions it, and its buttons stay
// disabled until the step is shown.
async function tooltipShown(page, text) {
  await expect(tooltip(page).getByText(text, { exact: true })).toBeVisible();
  await expect(tooltip(page).locator("[data-action=primary]")).toBeEnabled();
  await expect(page.getByTestId("floater")).toHaveCSS("opacity", "1");
}

for (const [heading, path, help] of [
  ["Search Cohorts", "/select", "1 of 3"],
  ["Enrollment Counts", "/enrollment", "Enrollment Help"],
  ["Cancer Counts", "/cancer", "Cancer Help"],
  ["Biospecimen Counts", "/biospecimen", "Biospecimen Help"],
]) {
  test("Home card opens the correct help tour for " + heading, async ({ page }) => {
    await page.goto("/home");
    await page.waitForLoadState("networkidle");
    await page.getByRole("heading", { level: 2, name: heading }).click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
    await openHelp(page);
    await tooltipShown(page, help);
  });
}

test("search cohorts help tour", async ({ page }) => {
  await page.goto("/select");
  await expect(page.getByText("Alpha Cohort Study").first()).toBeVisible();
  await openHelp(page);

  await tooltipShown(page, "1 of 3");
  await expect(tooltip(page).getByRole("button", { name: "Back" })).toHaveCount(
    0,
  );
  await expect(page).toHaveScreenshot("tour-select-1.png");

  await tooltip(page).getByRole("button", { name: "Next" }).click();
  await expect(
    tooltip(page).getByText("2 of 3", { exact: true }),
  ).toBeVisible();

  await tooltip(page).getByRole("button", { name: "Next" }).click();
  await tooltipShown(page, "3 of 3");
  await expect(page).toHaveScreenshot("tour-select-3.png");

  await tooltip(page).getByRole("button", { name: "Back" }).click();
  await expect(
    tooltip(page).getByText("2 of 3", { exact: true }),
  ).toBeVisible();
  await tooltip(page).getByRole("button", { name: "Next" }).click();
  await tooltip(page).getByRole("button", { name: "Done" }).click();
  await expect(tooltip(page)).toHaveCount(0);

  await openHelp(page);
  await expect(
    tooltip(page).getByText("1 of 3", { exact: true }),
  ).toBeVisible();
  await tooltip(page).getByRole("button", { name: "Close" }).click();
  await expect(tooltip(page)).toHaveCount(0);
});

test("enrollment counts help tour", async ({ page }) => {
  await page.goto("/enrollment");
  await expect(
    page.getByRole("heading", { name: "Enrollment Counts" }),
  ).toBeVisible();
  await openHelp(page);
  await tooltipShown(page, "Enrollment Help");
  await expect(tooltip(page)).toContainText("Starting with Sex");
  await expect(page).toHaveScreenshot("tour-enrollment.png");
  await page.keyboard.press("Escape");
  await expect(tooltip(page)).toHaveCount(0);
});

for (const [path, heading, title] of [
  ["/cancer", "Cancer Counts", "Cancer Help"],
  ["/biospecimen", "Biospecimen Counts", "Biospecimen Help"],
]) {
  test(`${title.toLowerCase()} tour opens`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await openHelp(page);
    await expect(tooltip(page).getByText(title)).toBeVisible();
    await expect(tooltip(page)).toContainText(path === "/cancer" ? "Starting with Sex" : "Specimen Type");
    await expect(tooltip(page)).not.toContainText(/gender/i);
    await tooltip(page).getByRole("button", { name: "Done" }).click();
    await expect(tooltip(page)).toHaveCount(0);
  });
}
