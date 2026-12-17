# Vite migration: QA findings and known bugs

Bugs and issues found during manual QA of the client after it moved from Create React App to Vite.

## Test setup

- **Client:** Vite dev server (`cd client && npm start`, port 3000), with `/api` proxied to the local backend container (port 8221). The backend had a populated MySQL database.
- **Baseline:** Production at https://cedcd.nci.nih.gov, which is still built with Create React App. Each finding was compared at the same viewport width (about 770 px) to tell migration regressions apart from existing behavior.
- **Scope:** All public pages. The authenticated pages were not tested; see [Not yet tested](#not-yet-tested).

## Summary

- **Migration regressions: none found.** Every public page, filter, sort, paging control, tab, accordion, help tour, form and Excel export behaves the same as production.
- **Bugs: 2.** Both are in the backend and also exist in production.

| ID | Severity | Area | Summary | Also in production |
|----|----------|------|---------|--------------------|
| [BUG-1](#bug-1-cohort-file-downloads-fail-with-400) | High | Backend | Every cohort file download returns `400 {"error":"request is not defined"}` | Yes |
| [BUG-2](#bug-2-sorting-by-cohort-type-does-not-group-types) | Low | Backend / stored procedure | Sorting Search Cohorts by Cohort Type doesn't group the types | Yes |

---

## Bugs

### BUG-1: Cohort file downloads fail with 400

**Severity:** High. **Introduced in:** commit `4b0022d7` ("use common logger", 2024-02-28). **Also in production:** yes.

**Where:** `server/routes/common.js`, in the `GET /download/:filename` handler:

```js
router.get("/download/:filename", function (req, res, next) {
  const { logger } = request.app.locals; // `request` is undefined; the parameter is `req`
```

**Steps to reproduce:**

1. Open a cohort profile that has uploaded files, for example `/cohort?id=18` (CPS-II) in the local database.
2. Expand **Questionnaires** or **Protocols and Authorship Policies**.
3. Click a PDF link.

**Expected:** The PDF downloads.
**Actual:** The response is `400 {"error":"request is not defined"}`.

Command-line repro:

```sh
curl -i "http://localhost:8221/api/download/GCS%20protocol-CEDCD.pdf"
curl -i "https://cedcd.nci.nih.gov/api/download/GCS%20protocol-CEDCD.pdf"   # production; same result
```

**Impact:** No uploaded questionnaire, protocol or policy document on any cohort profile can be downloaded. External URL links aren't affected. Cohorts affected in the local database: 18, 22, 24, 46, 47, 57, 60, 63 and 68.

**Scope check:** All route handlers were scanned for a `req`/`request` naming mismatch. This is the only one.

**Related problems to fix in the same handler.** These weren't verified, because the handler throws before reaching them:

- `fs.readFile` errors are ignored, so a missing file would send an empty `200` response instead of a `404`.
- `filename` comes from `req.params` and is passed to `path.format({ dir: config.file_path, base: filename })` without sanitizing. Express decodes `%2F` in route parameters, so a request such as `/api/download/..%2F..%2Fetc%2Fpasswd` may be able to read files outside `config.file_path`. Use `path.basename(filename)` and check that the resolved path stays inside `config.file_path`.
- The content type is set to `"application/" + extension` for any unrecognized extension.

### BUG-2: Sorting by Cohort Type does not group types

**Severity:** Low. **Also in production:** yes.

**Where:** The Search Cohorts page (`/select`). Sorting happens on the server: the client sends `orderBy: { column: "type", order }` to `POST /api/cohort/select`, which calls the `select_cohort` stored procedure.

**Steps to reproduce:**

1. Open **Search Cohorts** and click **View All**.
2. Click the **Cohort Type** column header, then click it again to reverse the order.

**Expected:** All "Etiology" rows together, followed by all "Survivor" rows (or the reverse).
**Actual:** "Survivor" rows are scattered among the "Etiology" rows. In production, the 67-row list breaks into 13 alternating runs of types in both directions. The rows appear to be sorted by a different column, such as the acronym.

**Evidence:** The raw API response already comes back in this order, so the client displays it correctly. The other sortable columns (Cohort Name, Total Enrollments, Last Published) sort correctly.

---

## Existing behavior (same in production; not caused by the migration)

| ID | Page | Observation | Severity |
|----|------|-------------|----------|
| N-1 | Enrollment, Cancer and Biospecimen Counts | The page text says "All fields are required," but clicking **Submit** with nothing selected shows no validation message. The page shows the default tables instead. | UX, low |
| N-2 | Search Cohorts → Advanced Search | The AND/OR `<select>` controls on the left are about 32–35 px wide, so their text is cut off. | Cosmetic |
| N-3 | All pages at narrow widths | The fixed **Contact Us** side tab and its hidden slide-out panel create 10–40 px of horizontal overflow. The page can scroll sideways, which clips the left edge of the header. The tab also overlaps "Click to Collapse". | Cosmetic |
| N-4 | Several | React development-mode console warnings appear. These are from the code and libraries, not the migration. See [vite-migration-legacy-limitations.md](vite-migration-legacy-limitations.md#runtime-warnings-that-remain). | Tech debt |

## Local data differences (environment, not bugs)

- The local database includes test cohorts that are marked as published, such as `a - submit by sysadmin`, `aab`, `acTest`, `add113`, `addTest` and `addTestSubmit`. They appear in Search Cohorts and in the "All Cohorts" option on the count pages.
- In the local database, almost all cancer counts are recorded under the race and ethnicity "Unknown/Not Reported". Filtering Cancer Counts by a specific race or ethnicity, for example White and Not Hispanic, shows "No data is available". Production returns data for the same request.
- Cohort IDs differ between the local database and production. For example, NHS is `26` locally and `214` in production.

---

## Test log

Everything listed here passed unless the item says otherwise.

**Home (`/home`)**
- The content and all 7 images load.
- All four feature cards and the navigation links go to the right pages.

**Search Cohorts (`/select`)**
- 69 cohorts load, 15 per page.
- All 8 filter dropdowns fill in: Sex (3), Age (15), Type (2), Race (7), Ethnicity (3), Data Categories (31), Biospecimens (6), Cancers (29).
- A single filter narrows the list: Sex = Females goes from 69 to 54 cohorts.
- Combined filters narrow it further, and the filter panel collapses and expands correctly.
- **Clear All** resets the filters.
- **Advanced Search** and **Basic Search** switch views correctly.
- Paging works: page numbers, **next** and **View All**.
- Sorting works for Cohort Name, Total Enrollments and Last Published. Cohort Type doesn't sort correctly (BUG-2).
- Selecting cohorts and clicking **View Selected Cohort Data** shows the comparison view with data on all 7 tabs.
- Comparison export downloads a valid `compare_Basic Info_YYYYMMDD.xlsx`.
- **Back to filter** keeps the selected cohorts.
- Server-side export downloads a valid `cohortselect_YYYYMMDD.xlsx`.
- The 3-step help tour works.

**Cohort profile (`/cohort?id=…`)**
- Opens from a list link and by loading the URL directly.
- Contact details, principal investigators, website and description show.
- Accordions expand.
- **View Cohort Data** shows the single-cohort comparison.
- The browser Back button works.
- PDF downloads fail (BUG-1).

**Enrollment Counts (`/enrollment`)**
- The default view shows three tables, as in production.
- Filtered results are correct.
- Cohort column headers link to the cohort profiles.
- Export downloads `enrollment_YYYYMMDD.xlsx`.
- **Clear All** resets the filters.

**Cancer Counts (`/cancer`)**
- The default view shows 29 cancer accordions.
- Filtered results are correct.
- Accordions open and close.
- Export downloads `cancer_YYYYMMDD.xlsx`.
- The "No data" message shows when there are no results.

**Biospecimen Counts (`/biospecimen`)**
- The default table loads.
- Filtered results are correct.
- Export downloads `biospecimen_YYYYMMDD.xlsx`.
- The help tour works.

**About (`/about`)**
- The content and all 9 resource links are present.

**Contact Us (`/contact` and the slide-out tab)**
- Required-field messages and invalid phone and email messages show.
- **Clear** empties the form.
- The slide-out opens and closes.
- The form wasn't submitted, to avoid sending email.

**Routing**
- An unknown URL shows **Page Not Found**.
- `/unauthorized` renders.
- When logged out, `/admin/*` and `/cohort/questionnaire*` redirect to **Unauthorized**.
- `/api/login` redirects to the NIH staging login.

## Not yet tested

The authenticated pages haven't been tested:

- `/cohort/questionnaire` and `/cohort/questionnaire/:id`: all questionnaire sections, the date pickers, and save, submit and review
- `/admin/managecohort`, `/admin/viewcohort/:id`, `/admin/newcohort` and `/admin/editcohort`
- `/admin/manageuser`, `/admin/newuser` and `/admin/edituser/:id`
- `/admin/activitylog/:abbreviation`

**Blocker:** Login can't complete locally. The backend's `OAUTH2_REDIRECT_URI` points to `https://cedcd-dev.nci.nih.gov/api/login`, so the login callback can't come back to `localhost:3000`. These pages can be tested either on the dev environment or locally, by setting `OAUTH2_REDIRECT_URI=http://localhost:3000/api/login`, if the NIH staging client allows a localhost redirect.
