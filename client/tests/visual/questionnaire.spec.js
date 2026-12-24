import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";
import {
  cohortAdminQuestionnaireRoutes,
  systemAdminQuestionnaireRoutes,
  questionnaireCohort,
  cohortBasicInfo,
} from "../../src/test/fixtures/questionnaire";

let backend;
let pageErrors;

async function setup(page, overrides) {
  backend = await mockBackend(page, overrides);
  pageErrors = [];
  // index.html calls _satellite.pageBottom(), which throws because Adobe Launch is blocked.
  page.on("pageerror", (error) => {
    if (!/_satellite/.test(error.message)) pageErrors.push(error.message);
  });
}

test.afterEach(() => {
  expect(backend.unhandled).toEqual([]);
  expect(pageErrors).toEqual([]);
});

async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

async function openQuestionnaire(page, section = "A") {
  await page.goto("/cohort/questionnaire/1");
  await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
  await settle(page);
  if (section !== "A") {
    await page.locator(".d-none.d-md-block").locator(`#section${section}`).click();
    await settle(page);
  }
  // Clicking a section leaves its status tooltip open under the pointer.
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
}

const aboutLink = (page) => page.getByRole("link", { name: "About", exact: true }).first();

// Opens each collapsible panel in turn and screenshots it. Only one panel is open at a time.
async function screenshotPanels(page, prefix) {
  const panels = page.locator(".collapsable-panel-container > div");
  const count = await panels.count();
  for (let i = 0; i < count; i++) {
    const panel = panels.nth(i);
    const toggle = panel.locator("> button.cedcd-btn");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The panel scrolls itself into view 100 ms after a click.
    await page.waitForTimeout(250);
    await page.mouse.move(0, 0);
    await expect(panel).toHaveScreenshot(`${prefix}-panel-${i + 1}.png`);
  }
}

const sections = ["A", "B", "C", "D", "E", "F", "G"];

test.describe("cohort owner questionnaire", () => {
  test.beforeEach(({ page }) => setup(page, cohortAdminQuestionnaireRoutes));

  for (const section of sections) {
    test(`section ${section}`, async ({ page }) => {
      await openQuestionnaire(page, section);
      await expect(page).toHaveScreenshot(`section-${section}.png`, { fullPage: true });
      await screenshotPanels(page, `section-${section}`);
    });
  }

  test("section status tooltip", async ({ page }) => {
    await openQuestionnaire(page);
    await page.locator(".d-none.d-md-block").locator("#sectionB").hover();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toHaveText("Incomplete");
    await settle(page);
    const box = await tooltip.boundingBox();
    await expect(page).toHaveScreenshot("status-tooltip.png", {
      clip: { x: box.x - 60, y: box.y - 20, width: box.width + 120, height: box.height + 60 },
    });
    await page.mouse.move(0, 0);
    await expect(tooltip).toHaveCount(0);
  });

  // B.2 (Enrollment Counts panel) and D.2 (Cancer Information panel). The clock is fixed so the
  // month shown, today's highlight and the maxDate cut-off stay the same.
  for (const [section, panelTitle, input] of [
    ["B", null, (page) => page.getByPlaceholder("MM/DD/YYYY")],
    ["D", "Cancer Information", (page) => page.locator("#ci_confirmed_cancer_date")],
  ]) {
    test(`section ${section} date picker open`, async ({ page }) => {
      await page.clock.setFixedTime(new Date("2024-03-20T10:00:00"));
      await openQuestionnaire(page, section);
      if (panelTitle) {
        await page.getByRole("button", { name: panelTitle }).click();
        await page.waitForTimeout(250);
      }
      const field = input(page);
      await field.click();
      await field.fill("03/15/2024");
      const calendar = page.locator(".react-datepicker-popper");
      await expect(calendar).toBeVisible();
      await expect(calendar.locator(".react-datepicker__current-month")).toHaveText("March 2024");
      await expect(calendar.locator(".react-datepicker__day--selected")).toHaveText("15");
      await page.mouse.move(0, 0);
      const a = await field.boundingBox();
      const b = await calendar.boundingBox();
      const x = Math.min(a.x, b.x) - 20;
      const y = Math.min(a.y, b.y) - 20;
      const clip = {
        x,
        y,
        width: Math.max(a.x + a.width, b.x + b.width) + 20 - x,
        height: Math.max(a.y + a.height, b.y + b.height) + 20 - y,
      };
      await expect(page).toHaveScreenshot(`section-${section}-date-picker.png`, { clip });

      await calendar.locator(".react-datepicker__day--010:not(.react-datepicker__day--outside-month)").click();
      await expect(field).toHaveValue("03/10/2024");
      await expect(calendar).toHaveCount(0);
    });
  }

  test("leave-page confirm modal", async ({ page }) => {
    await openQuestionnaire(page);
    await page.getByPlaceholder("Max of 5000 characters").fill("Unsaved edit");
    await page.evaluate(() => window.scrollTo(0, 0));
    await aboutLink(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Make sure all the changes were saved");
    await settle(page);
    await expect(page).toHaveScreenshot("leave-modal.png");

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/cohort\/questionnaire\/1$/);

    await aboutLink(page).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("section A with validation errors", () => {
  const errors = {
    clarification_contact: "Required Field",
    cohort_web_site: "Max of 200 characters",
    enrollment_total: "Required Field",
    enrollment_year_start: "Required Field",
    enrollment_ongoing: "Required Field",
    eligible_gender_id: "Required Field",
    current_age_min: "Required Field",
    dataCollection: "Required Field",
    requirements: "Required Field",
    strategy: "Required Field",
  };

  test.beforeEach(({ page }) =>
    setup(page, [
      ["POST", /^\/api\/questionnaire\/cohort_basic_info\/(\d+)$/, () => ({ data: cohortBasicInfo, error: errors })],
      ...cohortAdminQuestionnaireRoutes,
    ]),
  );

  test("validation modal, error tooltips and panels", async ({ page }) => {
    await openQuestionnaire(page);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("There were validation errors");
    await settle(page);
    await expect(page).toHaveScreenshot("validation-modal.png");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const reminder = page.getByPlaceholder("Max of 200 characters").first();
    await reminder.hover();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toHaveText("Max of 200 characters");
    const box = await tooltip.boundingBox();
    await expect(page).toHaveScreenshot("error-tooltip.png", {
      clip: { x: box.x - 60, y: box.y - 20, width: box.width + 120, height: box.height + 80 },
    });
    await page.mouse.move(0, 0);
    await expect(tooltip).toHaveCount(0);

    await screenshotPanels(page, "section-A-errors");
  });
});

test.describe("review comments modal", () => {
  test.beforeEach(({ page }) =>
    setup(page, [
      [
        "GET",
        /^\/api\/questionnaire\/cohort\/(\d+)$/,
        () => ({
          ...questionnaireCohort,
          status: "rejected",
          cohort_activity_log: [
            { activity: "rejected", create_time: "2024-03-04T12:00:00.000Z", notes: "Please complete section B." },
          ],
        }),
      ],
      ...cohortAdminQuestionnaireRoutes,
    ]),
  );

  test("opens and closes", async ({ page }) => {
    await openQuestionnaire(page);
    await page.getByRole("button", { name: "Review Comments" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("#review-comments")).toHaveValue("Please complete section B.");
    await settle(page);
    await expect(page).toHaveScreenshot("review-modal.png");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

const adminPages = [
  { name: "manage-cohort", path: "/admin/managecohort", ready: (page) => page.getByText("Beta Cohort").first() },
  { name: "manage-user", path: "/admin/manageuser", ready: (page) => page.getByText("owner@example.org").first() },
  { name: "activity-log", path: "/admin/activitylog/ACS", ready: (page) => page.getByText("Please fix section B") },
  {
    name: "view-cohort",
    path: "/admin/viewcohort/1",
    ready: (page) => page.getByRole("heading", { name: "ACS Questionnaire" }),
  },
];

test.describe("system admin pages", () => {
  test.beforeEach(({ page }) => setup(page, systemAdminQuestionnaireRoutes));

  for (const { name, path, ready } of adminPages) {
    test(name, async ({ page }) => {
      await page.goto(path);
      await expect(ready(page)).toBeVisible();
      await settle(page);
      await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
    });
  }

  test("view cohort section G panels", async ({ page }) => {
    await page.goto("/admin/viewcohort/1");
    await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
    await settle(page);
    await page.locator(".d-none.d-md-block").locator("#sectionG").click();
    await settle(page);
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("view-cohort-G.png", { fullPage: true });
  });
});

// Section C save: the API's `status` picks the success or the failure ("warning") snackbar.
// The page clock is installed so the 4 second auto-hide can be fast-forwarded.
for (const { name, status, text } of [
  { name: "success", status: 200, text: "Your changes were saved." },
  { name: "warning", status: 500, text: "Your changes could not be saved." },
]) {
  test.describe(`save snackbar (${name})`, () => {
    test.beforeEach(({ page }) =>
      setup(page, [
        ["POST", /^\/api\/questionnaire\/update_major_content\/(\d+)$/, () => ({ status, data: null })],
        ...cohortAdminQuestionnaireRoutes,
      ]),
    );

    test("shows, closes and auto-hides", async ({ page }) => {
      await page.clock.install();
      await openQuestionnaire(page, "C");
      const save = async () => {
        await page.getByRole("button", { name: "Save", exact: true }).click();
        // Section C has validation errors with the fixture data; save anyway.
        await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      };

      await save();
      const snackbar = page.getByRole("alert").filter({ hasText: text });
      await expect(snackbar).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`snackbar-${name}.png`);

      await snackbar.getByRole("button", { name: "Close" }).click();
      await expect(snackbar).toHaveCount(0);

      await save();
      await expect(snackbar).toBeVisible();
      await page.clock.runFor(3500);
      await expect(snackbar).toBeVisible();
      await page.clock.runFor(1000);
      await expect(snackbar).toHaveCount(0);
    });
  });
}
