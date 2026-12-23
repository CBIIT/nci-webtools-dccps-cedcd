import { screen, fireEvent, waitFor, within } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";
import { adminRoutes, cohortAdmin, systemAdmin, userProfile } from "../../test/fixtures/admin";

// The authenticated pages that render controls/Select. A stubbed session stands in for the NIH login.

const controlOf = (input) => input.closest(".cedcd-select__control");
const chosen = (input) =>
  [...controlOf(input).querySelectorAll(".cedcd-select__multi-value__label")].map((e) => e.textContent);

function pick(input, label) {
  fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40 });
  fireEvent.click(screen.getByText(label, { selector: ".cedcd-select__option" }));
}

function clearAll(input) {
  fireEvent.mouseDown(controlOf(input).querySelector(".cedcd-select__clear-indicator"), { button: 0 });
}

// The floating Contact Us box repeats ids such as #cu_firstName, so query inside the admin form.
const formOf = (input) => within(input.closest("form"));
const field = (input, id) => input.closest("form").querySelector(`#${id}`);

const posted = (api, path) => api.calls.filter((c) => c.method === "POST" && c.path === path).map((c) => c.body);

let api;

beforeEach(() => {
  // The admin forms reload or reset 1.5 s after a save; keep those timers from outliving the test.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  expect(api.unhandled).toEqual([]);
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Add New Cohort", () => {
  async function fillForm() {
    await renderApp("/admin/newcohort");
    const owner = screen.getByLabelText("Cohort Owner(s)");
    // The label used to point at the Contact Us box's #cu_organization.
    expect(controlOf(owner)).not.toBeNull();
    await waitFor(() => expect(posted(api, "/api/cohort/owners")).toHaveLength(1));
    fireEvent.change(field(owner, "cu_firstName"), { target: { value: "Gamma Study" } });
    fireEvent.change(field(owner, "cu_lastName"), { target: { value: "GS" } });
    pick(screen.getByLabelText(/Cohort Type/), "Etiology Cohort");
    return owner;
  }

  it("submits the chosen owner IDs and emails each owner", async () => {
    api = mockFetch(adminRoutes);
    const owner = await fillForm();
    pick(owner, "Ann Lee (ann@example.org)");
    pick(owner, "Bo Kim (bo@example.org)");
    expect(chosen(owner)).toEqual(["Ann Lee (ann@example.org)", "Bo Kim (bo@example.org)"]);

    fireEvent.click(formOf(owner).getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(posted(api, "/api/cohort/add")).toHaveLength(1));
    expect(posted(api, "/api/cohort/add")[0]).toMatchObject({
      cohortName: "Gamma Study",
      cohortAcronym: "GS",
      cohortType: "Etiology",
      cohortOwners: [11, 12],
      // `createBy` comes from connect(mapStateToProps): the signed-in SystemAdmin's id.
      createBy: 1,
    });
    await waitFor(() => expect(posted(api, "/api/cohort/sendUserEmail").map((b) => b.email)).toEqual(["ann@example.org", "bo@example.org"]));
  });

  it("submits an empty owner list after the owners are cleared", async () => {
    api = mockFetch(adminRoutes);
    const owner = await fillForm();
    pick(owner, "Ann Lee (ann@example.org)");
    clearAll(owner);
    expect(chosen(owner)).toEqual([]);

    fireEvent.click(formOf(owner).getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(posted(api, "/api/cohort/add")).toHaveLength(1));
    expect(posted(api, "/api/cohort/add")[0].cohortOwners).toEqual([]);
    await waitFor(() => expect(screen.getByText("Your changes were saved.")).toBeInTheDocument());
    expect(posted(api, "/api/cohort/sendUserEmail")).toEqual([]);
  });
});

describe("Edit Cohort", () => {
  async function chooseCohort() {
    await renderApp("/admin/editcohort");
    await waitFor(() => expect(posted(api, "/api/cohort/owners")).toHaveLength(1));
    const owner = screen.getByLabelText("Cohort Owner(s)");
    expect(controlOf(owner)).not.toBeNull();
    expect(owner).toBeDisabled();
    pick(screen.getByLabelText(/^Cohort\*?$/), "Alpha Cohort Study (ACS)");
    expect(field(owner, "cu_firstName")).toHaveValue("Alpha Cohort Study");
    expect(controlOf(screen.getByLabelText(/Cohort Type/))).toHaveTextContent("Survivor Cohort");
    expect(chosen(owner)).toEqual(["Ann Lee (ann@example.org)", "Bo Kim (bo@example.org)"]);
    return owner;
  }

  it("removes one owner and saves the rest", async () => {
    api = mockFetch(adminRoutes);
    const owner = await chooseCohort();
    fireEvent.click(screen.getByRole("button", { name: "Remove Ann Lee (ann@example.org)" }));

    fireEvent.click(formOf(owner).getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(posted(api, "/api/cohort/update")).toHaveLength(1));
    expect(posted(api, "/api/cohort/update")[0]).toMatchObject({
      id: 1,
      cohortType: "Survivor",
      cohortOwners: [12],
      createBy: 1,
    });
    expect(chosen(owner)).toEqual(["Bo Kim (bo@example.org)"]);
  });

  it("saves an empty owner list after clearing all owners", async () => {
    api = mockFetch(adminRoutes);
    const owner = await chooseCohort();
    clearAll(owner);
    expect(chosen(owner)).toEqual([]);

    fireEvent.click(formOf(owner).getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(posted(api, "/api/cohort/update")).toHaveLength(1));
    expect(posted(api, "/api/cohort/update")[0].cohortOwners).toEqual([]);
    await waitFor(() => expect(screen.getByText("Your changes were saved.")).toBeInTheDocument());
    expect(posted(api, "/api/cohort/sendUserEmail")).toEqual([]);
  });
});

describe("Edit User", () => {
  it.each(["newuser", "edituser/7"])("offers one assignment per acronym on %s", async (path) => {
    const profile = userProfile("");
    profile.data.cohortList.push({ acronym: "ACS", name: "Alpha draft" });
    api = mockFetch([systemAdmin, ["POST", /^\/api\/managecohort\/getUserProfile\/(0|7)$/, () => profile]]);
    window.history.replaceState(null, "", "/admin/" + path);
    await renderApp("/admin/" + path);
    const input = screen.getByLabelText("Cohort");
    fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40 });
    expect(await screen.findAllByRole("option", { name: "ACS" })).toHaveLength(1);
    expect(screen.getByRole("option", { name: "BC" })).toBeVisible();
  });

  function routes(cohortList) {
    return [
      systemAdmin,
      ["POST", /^\/api\/managecohort\/getUserProfile\/7$/, () => userProfile(cohortList)],
      ["POST", /^\/api\/managecohort\/updateUserProfile\/7$/, () => ({ status: 200 })],
      ["POST", /^\/api\/cohort\/sendUserEmail$/, () => ({ status: 200 })],
    ];
  }

  async function openUser(cohortList) {
    window.history.replaceState(null, "", "/admin/edituser/7");
    await renderApp("/admin/edituser/7");
    const cohorts = screen.getByLabelText("Cohort");
    await waitFor(() => expect(chosen(cohorts)).toEqual(cohortList ? cohortList.split(",") : []));
    return cohorts;
  }

  afterEach(() => window.history.replaceState(null, "", "/"));

  it("saves an empty cohort list after clearing every cohort", async () => {
    api = mockFetch(routes("ACS,BC"));
    const cohorts = await openUser("ACS,BC");
    clearAll(cohorts);
    expect(chosen(cohorts)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(posted(api, "/api/managecohort/updateUserProfile/7")).toHaveLength(1));
    expect(posted(api, "/api/managecohort/updateUserProfile/7")[0].cohort_list).toEqual([]);
    await waitFor(() => expect(posted(api, "/api/cohort/sendUserEmail")).toHaveLength(1));
    expect(posted(api, "/api/cohort/sendUserEmail")[0].templateData.cohort).toBe(
      "<li>No cohorts associated with your account</li>",
    );
  });

  it("adds a cohort and saves the sorted acronyms", async () => {
    api = mockFetch(routes("BC"));
    const cohorts = await openUser("BC");
    pick(cohorts, "ACS");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(posted(api, "/api/managecohort/updateUserProfile/7")).toHaveLength(1));
    expect(posted(api, "/api/managecohort/updateUserProfile/7")[0].cohort_list).toEqual(["ACS", "BC"]);
  });
});

describe("Select a Cohort (questionnaire picker)", () => {
  it("opens the questionnaire for the chosen cohort", async () => {
    api = mockFetch([cohortAdmin]);
    const { container } = await renderApp("/cohort/questionnaire");
    const input = screen.getByLabelText("Select Cohort");
    expect(input).toHaveAttribute("id", "select-cohort");

    // Stop at the route change: the questionnaire itself isn't under test here.
    const pushState = vi.spyOn(window.history, "pushState");
    fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40 });
    expect([...container.querySelectorAll(".cedcd-select__option")].map((e) => e.textContent)).toEqual([
      "ACS - Alpha Cohort Study",
      "BC - Beta Cohort",
    ]);
    expect(pushState).not.toHaveBeenCalled();
  });
});
