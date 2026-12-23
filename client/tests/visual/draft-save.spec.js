import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";
import { userCohorts } from "../../src/test/fixtures/admin";
import { questionnaireRoutes, questionnaireCohort, cohortBasicInfo } from "../../src/test/fixtures/questionnaire";

async function openPublished(page, { trailingSlash = false, refresh } = {}) {
  let saved = false;
  const backend = await mockBackend(page, [
    ["GET", /^\/api\/user-session$/, async () => {
      if (saved) await refresh;
      // SELECT_editable_cohort_by_acronym returns one row. The new draft replaces the published id.
      const cohort = { ...userCohorts[0], id: saved ? 9 : 1 };
      return { authenticated: true, user: { id: 3, role: "CohortAdmin", name: "Owner", cohorts: [cohort] } };
    }],
    ["GET", /^\/api\/questionnaire\/cohort\/(1|9)$/, ([, id]) => ({
      ...questionnaireCohort,
      id: +id,
      status: id === "1" ? "published" : "draft",
    })],
    ["POST", /^\/api\/questionnaire\/cohort_basic_info\/1$/, () => ({
      data: { ...cohortBasicInfo, cohortStatus: "published" },
      error: {},
    })],
    ["POST", /^\/api\/questionnaire\/update_cohort_basic\/1$/, () => {
      saved = true;
      return { status: 200, newCohortInfo: { newCohortID: 9, sectionStatusList: [], investigators: [], status: "draft" } };
    }],
    ...questionnaireRoutes,
  ]);
  await page.goto("/cedcd/cohort/questionnaire/1" + (trailingSlash ? "/" : ""));
  await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
  await expect(page.locator("#cohort-name")).toHaveValue("Alpha Cohort Study");
  return backend;
}

test("Save & Continue loads enrollment for the draft without showing the picker", async ({ page }) => {
  const backend = await openPublished(page);
  // Checking only the final URL misses the intervening unmount of the active section.
  await page.evaluate(() => {
    window.pickerShown = false;
    new MutationObserver(() => {
      if (document.querySelector("#select-cohort")) window.pickerShown = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "Save & Continue" }).click();
  await expect(page).toHaveURL(/\/cedcd\/cohort\/questionnaire\/9$/);
  await expect(page.getByPlaceholder("MM/DD/YYYY")).toBeVisible();
  expect(backend.unhandled).toEqual([]);
  expect(await page.evaluate(() => window.pickerShown)).toBe(false);
});

test("draft navigation accepts a trailing slash on the published URL", async ({ page }) => {
  const backend = await openPublished(page, { trailingSlash: true });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/cedcd\/cohort\/questionnaire\/9\/?$/);
  await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
  expect(backend.unhandled).toEqual([]);
});

test("a delayed session refresh respects a confirmed exit from the questionnaire", async ({ page }) => {
  const finish = Promise.withResolvers();
  const backend = await openPublished(page, { refresh: finish.promise });
  const started = page.waitForRequest("**/api/user-session");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await started;
  await page.locator(".d-none.d-md-block #aboutTab").click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("heading", { name: "About", exact: true })).toBeVisible();
  finish.resolve();
  // Let the pending request finish or be cancelled if the questionnaire was unmounted.
  await page.waitForLoadState("networkidle");
  expect(backend.unhandled).toEqual([]);
  expect(new URL(page.url()).pathname).toBe("/cedcd/about");
});

test("a slow session refresh preserves edits made in section B after Save & Continue", async ({ page }) => {
  const finish = Promise.withResolvers();
  const backend = await openPublished(page, { refresh: finish.promise });
  // Seed a known value so we only edit once the draft's enrollment data has rendered.
  await page.route("**/api/questionnaire/enrollment_counts/9", (route) =>
    route.fulfill({ json: { data: { mostRecentDate: "2024-03-01T12:00:00.000Z" } } }),
  );
  await page.getByRole("button", { name: "Save & Continue" }).click();
  const date = page.getByPlaceholder("MM/DD/YYYY");
  await expect(date).toHaveValue("03/01/2024");
  await date.fill("03/15/2024");
  await date.press("Escape");
  await expect(date).toHaveValue("03/15/2024");
  finish.resolve();
  await expect(page).toHaveURL(/\/cedcd\/cohort\/questionnaire\/9$/);
  await page.waitForLoadState("networkidle");
  expect(backend.unhandled).toEqual([]);
  expect(await date.inputValue()).toBe("03/15/2024");
});
