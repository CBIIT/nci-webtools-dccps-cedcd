import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";
import {
  cohortAdminQuestionnaireRoutes,
  cohortBasicInfo,
  questionnaireCohort,
  systemAdminQuestionnaireRoutes,
} from "../../src/test/fixtures/questionnaire";

test("a cohort owner can select a questionnaire using the keyboard under /cedcd", async ({ page }) => {
  const backend = await mockBackend(page, cohortAdminQuestionnaireRoutes);
  await page.goto("/cedcd/cohort/questionnaire");
  const picker = page.getByRole("combobox", { name: "Select Cohort" });
  await picker.press("ArrowDown");
  await expect(page.getByRole("option", { name: "ACS - Alpha Cohort Study" })).toBeVisible();
  await picker.press("Enter");
  await expect(page).toHaveURL("/cedcd/cohort/questionnaire/1");
  await expect(page.locator("#cohort-name")).toHaveValue("Alpha Cohort Study");
  expect(backend.unhandled).toEqual([]);
});

test("a cohort owner cannot open the system admin review page", async ({ page }) => {
  const backend = await mockBackend(page, cohortAdminQuestionnaireRoutes);
  await page.goto("/cedcd/admin/viewcohort/1");
  await expect(page.getByRole("heading", { name: "Unauthorized" })).toBeVisible();
  await expect(page.locator("#cohort-name")).toHaveCount(0);
  expect(backend.unhandled).toEqual([]);
});

test("read-only review returns to Manage Cohorts without a leave prompt", async ({ page }) => {
  const backend = await mockBackend(page, systemAdminQuestionnaireRoutes);
  await page.goto("/cedcd/admin/viewcohort/1");
  const description = page.getByPlaceholder("Max of 5000 characters").first();
  await expect(description).toBeVisible();
  await expect(description).not.toBeEditable();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to Manage Cohorts" }).click();
  await expect(page).toHaveURL("/cedcd/admin/managecohort");
  await expect(page.getByRole("heading", { name: "Manage Cohorts" })).toBeVisible();
  expect(backend.unhandled).toEqual([]);
});

for (const action of ["Approve", "Reject"]) {
  test(`${action} only notifies owners after a successful review`, async ({ page }) => {
    let attempts = 0;
    const emails = [];
    const backend = await mockBackend(page, [
      ["GET", /\/questionnaire\/cohort\/1$/, () => ({ ...questionnaireCohort, status: "submitted" })],
      ["POST", /\/cohort_basic_info\/1$/, () => ({
        data: {
          ...cohortBasicInfo,
          cohortStatus: "submitted",
          sectionStatus: cohortBasicInfo.sectionStatus.map((row) => ({ ...row, section_status: "complete" })),
        },
        error: {},
      })],
      ["POST", new RegExp(`/questionnaire/${action.toLowerCase()}/1$`), () => ++attempts === 2],
      ["POST", /\/select_owners_from_id$/, () => ({
        status: 200,
        data: [{ acronym: "ACS", email: "owner@example.org" }],
      })],
      ["POST", /\/sendUserEmail$/, (_, body) => {
        emails.push(body);
        return { status: 200 };
      }],
      ...systemAdminQuestionnaireRoutes,
    ]);
    await page.goto("/cedcd/admin/viewcohort/1");
    await expect(page.locator("#cohort-name")).toHaveValue("Alpha Cohort Study");
    await page.locator(".d-none.d-md-block #sectionG").click();

    async function submitReview() {
      await page.getByRole("button", { name: action, exact: true }).click();
      const dialog = page.getByRole("dialog");
      if (action === "Reject") await dialog.locator("#review-comments").fill("Please update enrollment");
      await dialog.getByRole("button", { name: action === "Reject" ? "Save" : "Publish" }).click();
    }

    await submitReview();
    await expect(page.getByRole("alert")).toContainText("could not be");
    await page.waitForLoadState("networkidle");
    expect(emails).toHaveLength(0);
    await submitReview();
    await expect(page.getByRole("alert")).toContainText("has been");
    await expect.poll(() => emails.length).toBe(1);
    expect(emails[0].email).toBe("owner@example.org");
    expect(emails[0].topic).toContain(action === "Reject" ? "Rejected" : "Approved");
    expect(backend.unhandled).toEqual([]);
  });
}
