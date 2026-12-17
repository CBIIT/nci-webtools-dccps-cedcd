// Fixture responses for /api/* requests, shared by the Vitest fetch stub (src/test/mockFetch.js)
// and the Playwright route handler (tests/visual/apiRoutes.js).
// Shapes mirror the server routes in server/routes/*.js. Keep this file free of Vitest/Playwright imports.

export const cohorts = [
  {
    id: 1,
    cohort_id: 1,
    cohort_name: "Alpha Cohort Study",
    cohort_acronym: "ACS",
    type: "Prospective",
    enrollment_total: 125000,
    cohort_web_site: "https://example.org/acs",
    publish_time: "2024-03-04T12:00:00.000Z",
    update_time: "2024-03-04T12:00:00.000Z",
    outdated: false,
  },
  {
    id: 2,
    cohort_id: 2,
    cohort_name: "Beta Health Cohort",
    cohort_acronym: "BHC",
    type: "Prospective",
    enrollment_total: 4321,
    cohort_web_site: "www.example.org/bhc",
    publish_time: "2023-11-20T12:00:00.000Z",
    update_time: "2023-11-20T12:00:00.000Z",
    outdated: true,
  },
  {
    id: 3,
    cohort_id: 3,
    cohort_name: "Gamma Nutrition Study",
    cohort_acronym: "GNS",
    type: "Case-Cohort",
    enrollment_total: 980,
    cohort_web_site: "Not Available",
    publish_time: "2022-07-15T12:00:00.000Z",
    update_time: "2022-07-15T12:00:00.000Z",
    outdated: false,
  },
];

const cohortColumns = cohorts.map(({ cohort_id, cohort_name, cohort_acronym }) => ({
  cohort_id,
  cohort_name,
  cohort_acronym,
}));

export const lookups = {
  gender: [
    { id: 1, gender: "Female" },
    { id: 2, gender: "Male" },
    { id: 4, gender: "Unknown" },
  ],
  race: [
    { id: 1, race: "American Indian/Alaska Native" },
    { id: 2, race: "Asian" },
    { id: 3, race: "Black or African-American" },
    { id: 4, race: "White" },
    { id: 5, race: "More Than One Race" },
    { id: 6, race: "Unknown or Not Reported" },
  ],
  ethnicity: [
    { id: 1, ethnicity: "Hispanic/Latino" },
    { id: 2, ethnicity: "Not Hispanic/Latino" },
    { id: 3, ethnicity: "Unknown/Not Reported Ethnicity" },
  ],
  cancer: [
    { id: 1, cancer: "Bladder" },
    { id: 2, cancer: "Breast" },
    { id: 3, cancer: "Colon" },
    { id: 4, cancer: "Lung and Bronchus" },
    { id: 5, cancer: "Prostate" },
  ],
  data_category: [
    { id: 1, data_category: "Alcohol Consumption" },
    { id: 2, data_category: "Diet" },
    { id: 3, data_category: "Physical Activity" },
    { id: 4, data_category: "Smoking" },
  ],
  collected_specimen: [
    { id: 1, specimen: "Blood" },
    { id: 2, specimen: "Buccal/Saliva" },
    { id: 3, specimen: "Tissue (includes tumor and/or normal)" },
    { id: 4, specimen: "Urine" },
  ],
  specimen: [
    { id: 1, specimen: "Serum and/or Plasma" },
    { id: 2, specimen: "Buffy Coat and/or Lymphocytes" },
    { id: 3, specimen: "Saliva and/or Buccal" },
    { id: 4, specimen: "Tumor Tissue: Fresh/Frozen" },
  ],
};

const enrollmentList = [];
for (const c0 of ["Female", "Male", "Unknown"]) {
  for (const c1 of ["Hispanic/Latino", "Not Hispanic/Latino"]) {
    for (const c2 of ["Asian", "White"]) {
      const row = { c0, c1, c2, c_1: 120, c_2: 45, c_3: "N/P" };
      row.total = row.c_1 + row.c_2;
      enrollmentList.push(row);
    }
  }
}

const cancerList = [];
for (const cancer of ["Breast", "Colon"]) {
  for (const c0 of ["Females", "Males"]) {
    for (const c2 of ["Asian", "White"]) {
      const row = { cancer, c0, c1: "Not Hispanic/Latino", c2, c_1: 30, c_2: 12, c_3: "N/P" };
      row.total = row.c_1 + row.c_2;
      cancerList.push(row);
    }
  }
}

const specimenList = [];
for (const c1 of ["Serum and/or Plasma", "Buffy Coat and/or Lymphocytes"]) {
  for (const c2 of ["Breast", "Colon"]) {
    specimenList.push({ c1, c2, c_1: 200, c_2: 75, c_3: "N/P" });
  }
}

function detailsList(section) {
  return {
    list: [
      { type: "block", name: `${section} overview`, rows: 3 },
      { type: "data", name: "Eligibility criteria", title: "Who could enroll", c_1: "Adults", c_2: "Women", c_3: "N/P" },
      { type: "data", name: "Enrollment years", c_1: "1990-1995", c_2: "2001-2004", c_3: "N/A" },
      { type: "array", name: "Questionnaires", c_1: ["Baseline", "Follow-up"], c_2: ["Baseline"], c_3: [] },
      { type: "block", name: `${section} details`, rows: 1 },
      { type: "data", name: "Most recent update", c_1: "2024", c_2: "2023", c_3: "2022" },
    ],
    cohorts: cohortColumns,
  };
}

export const cohortProfile = {
  cohort_id: 1,
  cohort_name: "Alpha Cohort Study",
  cohort_acronym: "ACS",
  update_time: "2024-03-04T12:00:00.000Z",
  procedure_files: [],
  pis: [
    { id: 11, name: "Jane Doe", institution: "Example University" },
    { id: 12, name: "John Roe", institution: "Example Cancer Center" },
  ],
  collab_name: "Pat Smith",
  collab_position: "Study Coordinator",
  collab_phone: "555-0100",
  collab_email: "pat.smith@example.org",
  cohort_web_site: "https://example.org/acs",
  cohort_description: "A prospective cohort that follows adults for cancer incidence and mortality.",
  request_procedures_web_url: "https://example.org/acs/request",
  attachments: {
    questionnaires: [{ type: 0, url: "https://example.org/acs/questionnaire", name: null }],
    policies: [{ type: 0, url: "https://example.org/acs/policy", name: null }],
  },
};

const ok = (data) => ({ status: 200, data });

// Each entry: [method, path pattern, handler(match, requestBody) => response JSON]
const routes = [
  ["GET", /^\/api\/user-session$/, () => ({})],
  ["GET", /^\/api\/update-session$/, () => ({})],
  ["GET", /^\/api\/questionnaire\/lookup$/, () => ({})],
  ["POST", /^\/api\/cohort\/lookup$/, (_, body) => ok({ list: lookups[body?.category] || [] })],
  ["POST", /^\/api\/cohort\/published_list$/, () => ok({ list: cohorts, total: cohorts.length })],
  ["POST", /^\/api\/cohort\/list$/, () => ok({ list: cohorts, total: cohorts.length })],
  ["POST", /^\/api\/cohort\/(select|advancedSelect)$/, () => ok({ list: cohorts, total: cohorts.length })],
  ["POST", /^\/api\/cohort\/enrollment$/, () => ok({ list: enrollmentList, cohorts: cohortColumns })],
  [
    "POST",
    /^\/api\/cohort\/cancer$/,
    () => ok({ list: cancerList, cohorts: cohortColumns, cancers: ["Breast", "Colon"] }),
  ],
  ["POST", /^\/api\/cohort\/specimen$/, () => ok({ list: specimenList, cohorts: cohortColumns })],
  [
    "POST",
    /^\/api\/cohort\/details\/(basicInfo|baseline|followup|cancer|mortality|linkages|specimen)$/,
    (match) => ok(detailsList(match[1])),
  ],
  // Unknown IDs return { status: 200 } with no data, like the server.
  ["GET", /^\/api\/cohort\/(\d+)$/, (match) => ok(match[1] === "1" ? cohortProfile : undefined)],
  ["POST", /^\/api\/contact\/add$/, () => ok({})],
];

// Normalizes "./api/x", "../../api/x" and absolute URLs to "/api/x".
export function apiPath(url) {
  const path = String(url)
    .replace(/^[a-z]+:\/\/[^/]+/i, "")
    .split("?")[0];
  const index = path.indexOf("/api/");
  return index >= 0 ? path.slice(index) : path;
}

// Returns { found, body } for a request. body is a fresh deep copy, because components mutate responses.
export function resolveApi(method, url, requestBody) {
  const path = apiPath(url);
  const verb = (method || "GET").toUpperCase();
  for (const [routeMethod, pattern, handler] of routes) {
    const match = routeMethod === verb && path.match(pattern);
    if (match) {
      const result = handler(match, requestBody);
      return { found: true, body: JSON.parse(JSON.stringify(result)) };
    }
  }
  return { found: false, body: null };
}
