import { test, expect } from "@playwright/test";
import { mockBackend } from "./apiRoutes";

// react-tooltip on the comparison view's side headers (Details/FloatingSideHeader.jsx).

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

async function openComparison(page) {
  await page.goto("/select");
  await expect(page.getByText("Alpha Cohort Study").first()).toBeVisible();
  await settle(page);
  for (const id of [1, 2, 3]) {
    await page.locator(`#select_${id}`).click();
    await expect(page.locator(`#select_${id}`)).toBeChecked();
  }
  await page.locator("#compareButton").first().click();
  await expect(page.getByText("basicInfo overview").first()).toBeVisible();
  await settle(page);
}

const sideHeader = (page) => page.locator(".inner-fixed-header-column");
const trigger = (page) => sideHeader(page).locator(".body-header", { hasText: "Eligibility criteria" }).locator(".reactTooltip");
const tooltip = (page) => page.getByRole("tooltip").filter({ hasText: "Who could enroll" });

test("side header tooltip: hover shows the title", async ({ page }) => {
  await openComparison(page);
  await expect(trigger(page)).toBeVisible();
  await expect(tooltip(page)).toBeHidden();

  await trigger(page).hover();
  await expect(tooltip(page)).toBeVisible();
  await expect(tooltip(page)).toHaveText("Who could enroll");
  await expect(tooltip(page)).toHaveClass(/customeTheme/);
  await expect(tooltip(page)).toHaveCSS("background-color", "rgb(1, 133, 123)");
  await expect(tooltip(page)).toHaveCSS("color", "rgb(255, 255, 255)");
  // Wait for the fade-in so the screenshot is stable.
  await expect(tooltip(page)).toHaveCSS("opacity", "0.9");
  await expect(page).toHaveScreenshot("side-header-tooltip.png");

  await page.mouse.move(5, 5);
  await expect(tooltip(page)).toBeHidden();
});

test("side header tooltip: keyboard focus shows the title", async ({ page }) => {
  await openComparison(page);
  await trigger(page).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(trigger(page)).toBeFocused();
  await expect(tooltip(page)).toBeVisible();
  await expect(tooltip(page)).toHaveText("Who could enroll");

  await page.keyboard.press("Escape");
  await expect(tooltip(page)).toBeHidden();
});
