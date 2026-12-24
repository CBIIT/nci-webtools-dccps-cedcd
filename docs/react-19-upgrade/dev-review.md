# React 19 review and release checklist

**Hold promotion until dev verification is complete.** The [app workflow](https://github.com/CBIIT/nci-webtools-dccps-cedcd/actions/runs/51609628197)
and [database workflow](https://github.com/CBIIT/nci-webtools-dccps-cedcd/actions/runs/51610397589)
launched `8dc760bc` on dev with P-34 and P-33. Both workflows stop after launch. Confirm the
service revision, importer exit and installed procedures before relying on the fixes. Reload
Section A before editing and use a disposable draft for the investigator test.

**December 24, 2026.** P-36, P-35, P-9 and the dependency cleanup passed local checks.
They still need a [coordinated rollout](#deployment-and-remaining-verification) and live verification.

**Dev verification on December 23, 2026.** The deployed procedures matched `d3615216`.
SystemAdmin saves passed in A–G, including a [private PDF in F.4](#section-f-attachment-check).
CohortAdmin access and review decisions still need testing. See [remaining release work](#remaining-release-work).

**P-3 passed [authenticated localhost verification](#p-3-authenticated-localhost-verification).**
The production build used the dev database and a SystemAdmin session. Deploy the client and
repeat the checks as a cohort owner on dev.

**P-37 and P-38 fixed locally, pending deployment.** All five [active export endpoints](existing-problems.md#p-38-active-export-query-failures)
now report database failures and let users retry without losing their filters. The
[legacy Home export](existing-problems.md#p-37-legacy-home-export) returns HTTP 410.
Run **Deploy CEDCD** for the client and API. These fixes require no database update or
AWS configuration change.

The review compares the upgrade with React 16 at `8ad11d21`. See the [issue tracker](existing-problems.md)
for known issues and the [dependency review](#dependency-status) for audit results.

## Findings and fixes

| Priority | What went wrong | What changed |
| --- | --- | --- |
| High | Save & Continue from a published cohort briefly showed the picker. Section B remounted and reset an edited March 15 date to March 1. | [Draft navigation](../../client/src/components/Questionnaire/useNavigateToCohort.js) uses the saved draft ID immediately for an already assigned cohort. Once the new route opens, the published ID leaves the editable list and the session refreshes. The form stays mounted. |
| High | B, E and F reported success for HTTP 200 responses with JSON status 500. This also reproduced on React 16. | [Response validation](../../client/src/services/query.js) checks the HTTP and application results. [The shared save handler](../../client/src/components/Questionnaire/useSaveSection.js) updates completion, clears the unsaved flag and advances only after success. It builds the payload without changing the selected Redux values. |
| Medium | A delayed refresh redirected users back to a draft after they confirmed leaving. | The refresh can update the session but cannot navigate. A newer session or logout takes precedence. |
| Medium | A trailing slash kept the published ID in the URL. | Draft navigation accepts either ending and creates one history entry at both `/` and `/cedcd`. |
| Low | Back from a profile lost the comparison selection in React 19 development. | [Details](../../client/src/components/Details/Details.jsx) restores the selection before StrictMode runs its first cleanup. |

[Section D](../../client/src/components/CancerInfoForm/CancerInfoForm.jsx) now waits for one committed result before clearing edits or navigating. [Admin review](../../client/src/components/SpecimenForm/SpecimenForm.jsx) only starts an owner notification when the approval or rejection endpoint returns true. A failed decision can be retried.

## Questionnaire leave warnings

**[P-3](existing-problems.md#p-3-questionnaire-leave-warnings).** The old route prompt asked even
on a clean questionnaire. Reload relied on individual fields to flag an edit, and switching
sections could discard changes silently. [Section tracking](../../client/src/components/Questionnaire/useSectionChanges.js)
now compares answers in A through G with the last load or successful save. Cancel preserves the
edit. Reverting the last difference or saving clears the warning. Failed saves keep the warning.
Read-only and locked forms do not prompt.

The section selector, Previous and Next now check for edits before changing sections.
Save & Continue and redirects to a new draft proceed immediately after a confirmed save. A new
[browser regression](../../client/tests/visual/save-feedback.spec.js) initially reproduced a lost
mortality year at both widths when typing before Section E finished loading. Inputs now wait
for the section data and pause during a save. Late responses from a previous section are ignored.
An edit made after saving Section D also survives a delayed refresh.
If the initial answers fail to load, controls remain unavailable until the section loads successfully.

### P-3 authenticated localhost verification

On December 24, Chromium used the rebuilt client at `http://localhost:3101`, the local Express API
on port 8221, the tester’s SystemAdmin session and the dev MySQL database. Scheduled reminders and
status updates were disabled. The approved target was draft 95. Published cohort 105 was read only.

**Two fixes from live data.** Checking and unchecking C.15 N/A left the warning active because
the database stored an unanswered checkbox as `NULL` and the input returned zero. The
[comparison](../../client/src/components/Questionnaire/useSectionChanges.js) treats these as the
same unchecked state while preserving explicit No answers and numeric zeros. In E, a discarded
year remained visible when the saved year was `NULL`, even though MySQL had not changed.
Nullable inputs in C, E and G now display an empty string for a missing value. The updated
[browser regression](../../client/tests/visual/save-feedback.spec.js) reproduced the stale year
at both widths before the fix and passed afterward.

| Live check | Result on the rebuilt client |
| --- | --- |
| A and B | Canceling a link or section change preserved the description. Next and Previous prompted on edits. Confirm discarded the description. Restoring an enrollment count cleared the warning. |
| C through G | Reverting the C.15 checkbox and D and G counts cleared the warning. Discarding edits to E and F and returning showed the saved values. |
| Browser history and read-only mode | Back and Forward worked without edits. Cancel preserved an unsaved description on Forward. Confirm discarded it. The read-only view had no Save button and returned to Manage Cohorts without a prompt. |
| Browser dialogs | Actual reload and tab close prompted after editing. Dismissal preserved the edit. Clean and reverted forms left silently. |
| Failed save | Blocking one Save & Continue request in Chromium kept the year, warning and active section. The database was unchanged. |
| Successful saves | Save returned HTTP 200 for draft 95. MySQL and a reload confirmed the temporary E.1 year 2023. Reverting a subsequent edit to 2023 cleared the warning. Save & Continue returned HTTP 200, restored the original blank and opened F without prompting. Returning to E showed a blank year. |

**Data check.** Compared 16 cohort tables for both records before and after testing. Only
`cohort.cohort_last_update_date`, `cohort.update_time` and `mortality.update_time` changed
on draft 95. Published cohort 105 was unchanged. No upload, submission, review decision or email occurred.

**Environment.** The local Vite proxy timed out on one save attempt (HTTP 502). A read-only
comparison confirmed no change before retrying. Two attempts to open the questionnaire exceeded 30 seconds. A fresh tab completed the checks. The existing
Adobe Launch timing error (P-20) recurred. Repeat [T-1.3 and T-1.4](remaining-testing.md#t-13-leave-page-prompt-login-ca)
as CohortAdmin on the deployed client.

## Sex labels and values

Preserve the prior release's **Sex** label across the UI, accessible names, help and exports.
The participant categories are **Male**, **Female** and **Unknown**. Internal names such as
`gender`, `gender_id` and `eligible_gender_id` remain compatible with the existing API and database.
P-33 keeps the Basic Info label and existing lookup values. A missing lookup displays `N/P`,
which is distinct from a recorded Unknown value and is never a selectable answer.

The React 16 baseline at `8ad11d21` already used **All** in cohort eligibility and search to
indicate unrestricted eligibility. It is separate from participant categories. The upgrade keeps
that behavior.

## Comparison and export follow-up

- **[P-36](existing-problems.md#p-36-sex-terminology).** Enrollment and Cancer tours, the Advanced
  Search tooltip, export criteria and the cancer workbook column use **Sex**. The Biospecimen tour
  describes its actual filters. The [download tests](../../client/tests/visual/enrollment-export.spec.js)
  read the enrollment and cancer workbooks back and check the label and value. The cancer sheet
  continues to read the internal `Gender` property. [Route tests](../../client/src/components/App/routes.test.jsx)
  use the schema's separate Unknown and All IDs to check the available options on Enrollment,
  Cancer and Search.
- **[P-35](existing-problems.md#p-35-empty-comparison-request).** An empty selection previously
  failed on a fresh connection and could return every published cohort on a reused connection.
  The [API](../../server/service/details/comparison.js) returns empty `list` and `cohorts` arrays
  for no selection or no matches. It rejects malformed IDs with 400 and reports database errors
  with 500. The [client](../../client/src/components/Details/Boxes/comparison.js) displays distinct
  empty and error messages and hides export in both cases. All seven procedures filter published
  cohorts by the requested IDs without a temporary table.
- **[P-9](existing-problems.md#p-9-export-hostname).** The five active [server exports](../../server/routes/common.js)
  use the configured `APP_TIER` to identify the source website. Comparison workbooks use the browser
  hostname. [API tests](../../server/test/comparisons-exports.test.js) cover all four tiers.
  [Client tests](../../client/src/components/Details/Boxes/Boxes.test.jsx) check production and QA.
- **[P-37](existing-problems.md#p-37-legacy-home-export).** Removed the unused table, search,
  workbook code and help tour from [Home](../../client/src/components/Home/Home.jsx). The four
  cards now use the same tab numbers as the navigation bar, correcting their help tours.
  The admin cohort list is unchanged. The [retired POST](../../server/routes/common.js#L84)
  returns HTTP and JSON status 410 without calling MySQL or returning workbook data.
- **[P-38](existing-problems.md#p-38-active-export-query-failures).** Basic and advanced Search
  Cohorts, Enrollment, Cancer and Biospecimen used to return identical HTTP 200 responses
  for empty results and SQL failures. The [shared export query](../../server/routes/common.js#L88)
  returns HTTP and JSON status 500 on failure without SQL details or a workbook payload.
  Genuine empty results still return 200. [ServerWorkbook](../../client/src/components/Workbook/ServerWorkbook.jsx)
  checks both statuses and the sheet structure. Users see “Unable to export the table.
  Please try again.” and can retry with **Export Table**. Both search modes now request all
  rows without changing the current page. Comparison downloads still use their local data.

### December 24 regression results

**P-3.** The [section tests](../../client/src/components/Questionnaire/changes.test.jsx) verify
edit and revert behavior across all seven sections. Additional cases cover nested investigator
changes, typed dates, read-only and locked questionnaires, switching cohorts, and retained edits
after a failed save. The [browser tests](../../client/tests/visual/save-feedback.spec.js) cover
the original and newly saved values, section selection, Previous and Next, cancellation,
discard and a delayed Section E response.

The [P-37 API test](../../server/test/comparisons-exports.test.js) reproduced HTTP 200 before
the fix. It now checks empty and legacy requests and verifies zero SQL queries. The
[Home test](../../client/src/components/App/routes.test.jsx) guards against list and export
requests. Browser tests [follow every card and open Help](../../client/tests/visual/tour.spec.js)
and [read both search workbooks](../../client/tests/visual/search-export.spec.js), checking
names, acronyms, numeric enrollment totals and the criteria sheet.

**P-38.** Before the fix, all five new [API tests](../../server/test/comparisons-exports.test.js)
reproduced HTTP 200 on a failed connection. They now check connection errors, failed queries
and valid empty results. [Client tests](../../client/src/components/Workbook/ServerWorkbook.test.jsx)
exercise conflicting HTTP and JSON statuses, network failure, missing sheets, paging,
selection and valid empty downloads. [Browser tests](../../client/tests/visual/export-retry.spec.js) select a filter
on each page, simulate a JSON error and confirm that only a successful retry downloads a file.

In a separate localhost check, Chromium used the production build and the actual Express
handlers with a stubbed MySQL query. All five simulated SQL failures returned HTTP 500,
displayed the error and produced no file. Each retry sent the same request, returned 200
and produced exactly one workbook. SheetJS confirmed the expected numeric value and both
sheets in each file.

| Check | Result |
| --- | --- |
| Client and production build | 199 tests passed across 29 files. Vite built successfully with existing runtime asset warnings for fonts and images. |
| Server | 33 tests passed, including the retired POST and failure handling for the five active export routes. |
| Disposable MySQL 8 | 23 scenarios and the suite wrapper passed. The [integration test](../../server/integration/mysql.mjs) verified published data and draft exclusion across all five exports. It also exercised all seven comparison procedures on fresh and reused connections. |
| Chromium development | 180 passed before the live-data fixes. All 34 targeted checks passed afterward. |
| Chromium production preview | 180 passed at desktop and narrow widths with unchanged screenshot baselines. |
| Firefox and WebKit production preview | 180 checks per engine passed before the live-data fixes. All 34 targeted checks per engine passed afterward. These runs exclude screenshot comparisons. |

The first P-3 development run passed 179 of 180 tests. The desktop draft test with a trailing
slash timed out while waiting for the initial questionnaire heading, before Save. The same
test passed three consecutive reruns with the original timeout and the full development rerun.
Keep monitoring startup timing alongside the earlier narrow Biospecimen screenshot and
Section C dialog timeouts.

The automated browser suites in the table used fixture APIs. The MySQL suite used the deployment importer and synthetic records.
The [authenticated localhost session](#p-3-authenticated-localhost-verification) used dev data separately. See [dependency status](#dependency-status)
for clean install and audit results.

## Investigator and comparison fixes

- **[P-34](existing-problems.md#p-34-blank-investigator-replacement).** The original Section A read
  returned two of four investigators in the regression fixture. The [read procedure](../../database/Schema/cedcd_StoredProcedures.sql#L2004)
  and [API](../../server/routes/questionnaire.js) now return every investigator in ID order, including
  unnamed and blank rows. The API flags missing fields by row and rejects omitted lists, duplicate IDs
  and incomplete payloads for existing IDs. Unknown IDs roll back the save. The [form tests](../../client/src/components/CohortForm/CohortForm.test.jsx)
  check that removing a middle row keeps the remaining data and errors aligned, and that the next
  save reuses a newly assigned ID even if the name is blank. The MySQL test also
  covers an unrelated second save, explicit removal and ID mapping when a published cohort becomes
  a draft. Previously erased values cannot be recovered by deploying this fix.
- **[P-33](existing-problems.md#p-33-basic-info-omits-cohorts).** The [Basic Info query](../../database/Schema/cedcd_StoredProcedures.sql#L519)
  now uses the cohort ID and an optional `lu_gender` lookup. The [API](../../server/service/details/basicInfoController.js)
  reports missing sex and restrictions as `N/P`. The original integration fixture returned one of two
  selected published cohorts. Both now appear with the correct cells, and a selected draft stays excluded.
  A read-only run of the revised SELECT against published dev data returned **69 distinct IDs in 69 rows**,
  including seven missing sex values. Seven rows also lacked restrictions. Passing those rows
  in memory to the local controller verified all 69 sex cells and both sets of seven `N/P` values.
  The deployed API returned just one of eight IDs when given the seven affected IDs and one complete
  record. The December 23 VPN check preceded the launch of `8dc760bc`.

## Attachments and transactional saves

**December 23, 2026 · P-1.** [Attachment handling](../../server/service/attachments.js) checks an active document reference or the uploader's session before serving a file. Public links are limited to active published documents in categories 0, 1, 4 and 5. Assigned owners and system administrators can access authorized private files. Filenames must stay within the configured flat directory. Missing files and symlinks return 404. PDF files open inline and other formats download. The [client upload handler](../../client/src/components/Questionnaire/useAttachmentUpload.js) waits for storage to finish before listing the file. Name conflicts return 409 and the user can rename and retry.

[Server tests](../../server/test/attachments.test.js) cover access, links, missing storage, filename collisions and failed batch cleanup. [Client tests](../../client/src/components/Questionnaire/attachments.test.jsx) cover upload feedback and filenames with spaces and reserved URL characters at both prefixes. The active upload sections are A and F.

**P-32.** The [questionnaire API](../../server/routes/questionnaire.js) accepts one `POST /api/questionnaire/update_cancer_section/:id` containing `info`, `counts` and `status`. The server takes the actor from the session. The [procedures](../../database/Schema/cedcd_StoredProcedures.sql) lock the source and resolve the draft inside each section transaction. Copying a published cohort, its related rows and ID mappings, updating answers and completion status, and recording draft activity succeed or fail together. Section A uses a local list of investigator IDs. The copy routine no longer creates or truncates shared tables. The procedures check for missing enrollment, specimen and major content rows before completing those saves.

[Shared cohort updates and approval](../../server/service/models/cohort.js) use [one pooled connection](../../server/components/mysql.js) for the transaction. If approval fails after archiving the current version, rollback restores it. Rejection and submission check the current workflow state within the write. Only a system administrator can start or decide a review. The generic cohort write route is now restricted to system administrators and declines direct changes to workflow status, documents or section states on existing records.

**Database evidence.** The [MySQL integration suite](../../server/integration/mysql.mjs) created the repository tables and installed the procedures and views through the deployment importer in disposable MySQL 8.0.46. It ran the actual API handlers with synthetic actors and data. Failure triggers exercised section writes, activity, draft copy, attachments, review decisions and shared upserts. The tests compared saved rows before and after failure, checked retry, and verified that concurrent saves created one draft and one creation event. Competing approval and rejection produced one decision and left one published version. Invalid owner assignments rolled back cohort and user edits. The [browser regression](../../client/tests/visual/save-feedback.spec.js) separately checked that an unsuccessful save preserved the edited count and date, followed by retry and reload. No shared data or mail was used for this rerun.

### Deployment and remaining verification

1. Follow the [release order](../deployment.md#release-order). Deploy the web service first, then run the matching database job with `db_script` blank. Pause writes and preserve the previous procedure definitions, views and application images before running the existing [database importer](../../database/import.js) against the intended MySQL 8 tier. The importer replaces routines using DDL, so a failed deployment can require restoring the previous definitions. No table migration is required for the repository schema.
2. Verify the matching API, client and procedures before resuming traffic. The two retired Section D write endpoints return 409. Refresh cached tabs before editing. The old API relies on procedures that the importer removes. The unused `get_updated_cohortID` route was also retired. Draft creation now belongs to the save operation. Roll back the application and database definitions together if necessary.
3. On the QA tier verify both roles, a new draft from a published cohort with no sibling, Save & Continue, reload, assignment refresh and the attachment volume. Test review notifications only with controlled recipients. A lost response after commit may require reloading to confirm the saved state.
4. File bytes are stored before section metadata is committed. Failed upload batches are cleaned up. Abandoning a successfully uploaded file before saving can leave an unreferenced file that reserves its name. Review storage cleanup separately. Email delivery also remains outside the SQL transaction.

## Evidence and regression coverage

A read-only check of the dev database confirmed that [the editable cohort lookup](../../database/Schema/cedcd_StoredProcedures.sql#L1072) returns one row per acronym and prioritizes a draft. Eight acronyms had both versions. The original [navigation fixture](../../client/tests/visual/navigation.spec.js) retained both IDs and masked the remount. It now replaces the published ID. Browser tests used fixture responses. The separate MySQL suite used real writes to disposable data. The public checks were read-only. The authenticated checks used approved dev test records. No emails were sent.

The P-34 and P-33 rerun used React 19.3.1. Chromium ran at 1280×800 and 770×1000 with snapshot updates disabled.
Three test files hit the five-second Vitest timeout during a concurrent build and test run. The full
suite passed with `npm test -- --maxWorkers=2` and the original timeouts.

| Check | Result |
| --- | --- |
| Production client build | Passed |
| Vitest | 169 passed across 27 files |
| Playwright development | 154 of 154 passed. |
| Server tests | 23 passed locally and in the rebuilt backend, including eight attachment checks. |
| Isolated MySQL 8 | 19 scenarios passed, plus the suite wrapper reported by Node. Repeated successfully with the packaged API and importer. |
| Chromium production preview | 154 of 154 passed. |
| Firefox and WebKit production preview | 308 of 308 interactions passed, 154 per browser across both widths. No screenshot comparisons. |
| Docker builds | All three P-34 and P-33 images built off VPN with `--pull --no-cache`. Each npm install reported zero vulnerabilities. |
| Chromium against Docker Apache | 154 of 154 passed on the full rerun with three workers. No snapshot changes. See timing note below. |
| Firefox and WebKit against Docker Apache | 308 of 308 interactions passed across both widths. |
| Apache to API | Both prefixes passed the asset, routing, signed-out and selected-cohort checks. See [Docker follow-up](#docker-follow-up). |

The [draft](../../client/tests/visual/draft-save.spec.js), [save and date](../../client/tests/visual/save-feedback.spec.js), [profile](../../client/tests/visual/profile-entry.spec.js) and [access and notification](../../client/tests/visual/questionnaire-access.spec.js) specs now include 38 checks.

Vitest covers [save payloads, rejected requests and duplicate clicks](../../client/src/components/Questionnaire/useSaveSection.test.jsx), [session expiry, logout and refresh failures](../../client/src/components/Questionnaire/useNavigateToCohort.test.jsx) and [the Section D save contract](../../client/src/components/CancerInfoForm/CancerInfoForm.test.jsx).

## Docker follow-up

- **P-34 and P-33 rebuild.** After Docker Desktop restarted, both new Apache containers started
  successfully. The importer logged completion and installed 54 procedures and three views on a
  disposable MySQL 8 database. The packaged integration suite used that database in place of its
  normal container setup. Its assertions were unchanged. No shared database was updated.
- **Section D timing.** The first Apache Chromium run passed 153 of 154 checks. The narrow
  [rollback and retry test](../../client/tests/visual/save-feedback.spec.js#L43) timed out waiting
  for the validation dialog to close. Four of five focused repeats passed. One reached the
  30-second test limit during reload. The full rerun passed with the original timeouts and assertions.
  Monitor this intermittent failure in CI. The database rollback checks passed independently.
- **Proxy checks.** Apache passed `httpd -t` with both an empty `APP_PATH` and `APP_PATH=/cedcd`.
  Both configurations served enrollment and questionnaire deep links with JavaScript and CSS.
  Ping returned 200 and signed-out questionnaire lookup returned 401. The real API router returned
  both selected synthetic cohorts with the expected sex and restriction cells through both prefixes.
  The test router ran without login or scheduled jobs. An empty selection exposed a separate
  [connection-dependent response](existing-problems.md#p-35-empty-comparison-request).
- **Browser coverage.** The [Firefox and WebKit suite](../../client/playwright.compat.config.js) checks the same interactions as Chromium, including enrollment workbook readback, keyboard selection, draft navigation, review and save feedback with fixture data. Firefox initially reported CORS and integrity errors for the Font Awesome script blocked by the test. The [console guard](../../client/tests/visual/fixtures.js) ignores these two Firefox messages only when [the mock](../../client/tests/visual/apiRoutes.js) blocked that URL. This leaves real requests outside the exception. WebKit does not cover the Safari application or a physical iOS device.
- The VPN caused certificate verification failures during the Amazon Linux download. Off VPN, npm separately refused the SheetJS URL with `EALLOWREMOTE`. The [frontend Dockerfile](../../docker/frontend.dockerfile) now uses `npm ci --allow-remote=root`. Only tarball URLs declared directly in the project are allowed. The SheetJS URL and integrity hash are unchanged. The final runtime served a direct questionnaire link under `/cedcd` with HTTP 200. Node, npm and the client dependency directory were absent from the Apache runtime.
- The first full Apache run failed 27 screenshot checks. The compiled stylesheet used a 1rem form margin in place of the 2rem margin used in development. Removing the competing rule from [the compatibility styles](../../client/src/styles/_bootstrap4-compat.scss) keeps shared form spacing and Bootstrap utility overrides consistent. The remaining one-pixel Edit User difference came from rounding the Bootstrap button line height during minification. [The Edit User style](../../client/src/styles/typography.scss) now specifies the same 20px line height seen in development. No screenshot was regenerated or tolerance increased.
- The [enrollment export check](../../client/tests/visual/enrollment-export.spec.js) reloads `/cedcd/enrollment`, downloads the workbook, parses both sheets and checks the example counts, total, “N/P” marker and filter. This covers a browser download using fixture data. After reconnecting to the VPN, the separate live check below exercised the same image with real API responses.
- Non-blocking build warnings remain for legacy Glyphicons font paths, the optional Parcel watcher install script and Docker’s shell-form startup command. Apache also warned about the missing local server name and passed its configuration check.

## Deployed dev verification

These December 23 results apply to `d3615216`.

The [application deployment](https://github.com/CBIIT/nci-webtools-dccps-cedcd/actions/runs/51429172474)
and [database update](https://github.com/CBIIT/nci-webtools-dccps-cedcd/actions/runs/51429227807)
ran on `dev` with the same commit. The database run used the default procedures and views with no custom script.

- **MySQL 8.4.9.** All 54 active procedure signatures and bodies matched the release after whitespace
  normalization. The retired Section D procedures were absent. All three views returned the same rows
  as the release queries. All 38 base tables used InnoDB.
- **Application.** The entry and questionnaire JavaScript files matched the local build byte for byte.
  API health returned 200 and signed-out questionnaire lookup returned 401. Search, Select All, clearing
  selections, profile navigation and returning to the counts table worked. The three public count
  workbooks opened with two sheets each. This check did not reconcile every exported cell.
- **Comparison exception.** Two complete cohorts appeared on all seven tabs. With one missing sex
  lookup, Basic Info returned only the other cohort despite receiving both IDs. The remaining six tabs
  returned both. The pre-existing join affects seven of 69 published dev records
  ([P-33](existing-problems.md#p-33-basic-info-omits-cohorts)).

### Deployment workflow findings

The original [database job](../../.github/workflows/update-db.yml) retrieved all four SSM parameters.
Its launch step ended at 20:21:38 UTC, before the application workflow finished pushing the importer
at 20:21:44 and registering task definitions at 20:21:46. MySQL recorded the release routines and
views at 20:21:57. The database state verifies the result. The task ARN, exit code and worker logs
were unavailable, so the exact ECS revision and image digest used by this run are unconfirmed.

**Workflow behavior.** Both jobs are launch-only. Run them sequentially and follow the
[manual verification steps](../deployment.md#release-order). Verify web service stability
in ECS before starting the importer. Check the task ARN, the `data_import` exit code
and the CloudWatch stream before resuming writes. A successful Actions run alone
does not establish that the database update completed.

The Datadog follow-up passed 24 server tests and 20 isolated MySQL scenarios plus the
suite wrapper. The rebuilt Node 24 images loaded the tracer. An isolated local receiver
captured the worker span and the Winston test verified matching log and trace IDs.
Verify Agent health, task memory and log delivery on dev.

### Signed-in SystemAdmin results

The tests used a signed-in browser on the deployed dev site at the root path. The two approved test
records shared an acronym and already had a draft. The sign-in itself was completed by the tester.

| Check | Observed result |
| --- | --- |
| Manage Cohorts | Paged and sorted 98 records. Published returned 69, a missing search returned zero and the test acronym returned both records. Clear restored the total. Activity history opened. |
| Manage Users | Active-only showed 20 of 34 users. Sorting, empty search results and clearing the search worked. Add User offered one assignment for the shared acronym. Selection and removal worked without saving a user. |
| Published review | View opened A–G. Sampled fields were read-only or disabled. Approve and Reject stayed disabled on the published record. Next was disabled on G. |
| A | Canceling the leave prompt kept a temporary description. Save showed success and the description survived reload. A second save restored the blank value. See [P-34](existing-problems.md#p-34-blank-investigator-replacement). |
| B | Save & Continue from the published version opened C on the existing draft. A count of 9 and March 15, 2024 survived Previous and full reload. MySQL showed the draft as complete for B and the published values unchanged. Clearing the edits returned B to incomplete. |
| C, E, F and G | Incomplete saves advanced C to D, E to F and F to G. G showed a save confirmation and kept Save & Continue and Submit For Review disabled. See the [F.4 upload](#section-f-attachment-check). |
| D | A Bladder count of 7 and March 15, 2024 survived Save & Continue to E and a full reload. MySQL confirmed both values in the draft together. Save restored zero and a blank date. All 17 isolated transaction scenarios also passed. No failure was injected into shared dev. |

**Before the attachment test.** Across the 16 compared tables the published record matched its baseline.
The draft stayed incomplete in all seven sections. Both records had zero document rows. The tested
description, dates and totals were restored. Clearing the new D cell left a zero-valued row where no
row existed before. Test cleanup removed only that new row and verified all 116 original draft count
rows against their baseline. Draft modification timestamps changed and the blank investigator received
a new row ID. No account, owner assignment or review decision was saved and no notification was sent.

**Observed during the earlier dev session.** A clean form prompted on navigation (P-3, now fixed
locally). The narrow header reused
`sectionF` for G (P-18). The signed-in console recorded `_satellite is not defined` (P-20).

### Section F attachment check

On the approved dev draft 95, SystemAdmin selected **No** for F.4 and uploaded
`QA O8YzBRn8 + test.pdf` (633 bytes, one synthetic line). Save confirmed success. The answer and
link survived a full reload. The signed-in link encoded spaces and the plus sign, and the PDF viewer
rendered the expected one-page text. A signed-out request to the same URL returned **404**.
The viewer could not export the cached file for byte comparison.

The attachment remains on draft 95 for inspection. Read-only checks found one active category 5
document. Only the draft document, F.4 answer and timestamps changed during this test. Published
record 105 stayed unchanged. No submission, review decision or email occurred. Section A uploads,
CohortAdmin access, collision handling, removal and byte comparison still need live QA.
After the image rebuild, a second signed-out request returned 404 and the database still linked
the test file only to draft 95.

### Section A investigator data loss

Dev exposed a changed ID for an empty investigator. A separate API test on disposable MySQL 8
confirmed the impact on partially completed drafts. The first incomplete save stored a synthetic
institution and email without a name. Reload returned a blank placeholder. Saving the returned
investigator list with a description change replaced the original row and erased both fields.
The same test with a name preserved the ID and both fields. The name filter also existed at
`8ad11d21`. No populated investigator data was used for this reproduction on shared dev.
The VPN recheck counted one investigator on draft 95 and zero matching the deployed name filter.
The subsequent dev workflows launched a revision containing the [fix](#investigator-and-comparison-fixes). A live retest is pending.

## Live verification with the VPN connected

The following localhost results and original authenticated retest predate P-1 and P-32.
For the later deployed build, see [deployed dev verification](#deployed-dev-verification).

The final image ran on `http://localhost:3000` with the local API on port 8221 and the dev database. The QA process used the server routes with scheduled reminder and status jobs disabled. Chromium downloaded the three public workbooks from the site root. Both sheets opened with SheetJS in each file. The check compared populated cells in data rows to each export response.

| Workbook | Rows | Populated values matched | Missing values shown as zero |
| --- | ---: | ---: | ---: |
| Enrollment | 63 | 3,843 | 0 |
| Cancer | 31 | 1,617 | 212 |
| Biospecimen | 189 | 9,261 | 0 |

- **P-5 confirmed.** The cancer API omitted 212 cohort values. The client wrote numeric zero for all 212. The same result reproduced on a second download. Confirm the reporting convention before changing blanks, zeroes or “N/P”. Enrollment totals matched the data used by the page.
- **P-9 before the fix.** The export routes read `config.env`, so each workbook header included `cedcd-undefined`. See the [local fix](#comparison-and-export-follow-up).
- **Local prefix configuration.** With the Compose default `APP_PATH=""`, the root enrollment page worked. A direct visit to `/cedcd/enrollment` loaded HTML for the page but the browser also received HTML for `/cedcd/api/cohort/enrollment` and the lookup requests. JSON parsing failed and Export Table was absent. The [Apache rule](../../docker/httpd-cedcd.conf) only proxied `/api` in this setup. Set `APP_PATH=/cedcd` to serve the prefixed site. The separate [proxy rerun](#docker-follow-up) verified the prefixed API without browser interception.
- **Login configuration.** NIH staging rejected the direct localhost callback with `invalid_redirect_uri`. The tester completed the sign-in manually and established a SystemAdmin session on localhost. The deployed dev site served React 16.14.0. The checks below ran on the local React 19.3.1 build. The API uses [in-memory sessions](../../server/service/session.js), so a restart requires a fresh sign-in. A registered callback on the intended QA origin is still needed for a repeatable login test.

## Authenticated dev verification

On December 23, 2026, a SystemAdmin saved draft sections A through G, exercised Save & Continue
and checked that edits survived reload. The test used a published record with an existing draft.
The draft remained incomplete, the published version stayed published and no review or email was sent.
Read-only review, activity, owner selection, filtering and pagination were also checked.
See the [manual checklist](remaining-testing.md) for remaining CohortAdmin and workflow checks.

### Fixes from authenticated testing

- **Section D reported failure after writing data.** The original dev procedure returned the key `"success "` with a trailing space. The first fix accepted that legacy key during the live retest. The new endpoint uses an explicit `success` field and returns the committed draft ID and section states.
- **API regression coverage.** [Current API tests](../../server/test/questionnaire.test.js) check the single request, failure responses, retired endpoints, permissions and connection cleanup.
- **Admin filtering.** Both lists previously kept stale totals on empty results and could overwrite a search entered before the first response. [Pagination](../../client/src/components/Admin/paginate.js) now uses the filtered length and restores a valid page. [Tests](../../client/src/components/Admin/ManageUser.test.jsx) cover both lists, delayed responses, empty results and View All / View Less.
- **Duplicate assignments.** Add User showed duplicate options for a cohort with two versions. Ownership is assigned by acronym. [Add and Edit User](../../client/src/components/Admin/EditUser.jsx) now offer one option per acronym. Both paths have [regression tests](../../client/src/components/controls/Select.callers.test.jsx). The rebuilt client, served from a temporary Apache container, returned only the two matching cohorts after an early search, showed zero for empty searches, and offered one assignment per acronym.
- **Existing display issues.** At 770 px the signed-in Edit Cohort and Edit User views measured 787 px of document width against 755 px of usable width. The Logout button extended beyond the viewport (P-28). Blocked analytics also produced the known `_satellite` error.

### Section D end-to-end retest

The original split API persisted the date change even when an interrupted count request returned
HTTP 503. The form kept the edits and a retry restored the original data. Database checks confirmed
the count rows, cancer information and section states matched their starting values.

This reproduced [P-32](existing-problems.md#p-32-transactional-writes). The replacement API passed
isolated MySQL rollback and concurrency tests. Repeat Save & Continue, failure, retry and reload
on the upgraded QA tier before release.

## Reproduction

Run the server and database tests from the repository root with Docker Desktop running. The integration test starts a fresh MySQL container on a random loopback port and removes it after the run.

```sh
(cd database && npm ci)
(cd server && npm ci && npm test && npm run test:mysql)
```

Run the following in `client/` with the upgrade dependencies and Playwright Chromium installed on macOS.

```sh
npm test
npm run build
npm run test:visual -- --update-snapshots=none
```

To repeat the full production suite, start `npm run preview -- --port 3100 --strictPort` after the build. With the preview running and CI unset, run the command below in a second terminal. The Playwright configuration reuses the server on port 3100.

```sh
npm run test:visual -- --update-snapshots=none
```

To run the full browser suite against Apache, build from the repository root and run the container locally. Keep port 3100 free before starting. Run `npm run test:visual -- --update-snapshots=none` in `client/` with CI unset so Playwright reuses Apache. Browser fixtures intercept API traffic.

```sh
docker build -t cedcd-frontend:review -f docker/frontend.dockerfile .
docker run --rm -p 127.0.0.1:3100:80 -e APP_PATH= -e API_BASE_URL=http://host.docker.internal:8221 cedcd-frontend:review
```

To repeat the Firefox and WebKit interactions, run the following in `client/`. The [compatibility configuration](../../client/playwright.compat.config.js) reuses both Chromium viewport sizes, skips image comparisons and retains the application and console assertions.

```sh
npx playwright install firefox webkit
npm run test:visual -- --config=playwright.compat.config.js --workers=4
```

## Dependency status

**December 24 cleanup.** The [client](../../client/package.json) declares `classnames` directly
at the already locked version 2.5.1. The [server](../../server/package.json) dropped `md5`,
`sha1`, `xlsx-populate` and the obsolete webpack `build` and `watch` scripts. Removing unused
imports and nine stale overrides across both projects left all retained versions unchanged.
The server lockfile lost 19 package entries. Clean offline installs and `npm ls --all` passed for
both changed projects. npm flagged install scripts for `@parcel/watcher` and `fsevents` for review.
All three projects passed `npm ls --all` and reported zero findings from `npm audit`.

**Audit on December 23, 2026.** Both `npm audit` and `npm audit --omit=dev`
returned the same results for each project. All three installed dependency trees passed `npm ls --all`.
Counts refer to packages reported by npm on this date. Multiple packages can share an advisory.
The checks do not cover operating system packages or independently assess the SheetJS CDN tarball.

| Project | Before | After | Changes |
| --- | --- | --- | --- |
| [Client](../../client/package.json) | 0 | 0 | No client package changes in this follow-up. React and React DOM remain at 19.3.1. |
| [Server](../../server/package.json) | 10 high, 4 moderate | 0 | Removed `react-awesome-query-builder` 0.2.55, the unused `urllib` dependency and obsolete overrides. Updated `nodemailer` 8.0.11 → 11.1.0, `follow-redirects` 1.16.0 → 1.16.3 and `qs` 6.15.2 → 6.16.3. |
| [Database importer](../../database/package.json) | 1 high | 0 | Updated `mysql2` 3.16.1 → 3.27.0. |

**Server dependency tree.** No source imports of the query builder or `urllib` were found.
The server install removed 156 packages, including React and React DOM 16.14.0. Axios, Express
and body-parser kept their existing versions. Updating the two pinned transitive dependencies
cleared the findings on those paths. A clean `npm ci` passed. The workflow follow-up removed
`rotating-file-stream`, `winston-daily-rotate-file` and `morgan`. Both Node projects now
require Node 22+ for `dd-trace` 6.32.0. Both production dependency audits returned zero findings.

**Regression evidence**

- [Advanced Search and OAuth](../../server/test/dependencies.test.js) exercise AND/OR filters,
  pagination and a local redirect with synthetic inputs. The clean API also ran on loopback
  with scheduled jobs disabled and the real dev database. The same two filters returned 39
  matches with AND and 69 with OR. Ping and signed-out session returned 200, protected lookup
  returned 401 and login returned 302. No interactive sign-in or logout was repeated for this change.
- [Mail tests](../../server/test/mail.test.js) rendered plain text, HTML, multiple recipients
  and CC in memory and checked transport failures. No email was sent. Verify configured addresses
  and delivery to a controlled mailbox before release.
- The importer ran against disposable MariaDB 11.7.2 data. Multiple statements, a custom delimiter,
  a stored procedure, a view and readback passed. A deliberately invalid script exited with code
  1 and skipped later files. No shared migrations were run.
- The [backend](../../docker/backend.dockerfile) and [importer](../../docker/data-import.dockerfile)
  images now install from the lockfiles with `npm ci --omit=dev`. The [Docker context](../../.dockerignore)
  excludes nested local dependency directories and environment files. BuildKit verified Node 24.24.0,
  the installed versions, backend imports, server tests and importer module loading with external
  networking disabled.
- The backend passed all 23 tests with networking disabled. The importer loaded `mysql2` 3.27.0
  and ran synthetic SQL successfully against MariaDB 11.8.10. Invalid SQL stopped the import
  before it could replace the procedures or views.

To repeat the audit, run `npm ci`, `npm ls --all`, `npm audit` and `npm audit --omit=dev` in each
project. In `client/` use `npm ci --allow-remote=root` for the pinned SheetJS dependency.

**Dependency maintenance**

Keep Sass on 1.x while the locked Vite version requires `^1.70.0` and the Bootstrap styles rely
on deprecated Sass features. See the [Sass notes](../../client/docs/react-19-upgrade.md#sass).
Keep the pinned SheetJS 0.20.3 URL and integrity hash under review. Verify the CDN is reachable
from the build environment and use the [frontend image's install flags](../../docker/frontend.dockerfile#L19).

## Remaining release work

- [x] **Fix P-34 and P-33 locally.** See [implementation and regressions](#investigator-and-comparison-fixes).
- [ ] **Retest P-34 and P-33 on dev.** Confirm the running revision and procedures. Reload Section A, save an unnamed investigator on a disposable draft, edit the description and confirm both investigator fields and ID survive. Compare a cohort missing sex with a complete one across all seven tabs. Verify both profile links.
- [x] **Fix P-36, P-35 and P-9 locally and clean up dependencies.** See the [regression results](#december-24-regression-results).
- [ ] **Deploy the comparison and export changes.** Verify the updated app, then run the matching importer with `db_script` blank. Test empty and populated requests across all seven tabs. Check [Sex labels and choices](remaining-testing.md#sex-labels-and-choices) and the deployed hostname in downloaded workbooks.
- [ ] **Reproduce the build.** [Run the suites](#reproduction) from a clean checkout of the release commit.
- [x] **Verify the deployed dev database and SystemAdmin saves.** See the [deployment evidence](#deployed-dev-verification).
- [ ] **Verify the new workflows on dev.** Check the [web rollout and worker exit](#deployment-workflow-findings), CloudWatch stream and Datadog services before promotion.
- [x] **Retire the [legacy Home export](existing-problems.md#p-37-legacy-home-export) locally.** See the [regression results](#december-24-regression-results).
- [ ] **Deploy P-37 and [verify on dev](remaining-testing.md#t-47-home-export-retirement-public-deploy).** Check HTTP 410 and both search downloads. Monitor the old route and integration reports before removing the temporary handler.
- [x] **Handle failed export queries locally ([P-38](existing-problems.md#p-38-active-export-query-failures)).** Verified failure and retry for all five exports.
- [ ] **[Verify P-38 on dev](remaining-testing.md#t-48-export-errors-and-retries-public-deploy)** after the application rollout. Check filtered downloads and retry behavior with browser-only request blocking.
- [ ] **Verify P-1 and P-32 on QA.** Follow the [coordinated rollout](#deployment-and-remaining-verification). Check attachment storage and access with both roles, including collisions, reload, download and removal. Exercise failure and retry on disposable records.
- [ ] **Verify the deployed React 19 build under `/cedcd`.** Check registered login and logout callbacks, deep links, JSON API responses, exports and refresh. Check cached tabs after redeployment and analytics loading.
- [ ] **Complete authenticated QA.** Use CohortAdmin to verify assignment restrictions and creation of a new draft from a published cohort without an existing draft. Check uploads, session expiry, submission, approval, rejection and delivery to a controlled mail destination.
- [x] **Fix P-3 and verify locally.** [SystemAdmin checks against the dev database](#p-3-authenticated-localhost-verification) passed.
- [ ] **Verify P-3 on dev.** Run [T-1.3 and T-1.4](remaining-testing.md#t-13-leave-page-prompt-login-ca) after deployment with a signed-in cohort owner.
- [ ] **Verify browser behavior and accessibility.** Check stored B.2 and D.2 dates across time zones (P-8), live Firefox and Safari sessions, phone layouts, keyboard controls and screen-reader labels. Review narrow overflow (P-28) and the old select baseline (P-23).
- [ ] **Check reporting issues.** Confirm the reporting convention for 212 missing cancer values rendered as zero (P-5) and check workbooks in Excel and LibreOffice.

**Engineering follow-up.** Remove direct Redux mutations and address date serialization before
restoring the development checks (P-4). Add CI coverage for the regression suites (P-7). The
current screenshots are macOS-specific. Run `npm test` in `server/` for the server suite.

See the [manual QA checklist](remaining-testing.md) for role-specific test steps.
