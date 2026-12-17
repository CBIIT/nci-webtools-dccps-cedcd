// Fixtures for the authenticated admin and questionnaire pages that use controls/Select.
// Shared by Vitest (mockFetch overrides) and Playwright (mockBackend overrides).

const ok = (data) => ({ status: 200, data });

export const owners = [
  { id: 11, first_name: "Ann", last_name: "Lee", email: "ann@example.org" },
  { id: 12, first_name: "Bo", last_name: "Kim", email: "bo@example.org" },
  { id: 13, first_name: "Cy", last_name: "Diaz", email: "cy@example.org" },
];

// One row per owner, as the edit_list query returns them.
export const editList = [
  { id: 1, name: "Alpha Cohort Study", cohort_acronym: "ACS", status: "published", type: "Survivor", user_id: 11, notes: "" },
  { id: 1, name: "Alpha Cohort Study", cohort_acronym: "ACS", status: "published", type: "Survivor", user_id: 12, notes: "" },
  { id: 2, name: "Beta Cohort", cohort_acronym: "BC", status: "published", type: "Etiology", user_id: null, notes: "" },
];

export const userCohorts = [
  { id: 1, acronym: "ACS", name: "Alpha Cohort Study" },
  { id: 2, acronym: "BC", name: "Beta Cohort" },
];

export function userProfile(cohortList) {
  return ok({
    info: [
      {
        email: "owner@example.org",
        login_type: "Login.gov",
        first_name: "Owen",
        last_name: "Er",
        user_name: "owner",
        user_role: "Cohort Owner",
        active_status: "Y",
        cohort_list: cohortList,
      },
    ],
    emailList: [],
    result: [{ total: 1 }],
    cohortList: userCohorts.map(({ acronym, name }) => ({ acronym, name })),
  });
}

export const session = (user) => ["GET", /^\/api\/user-session$/, () => ({ user })];

export const systemAdmin = session({ id: 1, role: "SystemAdmin", name: "Admin User", cohorts: [] });
export const cohortAdmin = session({ id: 3, role: "CohortAdmin", name: "Owner", cohorts: userCohorts });

// Overrides in the mockFetch format: [method, path pattern, handler].
export const adminRoutes = [
  systemAdmin,
  ["POST", /^\/api\/cohort\/owners$/, () => ok({ list: owners })],
  ["POST", /^\/api\/cohort\/edit_list$/, () => ok({ list: editList })],
  // The duplicate-name check on submit reads name and cohort_acronym.
  ["POST", /^\/api\/cohort\/list$/, () => ok({ list: editList })],
  ["POST", /^\/api\/cohort\/(add|update)$/, () => ({ status: 200 })],
  ["POST", /^\/api\/cohort\/sendUserEmail$/, () => ({ status: 200 })],
  ["POST", /^\/api\/managecohort\/getUserProfile\/7$/, () => userProfile("ACS,BC")],
  ["POST", /^\/api\/managecohort\/updateUserProfile\/7$/, () => ({ status: 200 })],
];
