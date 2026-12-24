// Router behavior in a real browser: browser back/forward, deep links, the /cedcd prefix, unknown
// URLs and the questionnaire leave-page prompt. No screenshots.
import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";
import { session, userCohorts } from "../../src/test/fixtures/admin";
import { questionnaireRoutes, cohortBasicInfo } from "../../src/test/fixtures/questionnaire";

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

const tab = (page, id) => page.locator(`.d-none.d-md-block #${id}`);
const heading = (page, name) => page.getByRole("heading", { level: 1, name, exact: true });
// With a single cohort the Questionnaire tab links straight to /cohort/questionnaire/1.
const owner = { id: 3, role: "CohortAdmin", name: "Owner", cohorts: [userCohorts[0]] };
const historyLength = (page) => page.evaluate(() => window.history.length);

for (const prefix of ["", "/cedcd"]) {
  const at = (path) => new RegExp(`^http://localhost:\\d+${prefix}${path.replace(/[?]/g, "\\?")}$`);

  test.describe(`public pages at ${prefix || "/"}`, () => {
    test.beforeEach(({ page }) => setup(page));

    test("back and forward between nav tabs", async ({ page }) => {
      await page.goto(`${prefix}/home`);
      await expect(page.getByRole("heading", { level: 2, name: "Search Cohorts" })).toBeVisible();

      await tab(page, "aboutTab").click();
      await expect(page).toHaveURL(at("/about"));
      await expect(heading(page, "About")).toBeVisible();
      await expect(tab(page, "aboutTab").locator("..")).toHaveClass("active");

      await tab(page, "contactTab").click();
      await expect(page).toHaveURL(at("/contact"));
      await expect(page.getByRole("heading", { name: "Contact Us" })).toBeVisible();

      await page.goBack();
      await expect(page).toHaveURL(at("/about"));
      await expect(heading(page, "About")).toBeVisible();
      await expect(tab(page, "aboutTab").locator("..")).toHaveClass("active");

      await page.goBack();
      await expect(page).toHaveURL(at("/home"));
      await expect(page.getByRole("heading", { level: 2, name: "Search Cohorts" })).toBeVisible();

      await page.goForward();
      await expect(page).toHaveURL(at("/about"));
      await expect(heading(page, "About")).toBeVisible();
    });

    test("cohort profile from the search list, then back", async ({ page }) => {
      await page.goto(`${prefix}/select`);
      const link = page.getByRole("link", { name: /Alpha Cohort Study/ }).first();
      await expect(link).toHaveAttribute("href", `${prefix}/cohort?id=1`);
      await link.click();
      await expect(page).toHaveURL(at("/cohort?id=1"));
      await expect(page.locator("#cd_name")).toHaveText(/Alpha Cohort Study/);

      await page.goBack();
      await expect(page).toHaveURL(at("/select"));
      await expect(page.getByText("Alpha Cohort Study").first()).toBeVisible();
    });

    test("deep link to a cohort profile", async ({ page }) => {
      await page.goto(`${prefix}/cohort?id=1`);
      await expect(page.locator("#cd_name")).toHaveText(/Alpha Cohort Study/);
    });

    test("home page cards link to the count pages", async ({ page }) => {
      await page.goto(`${prefix}/home`);
      await page.getByRole("link", { name: /Enrollment Counts/ }).first().click();
      await expect(page).toHaveURL(at("/enrollment"));
      await expect(page.getByRole("heading", { name: "Enrollment Counts" })).toBeVisible();
    });

    test("unknown URL", async ({ page }) => {
      await page.goto(`${prefix}/no-such-page`);
      await expect(page.getByRole("heading", { name: "Page Not Found" })).toBeVisible();
      await page.goto(`${prefix}/about/extra`);
      await expect(page.getByRole("heading", { name: "Page Not Found" })).toBeVisible();
    });

    test("site root", async ({ page }) => {
      await page.goto(prefix || "/");
      await expect(page.getByRole("heading", { level: 2, name: "Search Cohorts" })).toBeVisible();
    });
  });

  test.describe(`questionnaire at ${prefix || "/"}`, () => {
    test("leave-page prompt on a link and on browser Back", async ({ page }) => {
      await setup(page, [session(owner), ...questionnaireRoutes]);
      await page.goto(`${prefix}/about`);
      await expect(heading(page, "About")).toBeVisible();
      await tab(page, "newCohortTab").click();
      await expect(page).toHaveURL(at("/cohort/questionnaire/1"));
      await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();

      await page.getByPlaceholder("Max of 5000 characters").fill("Unsaved edit");
      // Browser Back is blocked until the user confirms.
      await page.goBack();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("Make sure all the changes were saved");
      await expect(page).toHaveURL(at("/cohort/questionnaire/1"));
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(at("/cohort/questionnaire/1"));
      await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();

      await page.goBack();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
      await expect(page).toHaveURL(at("/about"));
      await expect(heading(page, "About")).toBeVisible();

      // Forward into the questionnaire doesn't ask; leaving through a link does.
      await page.goForward();
      await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
      await page.getByPlaceholder("Max of 5000 characters").fill("Unsaved edit");
      await tab(page, "contactTab").click();
      await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
      await expect(page).toHaveURL(at("/contact"));
    });

    test("saving a published cohort moves to the draft copy with one history entry", async ({ page }) => {
      const NEW_ID = 9;
      let saved = false;
      await setup(page, [
        // The draft copy only appears in the session's cohort list after the save.
        ["GET", /^\/api\/user-session$/, () => ({
          user: { ...owner, cohorts: saved ? [{ ...userCohorts[0], id: NEW_ID }] : owner.cohorts },
        })],
        ["POST", /^\/api\/questionnaire\/update_cohort_basic\/1$/, () => {
          saved = true;
          return { status: 200, newCohortInfo: { newCohortID: NEW_ID, sectionStatusList: [], investigators: [], status: "draft" } };
        }],
        ["POST", /^\/api\/questionnaire\/cohort_basic_info\/(\d+)$/, () => ({ data: cohortBasicInfo, error: {} })],
        ...questionnaireRoutes,
      ]);
      await page.goto(`${prefix}/cohort/questionnaire/1`);
      await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const before = await historyLength(page);

      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page).toHaveURL(at(`/cohort/questionnaire/${NEW_ID}`));
      await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await historyLength(page)).toBe(before + 1);
    });
  });
}
