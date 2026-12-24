import { test, expect } from "./fixtures";
import { mockBackend } from "./apiRoutes";
import { cohortAdminQuestionnaireRoutes, questionnaireCohort } from "../../src/test/fixtures/questionnaire";

const warnsBeforeUnload = (page) =>
  page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));

for (const timezoneId of ["America/Los_Angeles", "Asia/Kolkata"]) {
  test.describe(`enrollment in ${timezoneId}`, () => {
    test.use({ timezoneId });

    test("B.2 keeps its calendar day on reload and clears the unload warning after saving", async ({ page }) => {
      let mostRecentDate = "2024-03-01T12:00:00.000Z";
      const backend = await mockBackend(page, [
        ["POST", /^\/api\/questionnaire\/enrollment_counts\/1$/, () => ({ data: { mostRecentDate } })],
        ["POST", /^\/api\/questionnaire\/upsert_enrollment_counts\/1$/, (_, body) => {
          // Replay the serialized API value. This checks the client round trip, not MySQL storage.
          mostRecentDate = body.mostRecentDate;
          return { status: 200, message: "update successful" };
        }],
        ...cohortAdminQuestionnaireRoutes,
      ]);
      await page.goto("/cohort/questionnaire/1");
      const section = page.locator(".d-none.d-md-block #sectionB");
      const date = page.getByPlaceholder("MM/DD/YYYY");
      await section.click();
      await expect(date).toHaveValue("03/01/2024");
      expect(await warnsBeforeUnload(page)).toBe(false);
      await date.fill("03/10/2024");
      await date.press("Escape");
      expect(await warnsBeforeUnload(page)).toBe(true);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByRole("alert")).toContainText("Your changes were saved.");
      expect(await warnsBeforeUnload(page)).toBe(false);
      await page.reload();
      await section.click();
      await expect(date).toHaveValue("03/10/2024");
      expect(backend.unhandled).toEqual([]);
    });
  });
}

test("section D keeps both edits after rollback and reloads the committed retry", async ({ page }) => {
  const writes = [];
  let cohort = questionnaireCohort;
  const backend = await mockBackend(page, [
    ["GET", /^\/api\/questionnaire\/cohort\/1$/, () => cohort],
    ["POST", /^\/api\/questionnaire\/update_cancer_section\/1$/, (_, body) => {
      writes.push(body);
      if (writes.length === 1) return { status: 500, message: "update failed" };
      cohort = {
        ...cohort,
        cancer_info: [body.info],
        cancer_count: body.counts.map((row) => ({ ...row, cohort_id: 1 })),
      };
      return {
        status: 200,
        data: { duplicated_cohort_id: 1, status: "draft", sectionStatusList: [{ page_code: "D", status: body.status }] },
      };
    }],
    ...cohortAdminQuestionnaireRoutes,
  ]);
  const openCounts = async () => {
    await page.locator(".d-none.d-md-block #sectionD").click();
    await page.getByRole("button", { name: /Breast/ }).click();
  };
  const count = page.getByRole("spinbutton", { name: "Asian - Hispanic or Latino - Females", exact: true });
  const info = page.getByRole("button", { name: "Cancer Information", exact: true });
  const date = page.locator("#ci_confirmed_cancer_date");
  const save = async (name) => {
    await page.locator("#cedcd-main-content").getByRole("button", { name, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  };

  await page.goto("/cohort/questionnaire/1");
  await page.waitForLoadState("networkidle");
  await openCounts();
  await count.fill("7");
  await info.click();
  await date.fill("03/15/2024");
  await date.press("Escape");
  await save("Save & Continue");
  await expect(page.getByRole("alert")).toContainText("Your changes could not be saved.");
  await expect(date).toHaveValue("03/15/2024");
  expect(await warnsBeforeUnload(page)).toBe(true);
  await save("Save");
  await expect(page.getByRole("alert")).toContainText("Your changes were saved.");
  expect(await warnsBeforeUnload(page)).toBe(false);
  expect(writes).toHaveLength(2);
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[1].status).toBe("incomplete");

  await page.reload();
  await page.waitForLoadState("networkidle");
  await openCounts();
  await expect(count).toHaveValue("7");
  await info.click();
  await expect(date).toHaveValue("03/15/2024");
  expect(backend.unhandled).toEqual([]);
});

for (const [section, endpoint] of [
  ["B", "upsert_enrollment_counts"],
  ["E", "update_mortality"],
  ["F", "update_dlh"],
]) {
  test(`section ${section} warns when the API rejects a save`, async ({ page }) => {
    const path = `/api/questionnaire/${endpoint}/1`;
    const backend = await mockBackend(page, [
      // The server sends HTTP 200 with an application-level failure in the JSON body.
      ["POST", new RegExp(`^${path}$`), () => ({ status: 500, message: "update failed" })],
      ...cohortAdminQuestionnaireRoutes,
    ]);
    await page.goto("/cohort/questionnaire/1");
    await expect(page.getByRole("heading", { name: "ACS Questionnaire" })).toBeVisible();
    await page.locator(`.d-none.d-md-block #section${section}`).click();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    // The fixtures have incomplete fields. Confirm saving partial progress.
    const response = page.waitForResponse(`**${path}`);
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await response;
    expect(backend.unhandled).toEqual([]);
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    expect(await alert.innerText()).toContain("Your changes could not be saved.");
  });
}

test("the leave warning follows the last loaded or saved description", async ({ page }) => {
  const backend = await mockBackend(page, [
    ["POST", /^\/api\/questionnaire\/update_cohort_basic\/1$/, () => ({ status: 200 })],
    ...cohortAdminQuestionnaireRoutes,
  ]);
  await page.goto("/cohort/questionnaire/1");
  await expect(page.locator("#cohort-name")).toHaveValue("Alpha Cohort Study");
  const description = page.getByPlaceholder("Max of 5000 characters");
  const warns = () => warnsBeforeUnload(page);
  expect(await warns()).toBe(false);
  await description.fill("Temporary");
  await expect.poll(warns).toBe(true);
  await description.clear();
  await expect.poll(warns).toBe(false);

  await description.fill("Saved description");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Your changes were saved.");
  expect(await warns()).toBe(false);
  await description.clear();
  await expect.poll(warns).toBe(true);
  await description.fill("Saved description");
  await expect.poll(warns).toBe(false);
  await page.locator(".d-none.d-md-block #aboutTab").click();
  await expect(page).toHaveURL(/\/about$/);
  expect(backend.unhandled).toEqual([]);
});

test("section navigation protects edits and discards them only on confirmation", async ({ page }) => {
  const loaded = Promise.withResolvers();
  const backend = await mockBackend(page, [
    ["POST", /^\/api\/questionnaire\/mortality\/1$/, () => loaded.promise],
    ...cohortAdminQuestionnaireRoutes,
  ]);
  await page.goto("/cohort/questionnaire/1");
  await expect(page.locator("#cohort-name")).toHaveValue("Alpha Cohort Study");
  const choose = (letter) => page.locator(`.d-none.d-md-block #section${letter}`).click();
  const dialog = page.getByRole("dialog");
  const description = page.getByPlaceholder("Max of 5000 characters");
  await description.fill("Unsaved");
  await choose("A");
  await expect(dialog).toHaveCount(0);
  await choose("E");
  await expect(dialog).toContainText("unsaved changes");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(description).toHaveValue("Unsaved");
  expect(await warnsBeforeUnload(page)).toBe(true);

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog).toHaveCount(0);
  const count = page.locator('input[name="111"]');
  await expect(count).toHaveValue("0");
  await expect(page.locator("[inert] input[name='111']")).toHaveCount(0);
  await count.fill("42");
  await expect.poll(() => warnsBeforeUnload(page)).toBe(true);
  await count.fill("0");
  await expect.poll(() => warnsBeforeUnload(page)).toBe(false);
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(description).toHaveValue("");

  await choose("E");
  const year = page.locator('input[name="mortalityYear"]');
  await expect(page.locator("[inert] input[name='mortalityYear']")).toHaveCount(1);
  // A saved draft can have a mortality row with a SQL NULL year. After a
  // discard, React must clear the previous value and preserve real zeroes.
  loaded.resolve({ data: { info: [{ mort_year_mortality_followup: null, mort_number_of_deaths: 0 }] } });
  await expect(page.locator("[inert] input[name='mortalityYear']")).toHaveCount(0);
  await year.fill("2024");
  await expect.poll(() => warnsBeforeUnload(page)).toBe(true);
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog).toHaveCount(0);
  await choose("E");
  await expect(year).toHaveValue("");
  await expect(page.locator('input[name="deathNumbers"]')).toHaveValue("0");
  expect(await warnsBeforeUnload(page)).toBe(false);
  expect(backend.unhandled).toEqual([]);
});
