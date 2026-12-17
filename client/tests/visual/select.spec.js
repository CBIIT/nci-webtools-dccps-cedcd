import { test, expect } from "@playwright/test";
import { mockBackend } from "./apiRoutes";
import { adminRoutes, cohortAdmin } from "../../src/test/fixtures/admin";

// controls/Select (react-select) on the authenticated pages, with a stubbed session instead of the NIH login.

let backend;
let pageErrors;

test.beforeEach(async ({ page }) => {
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

const control = (page, inputId) => page.locator(".cedcd-select__control", { has: page.locator(`#${inputId}`) });
const option = (page, label) => page.locator(".cedcd-select__option", { hasText: label });

async function pick(page, inputId, label) {
  await control(page, inputId).click();
  await option(page, label).click();
}

test("add new cohort: owners chosen, owner menu open", async ({ page }) => {
  backend = await mockBackend(page, adminRoutes);
  await page.goto("/admin/newcohort");
  await expect(page.getByRole("heading", { name: "Add New Cohort" })).toBeVisible();
  await settle(page);

  // The override in index.scss must beat react-select's own placeholder colour (#808080).
  const placeholder = control(page, "cohort_owners_select").locator(".cedcd-select__placeholder");
  await expect(placeholder).toHaveCSS("color", "rgb(74, 74, 74)");

  await pick(page, "cu_type", "Survivor Cohort");
  await pick(page, "cohort_owners_select", "Ann Lee");
  await pick(page, "cohort_owners_select", "Cy Diaz");
  await control(page, "cohort_owners_select").click();
  await expect(option(page, "Bo Kim")).toBeVisible();
  await expect(page).toHaveScreenshot("add-cohort.png", { fullPage: true });
});

test("edit cohort: cohort loaded with its owners", async ({ page }) => {
  backend = await mockBackend(page, adminRoutes);
  await page.goto("/admin/editcohort");
  await expect(page.getByRole("heading", { name: "Edit Cohort" })).toBeVisible();
  await settle(page);
  await expect(control(page, "cohort_owners_select")).toHaveClass(/--is-disabled/);
  await pick(page, "edit_cohort_select", "Alpha Cohort Study (ACS)");
  await expect(control(page, "cohort_owners_select").locator(".cedcd-select__multi-value")).toHaveCount(2);
  // Blur the cohort picker so no focus ring or open menu is captured.
  await page.getByRole("heading", { name: "Edit Cohort" }).click();
  await expect(page).toHaveScreenshot("edit-cohort.png", { fullPage: true });
});

test("edit user: assigned cohorts", async ({ page }) => {
  backend = await mockBackend(page, adminRoutes);
  await page.goto("/admin/edituser/7");
  await expect(page.getByRole("heading", { name: "Edit User" })).toBeVisible();
  await expect(control(page, "cohort_select").locator(".cedcd-select__multi-value")).toHaveCount(2);
  await settle(page);
  await expect(page).toHaveScreenshot("edit-user.png", { fullPage: true });
});

test("questionnaire cohort picker: menu open", async ({ page }) => {
  backend = await mockBackend(page, [cohortAdmin]);
  await page.goto("/cohort/questionnaire");
  await expect(page.getByRole("heading", { name: "Select a Cohort" })).toBeVisible();
  await settle(page);
  await control(page, "select-cohort").click();
  await expect(option(page, "BC - Beta Cohort")).toBeVisible();
  await expect(page).toHaveScreenshot("select-cohort.png", { fullPage: true });
});
