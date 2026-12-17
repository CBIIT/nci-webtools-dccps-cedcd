// Fixtures for the authenticated questionnaire (sections A–G) and the admin list pages.
// Shared by Vitest (mockFetch overrides) and Playwright (mockBackend overrides). Shapes follow
// server/routes/questionnaire.js and server/routes/admin.js; values are kept small but realistic.
import InitialStates from "../../states";
import { cohortAdmin, systemAdmin, adminRoutes } from "./admin";

const ok = (data) => ({ status: 200, data });

export const COHORT_ID = 1;

export const questionnaireLookup = {
  cancer: [
    { id: 1, icd9: "141-149", icd10: "C00-C14", cancer: "Oropharyngeal" },
    { id: 2, icd9: "174-175", icd10: "C50", cancer: "Breast" },
    { id: 3, icd9: "153", icd10: "C18", cancer: "Colon" },
    { id: 29, icd9: "", icd10: "", cancer: "All Other Cancers" },
  ],
  case_type: [
    { id: 1, case_type: "incident" },
    { id: 2, case_type: "prevalent" },
  ],
  cohort_status: [],
  data_category: [],
  ethnicity: [
    { id: 1, ethnicity: "Hispanic or Latino" },
    { id: 2, ethnicity: "Not Hispanic or Latino" },
    { id: 3, ethnicity: "Unknown/Not Reported Ethnicity" },
  ],
  gender: [
    { id: 1, gender: "Female" },
    { id: 2, gender: "Male" },
    { id: 4, gender: "Unknown" },
  ],
  person_category: [],
  race: [
    { id: 1, race: "American Indian/Alaska Native" },
    { id: 2, race: "Asian" },
    { id: 3, race: "Black or African American" },
    { id: 4, race: "Native Hawaiian or Other Pacific Islander" },
    { id: 5, race: "White" },
    { id: 6, race: "More Than One Race" },
    { id: 7, race: "Unknown or Not Reported" },
  ],
  specimen: [
    { id: 1, specimen: "Serum and/or Plasma", sub_category: "" },
    { id: 2, specimen: "Buffy Coat and/or Lymphocytes", sub_category: "" },
    { id: 3, specimen: "Saliva and/or Buccal", sub_category: "" },
    { id: 4, specimen: "Urine", sub_category: "" },
    { id: 5, specimen: "Feces", sub_category: "" },
    { id: 6, specimen: "Tumor Tissue Fresh/Frozen", sub_category: "" },
    { id: 7, specimen: "Tumor Tissue FFPE", sub_category: "" },
  ],
  allcohortlist: [
    { name: "Alpha Cohort Study", id: "ACS", acronym: "ACS" },
    { name: "Beta Cohort", id: "BC", acronym: "BC" },
  ],
  admin: [{ first_name: "Admin", last_name: "User", email: "admin@example.org" }],
};

export const questionnaireCohort = {
  id: COHORT_ID,
  name: "Alpha Cohort Study",
  acronym: "ACS",
  status: "draft",
  publish_time: "2024-03-04T12:00:00.000Z",
  update_time: "2024-03-05T12:00:00.000Z",
  cohort_activity_log: [],
  cancer_count: [
    { cohort_id: COHORT_ID, cancer_id: 2, race_id: 5, ethnicity_id: 2, gender_id: 1, case_type_id: 1, cancer_counts: 12 },
  ],
  cancer_info: [{}],
};

const sectionStatus = ["A", "B", "C", "D", "E", "F", "G"].map((page_code, i) => ({
  page_code,
  section_status: ["complete", "incomplete", "new"][i % 3],
}));

export const cohortBasicInfo = {
  ...InitialStates.cohort,
  cohort_name: "Alpha Cohort Study",
  cohort_acronym: "ACS",
  cohortStatus: "draft",
  sectionStatus,
};

const majorContent = {
  counts: Array.from({ length: 43 }, (_, i) => ({ category_id: i + 1, baseline: i % 2, followup: (i + 1) % 2 })),
  cancerInfo: {},
};

export const questionnaireRoutes = [
  ["GET", /^\/api\/questionnaire\/lookup$/, () => questionnaireLookup],
  ["GET", /^\/api\/questionnaire\/cohort\/(\d+)$/, (match) => ({ ...questionnaireCohort, id: +match[1] })],
  ["POST", /^\/api\/questionnaire\/cohort_basic_info\/(\d+)$/, () => ({ data: cohortBasicInfo, error: {} })],
  ["POST", /^\/api\/questionnaire\/enrollment_counts\/(\d+)$/, () => ({ data: { mostRecentDate: "" } })],
  ["POST", /^\/api\/questionnaire\/major_content\/(\d+)$/, () => ok(majorContent)],
  ["POST", /^\/api\/questionnaire\/mortality\/(\d+)$/, () => ok({ info: [], emails: "" })],
  ["POST", /^\/api\/questionnaire\/dlh\/(\d+)$/, () => ok({ info: [], completion: [], files: [], website: "" })],
  ["POST", /^\/api\/questionnaire\/get_specimen\/(\d+)$/, () => ok({ counts: {}, info: [], details: {}, emails: "" })],
  ["POST", /^\/api\/questionnaire\/select_admin_info$/, () => ok([])],
];

const adminCohortList = [
  { id: 1, name: "Alpha Cohort Study", acronym: "ACS", status: "submitted", status_id: 2, type: "Survivor", ver: 2, submit_by: "Owen Er", update_time: "2024-03-05" },
  { id: 2, name: "Beta Cohort", acronym: "BC", status: "published", status_id: 4, type: "Etiology", ver: 1, submit_by: "Bo Kim", update_time: "2024-02-01" },
];

const adminUserList = [
  { id: 7, user_name: "owner", email: "owner@example.org", login_type: "Login.gov", user_role: "Cohort Owner", cohort_list: "ACS,BC", active_status: "Y", last_login: "2024-03-01" },
  { id: 8, user_name: "admin", email: "admin@example.org", login_type: "NIH", user_role: "System Admin", cohort_list: "", active_status: "Y", last_login: "2024-03-02" },
];

const activityLog = [
  { activity: "submitted", create_time: "2024-03-05T12:00:00.000Z", user_display_name: "Owen Er", notes: "" },
  { activity: "rejected", create_time: "2024-03-04T12:00:00.000Z", user_display_name: "Admin User", notes: "Please fix section B" },
];

export const adminListRoutes = [
  ["POST", /^\/api\/managecohort\/admincohortlist$/, () => ok({ list: adminCohortList, total: adminCohortList.length })],
  ["POST", /^\/api\/managecohort\/adminuserlist$/, () => ok({ list: adminUserList, total: adminUserList.length })],
  ["GET", /^\/api\/managecohort\/cohortActivityLog\/(\w+)$/, () => activityLog],
];

export const cohortAdminQuestionnaireRoutes = [cohortAdmin, ...questionnaireRoutes];
export const systemAdminQuestionnaireRoutes = [systemAdmin, ...questionnaireRoutes, ...adminListRoutes, ...adminRoutes.slice(1)];
