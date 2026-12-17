import { test, expect } from "@playwright/test";
import { mockBackend } from "./apiRoutes";

const pages = [
  { name: "home", path: "/home", ready: (page) => page.getByRole("heading", { level: 2, name: "Search Cohorts" }) },
  { name: "select", path: "/select", ready: (page) => page.getByText("Alpha Cohort Study").first() },
  { name: "enrollment", path: "/enrollment", ready: (page) => page.getByRole("heading", { name: "Enrollment Counts" }) },
  { name: "cancer", path: "/cancer", ready: (page) => page.getByRole("heading", { name: "Cancer Counts" }) },
  { name: "biospecimen", path: "/biospecimen", ready: (page) => page.getByRole("heading", { name: "Biospecimen Counts" }) },
  { name: "about", path: "/about", ready: (page) => page.getByRole("heading", { level: 1, name: "About" }) },
  { name: "contact", path: "/contact", ready: (page) => page.getByRole("heading", { name: "Contact Us" }) },
  { name: "cohort", path: "/cohort?id=1", ready: (page) => page.locator("#cd_name", { hasText: "Alpha Cohort Study" }) },
  { name: "unauthorized", path: "/unauthorized", ready: (page) => page.getByRole("heading", { name: "Unauthorized" }) },
  { name: "not-found", path: "/no-such-page", ready: (page) => page.getByRole("heading", { name: "Page Not Found" }) },
];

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

async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

for (const { name, path, ready } of pages) {
  test(`${name} page`, async ({ page }) => {
    await page.goto(path);
    await expect(ready(page)).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}

test("cohort comparison view", async ({ page }) => {
  await page.goto("/select");
  await expect(page.getByText("Alpha Cohort Study").first()).toBeVisible();
  // Later lookup responses re-render the table and can drop an early selection.
  await settle(page);
  for (const id of [1, 2, 3]) {
    await page.locator(`#select_${id}`).click();
    await expect(page.locator(`#select_${id}`)).toBeChecked();
  }
  await page.locator("#compareButton").first().click();
  await expect(page.getByText("basicInfo overview").first()).toBeVisible();
  await settle(page);
  await expect(page).toHaveScreenshot("compare.png", { fullPage: true });
});
