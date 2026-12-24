# React 19 issue tracker

P-1 through P-31 originated in the client upgrade at `934513c8`. P-32 was found during signed-in
testing. IDs are stable. P-24 and P-25 covered local workspace cleanup and obsolete planning notes
and are retired. Code locations refer to the original findings and can shift as fixes land.

See the [review and release checklist](dev-review.md#remaining-release-work) for rollout requirements
and the [manual QA guide](remaining-testing.md) for verification steps.

## Summary

| ID | Title | Severity | Category | Status or suggested scope |
|---|---|---|---|---|
| P-1 | Attachment downloads and file handling | **High** | Pre-existing server issue | Dev F.4 upload, reload, signed-in viewing and signed-out denial passed |
| P-2 | Signed-in verification | **High** | QA | SystemAdmin draft saves passed on dev. CohortAdmin and review checks remain. |
| P-3 | Leave-page prompt always shows; `beforeunload` depends on an unsaved flag that many fields never set | Medium | Side effect + pre-existing | No (product decision) |
| P-4 | Redux development checks disabled | Medium | Pre-existing | Verify nested mutations and date serialization |
| P-5 | Excel export writes empty or falsy cells as `0` | Medium | Pre-existing | No (needs a product check) |
| P-6 | Section B and D date picker baselines | Medium | Test | Resolved |
| P-7 | Visual baselines are macOS + Chromium only, there's no CI, and icons and fonts are blocked | Medium | Test/tooling | n/a |
| P-8 | The enrollment date (B.2) and cancer date (D.2) haven't been checked against stored values far from UTC | Medium | Side effect (needs verification) | n/a |
| P-9 | Export header says `cedcd-undefined.nci.nih.gov` (`config.env` is never set) | Low | Pre-existing (server) | Yes |
| P-10 | Biospecimen `allTyps` typo gives an uncontrolled→controlled warning | Low | Pre-existing | Yes |
| P-11 | Invalid profile id shows a blank shell instead of "invalid Cohort ID" | Low | Pre-existing | Yes, with a test fix |
| P-12 | EditCohort `notes` NULL gives a textarea `value` null warning | Low | Pre-existing | No (decision) |
| P-13 | Questionnaire radios use `checked` + `onClick` with an `onChange={noop}` stub (47) | Low | Pre-existing | No |
| P-14 | Server lockfile and React 16 dependencies | Low | Pre-existing / Housekeeping | Resolved on dev |
| P-15 | Sorting by Cohort Type doesn't group the types | Low | Pre-existing (stored procedure) | Yes (DB change) |
| P-16 | Count pages say "All fields are required" but don't validate | Low | Pre-existing | Yes |
| P-17 | Remaining console noise: logged-out 401s, an aborted fetch; signed-in coverage incomplete | Low | Pre-existing | Partly |
| P-18 | Duplicate element ids (`cu_*`, `sectionF`, `#compareButton`) | Low | Pre-existing | Yes |
| P-19 | ⓘ tooltip trigger is focusable but has no accessible name or `aria-describedby` | Low | Side effect (a11y) | Yes |
| P-20 | Small code defects left as they were (dead code, always-true check, timer after unmount, and others) | Low | Pre-existing | Mostly yes |
| P-21 | Test-only react-bootstrap `Overlay` `act` warning | Low | Test/tooling | Yes |
| P-22 | Zero-tolerance screenshot noise; the 1% tolerance once hid a real change | Low | Test/tooling | n/a |
| P-23 | Old narrow select baseline (react-select 3 render) | Low | Housekeeping | Yes |
| P-26 | Other tooling gaps: no ESLint, StrictMode off in Vitest, jsdom navigation noise | Low | Test/tooling | Yes |
| P-27 | Bundle growth (CSS +79 kB, JS +~80 kB); Sass 2 blocked | Low | Side effect | n/a |
| P-28 | Horizontal overflow at narrow widths (Contact tab, `/select` 810 px, `/contact` 785 px) | Cosmetic | Pre-existing | Yes |
| P-29 | Advanced Search AND/OR selects are clipped | Cosmetic | Pre-existing | Yes |
| P-30 | Export filename `compare_Linkages and Technology_…` contains spaces | Cosmetic | Pre-existing | Yes |
| P-31 | Intended visible changes (snackbar, tours, buttons, selects, dates, routing, lazy loading) | Cosmetic / info | Side effect (intended) | n/a |
| [P-32](#p-32-transactional-writes) | Partial questionnaire and review writes | **High** | Pre-existing server and database behavior | Dev saves verified, QA rollback and role checks pending |
| [P-33](#p-33-basic-info-omits-cohorts) | Basic Info omits selected cohorts without a sex lookup | Medium | Pre-existing SQL join | Fixed locally, pending deployment |
| [P-34](#p-34-blank-investigator-replacement) | Section A can erase an unnamed investigator's institution and email | **High** | Draft persistence | Fixed locally, pending deployment |
| [P-35](#p-35-empty-comparison-request) | Basic Info gives inconsistent results for an empty selection | Low | Pre-existing SQL behavior | Reproduced in disposable MySQL |
| [P-36](#p-36-sex-terminology) | Older “Gender” wording remains in help, a tooltip and exports | Medium | Pre-existing terminology | Open |

“Yes” indicates a small, isolated fix. Verify the current behavior and run the relevant tests before making changes.

## Details

### P-1: File downloads return 400, plus a path traversal risk

**Deployed to dev · December 23, 2026.** The original download handler referenced an undefined
request, ignored read failures and accepted unsafe paths. The [replacement](../../server/service/attachments.js)
checks document access, rejects paths and symlinks, and prevents upload collisions. Sections A and F
now wait for upload success and validate file references on save. The [live F.4 test](dev-review.md#section-f-attachment-check)
passed on a private draft. Verify both roles, Section A, file integrity, conflicts, removal and abandoned
uploads during [QA](dev-review.md#deployment-and-remaining-verification).

### P-2: Signed-in verification

The [deployed SystemAdmin run](dev-review.md#signed-in-systemadmin-results) covered all seven
draft saves and published review navigation. Repeat the [role-specific tests](remaining-testing.md)
with CohortAdmin and test decision notifications with controlled recipients.

### P-3: Leave-page prompt always shows; `beforeunload` depends on an unsaved flag that many fields never set

- **Severity:** Medium. **Category:** pre-existing behavior, widened by the router 7 change.
- **Where:**
  - `QuestionnaireHeader.jsx:130` (`confirmUnload`) and `:57` (the flag is cleared on unmount).
  - Who sets `setHasUnsavedChanges(true)`:

    | Form | Calls that set it |
    |---|---|
    | MajorContentForm | 5 |
    | Person | 9 |
    | Investigator | 6 |
    | CancerInfoForm | 2 |
    | EnrollmentCountsForm | 3 |
    | DataLinkageForm | 32 |
    | SpecimenForm | 11 |
    | MortalityForm | 15 |
    | CohortForm | 3 |

    CohortForm now marks adding or removing investigators and removing a file as edits.
    Other Section A fields still need checking.
- **How it shows up:**
  - The in-app leave prompt appears on every nav-tab click, even with no edits.
  - The prompt also covers browser Back and Forward. Moves between questionnaire ids (save
    → new draft id) aren't blocked.
  - `beforeunload` (closing or reloading the tab) only warns when the flag is set. Editing section A's
    own fields (not person or investigator) and then closing the tab loses changes without a warning.
    Many other fields set the flag only for some of their inputs.
- **Fix:** decide whether the prompt should depend on real unsaved changes. If it should:
  - dispatch the flag from every questionnaire field, or compare against the loaded snapshot;
  - make `useBlocker` conditional on the flag.
- **Safe now:** no. It changes user-visible behavior and needs a product decision and signed-in testing.

### P-4: Redux development checks remain disabled

The shared save handler now builds a new payload. Check remaining nested state mutations
including cancer counts and date serialization before enabling `immutableCheck` and
`serializableCheck` in the app and test store. Repeat signed-in saves for all seven sections.

### P-5: Excel export writes empty or falsy cells as `0`

- **Severity:** Medium (exports can show 0 where the data is missing). **Category:** pre-existing.
- **Where:**
  - `client/src/components/Workbook/Workbook.jsx:31`: `cell.v = data[R][C] == 0 ? 0 : data[R][C];`
    Since `"" == 0`, empty strings become 0.
  - Lines 82 and 95 push `value || ""`, so null and undefined first become `""`, then 0.
- **How it shows up:** a blank or N/A value in a count, compare or cohort export shows as `0` in Excel.
- **Fix:** write empty cells as blank (`""` or skip the cell) and keep real zeros. First check whether any
  export relies on blanks showing as 0, for example the count tables.
- **Safe now:** no. It changes exported data; agree on it first.

### P-6: Date picker screenshots

**Resolved.** The four section B and D date picker baselines are tracked for desktop and narrow
Chromium on macOS. Use the [visual test instructions](../../client/docs/react-19-upgrade.md#playwright)
to review intentional changes.

### P-7: Visual baselines are macOS + Chromium only, there's no CI, and icons and fonts are blocked

- **Severity:** Medium. **Category:** test/tooling.
- **Where:** `client/playwright.config.js` and `client/tests/visual/__screenshots__/**/*-darwin.png`.
  `.github/workflows/` has no test job; it only has codeql, deploy-app, terraform-app-deploy and
  update-db.
- **How it shows up:**
  - On Linux or CI the tests look for `*-linux.png` and fail.
  - Only Chromium compares screenshots. Firefox and WebKit run interaction tests.
  - Font Awesome and Google Fonts are blocked, so icon and font regressions aren't seen.
  - Automated browser tests use fixtures for signed-in pages.
- **Fix:** if CI is wanted, run Playwright in the official Docker image and commit the Linux baselines.
  Add a Vitest job too.
- **Safe now:** n/a. It's a decision.

### P-8: Dates B.2 and D.2 haven't been checked against stored values far from UTC

- **Severity:** Medium (a date could shift by a day). **Category:** needs verification after the upgrade
  (date-fns and react-datepicker 9).
- **Where:**
  - `EnrollmentCountsForm.jsx:1372/1399`: `new Date(mostRecentDate)`. The save sends the Date as ISO UTC
    JSON, which it already did before the upgrade.
  - `CancerInfoForm.jsx:234`.
- **How it shows up:** a confirmed or most-recent date picked in a US evening, or in a timezone far from
  UTC, might be stored or displayed one day off. The signed-in run covered local dates. Cross-zone saves still need verification.
- **Fix:** test it (see [manual QA](remaining-testing.md) T-1.5). If a date shifts, send `yyyy-MM-dd` instead of an
  ISO instant.
- **Safe now:** n/a. Test first.

### P-9: Export header says `cedcd-undefined.nci.nih.gov`

- **Severity:** Low. **Category:** pre-existing server bug. Check all tiers because the export routes share this code.
- **Where:** `server/routes/common.js:120-123`, and the same block at 181, 396, 682 and 880:
  `if (config.env == "prod") … else website = "cedcd-" + config.env + ".nci.nih.gov"`. Neither
  `server/config/index.js`, `template.js` nor `cedcd_settings.js` defines `env`; the settings use
  `APP_TIER`. So `config.env` is always `undefined`.
- **How it shows up:** the first row of the cohort select, enrollment, cancer and biospecimen exports says
  `(cedcd-undefined.nci.nih.gov)`. The compare exports are built in the client and hard-code
  `cedcd.nci.nih.gov`.
- **Fix:** use `config.APP_TIER`, and map `prod` to `cedcd.nci.nih.gov`. Check the real `APP_TIER` value
  on each tier first.
- **Safe now:** yes, as a separate server change.

### P-10: Biospecimen `allTyps` typo

- **Severity:** Low. **Category:** pre-existing. It's the only React warning live QA found on public
  pages.
- **Where:** `client/src/components/Biospecimen/Biospecimen.jsx`:
  - line 18 has `allTyps: false`;
  - lines 40 and 51 read `filter.allTypes`;
  - line 114 (`clearFilter`) sets `allTypes: false`;
  - line 275 passes `hasSelectAll={this.state.filter.allTypes}`.
- **Repro:** Biospecimen → tick "Buffy Coat…" → Submit → expand → Clear All. The console shows "A component
  is changing an uncontrolled input to be controlled".
- **Fix:** rename it to `allTypes` at line 18.
- **Safe now:** yes. It's one line and only affects the initial checkbox state, which is already falsy.

### P-11: Invalid profile id shows a blank shell

- **Severity:** Low. **Category:** pre-existing.
- **Where:**
  - `client/src/components/Information/Information.jsx:157-183` (`loadData`) and `:199-203` (the
    "invalid Cohort ID" branch).
  - `server/routes/cohort.js:662`.
- **Repro:** `/cohort?id=999999` or `/cohort?id=abc` shows an empty profile (no name, no message) and no
  console error. React 16 does the same.
- **Why tests didn't catch it:** `src/components/App/routes.test.jsx:193/201` expects
  "999 is an invalid Cohort ID." The mock returns a falsy `data`, but the real API returns a different
  shape. The exact shape wasn't captured.
- **Fix:**
  1. Capture the real response for a bad id.
  2. Treat "no `cohort_id`" as invalid in `loadData`.
  3. Make the fixture match the real response.
- **Safe now:** yes, once the response shape is known.

### P-12: EditCohort `notes` NULL gives a textarea `value` null warning

- **Severity:** Low. **Category:** pre-existing.
- **Where:** `client/src/components/EditCohort/EditCohort.jsx`:
  - line 65 has `notes: selectedCohort.notes` (can be null);
  - line 516 has `value={this.state.notes}`;
  - line 295 has an odd null check.
- **How it shows up:** a React warning when you edit a cohort whose notes are NULL (SystemAdmin).
- **Fix:** render `value={this.state.notes ?? ""}` but keep `null` in state when the field is untouched.
  The alternative, coalescing on load, would save NULL as `""`.
- **Safe now:** no. Decide whether NULL → "" on save is acceptable.

### P-13: Questionnaire radios use `checked` + `onClick` with an `onChange={noop}` stub

- **Severity:** Low (a11y and idiom; works as before). **Category:** pre-existing.
- **Where:** `onChange={noop}` appears 12 times in `CohortForm.jsx`, 23 in `DataLinkageForm.jsx` and 12 in
  `MortalityForm.jsx`.
- **How it shows up:**
  - Keyboard arrow-key selection may not update state, because `onClick` fires on arrow keys in most
    browsers but not reliably.
  - The re-click behavior is unchanged on purpose.
- **Fix:** move the handlers to `onChange`, and keep any re-click "unselect" logic explicitly.
- **Safe now:** no. It changes interaction on signed-in pages and needs QA.

### P-14: Server lockfile and React 16 dependencies

**Resolved on dev, December 23, 2026.** The original server lockfile omitted React peers
required by `react-awesome-query-builder`. Regenerating the lockfile restored installation
but also brought React 16 into the backend. The [dependency follow-up](dev-review.md#dependency-status)
removed the unused builder and verified that the server no longer installs React or React DOM.
A clean `npm ci`, all 11 server tests and live Advanced Search passed. The backend image also
uses `npm ci --omit=dev`. Keep the updated manifest, lockfile and tests together.

### P-15: Sorting by Cohort Type doesn't group the types

- **Severity:** Low. **Category:** pre-existing. It's in the stored procedure `select_cohort`.
- **Repro:** `/select` → View All → click the Cohort Type header twice. The "Survivor" rows are scattered
  among the "Etiology" rows. The API response already comes back in that order.
- **Fix:** correct the `ORDER BY` for `type` in `select_cohort`.
- **Safe now:** yes, as a separate database migration.

### P-16: Count pages say "All fields are required" but don't validate

- **Severity:** Low (UX). **Category:** pre-existing.
- **Where:** the Enrollment, Cancer and Biospecimen count pages.
- **Repro:** Submit with nothing selected shows the default tables and no message.
- **Fix:** change the wording, or add validation.
- **Safe now:** yes.

### P-17: Remaining console noise

- **Severity:** Low. **Category:** pre-existing.
- **How it shows up:** the dev console went from 193 issues to 76. What remains:
  - `401` on `/api/questionnaire/lookup` when logged out (about 37 per run), from the header or lookup
    fetch;
  - one aborted fetch;
  - the Biospecimen warning (P-10).
- **Remaining QA:** check both roles for uncontrolled inputs and null textarea values.
- **Fix:** skip the lookup fetch when signed out, and fix P-10 and P-12. Then do the signed-in console
  sweep.
- **Safe now:** partly.

### P-18: Duplicate element ids

- **Severity:** Low (a11y, label association, tour targeting). **Category:** pre-existing.
- **Where:**
  - `cu_firstName`, `cu_organization` and others appear in `ContactBox.jsx:216/242` (the global slide-out)
    and `Contact.jsx:206/232`, so `/contact` has duplicates. `cu_firstName` also appears in
    `EditCohort.jsx:443` and `AddNewCohort.jsx:352`.
  - `QuestionnaireHeader.jsx:605`: the section G item uses `id="sectionF"`. There are three `sectionF`
    ids in total (542, 605, 992).
  - `#compareButton` appears twice in `Details/FloatingSubmit.jsx:46/69`. Joyride targets the first one,
    as before.
- **Fix:** give the ids unique prefixes (ContactBox `cb_*`, `sectionG`). Check that no CSS or test uses
  the old ids.
- **Safe now:** yes, after grepping CSS and tests.

### P-19: ⓘ tooltip trigger has no accessible name

- **Severity:** Low (a11y). **Category:** side effect (react-tooltip 6).
- **Where:** `client/src/components/Tooltip/Tooltip.jsx`, used by the comparison view ⓘ icons.
- **How it shows up:** the trigger is focusable but has no accessible name and no `aria-describedby`.
  Screen readers announce nothing useful.
- **Fix:** add `aria-label` and `aria-describedby={tooltipId}`.
- **Safe now:** yes.

### P-20: Small code defects left as they were

- **Severity:** Low. **Category:** pre-existing.
- **Defects** (each verified in code unless marked):
  - `actions/cohortActions.js:24` and `:371`: `cohort_id` is dead code and buggy (`{id}` vs `value`).
  - `CancerInfoForm.jsx:234`: `date !== "Invalid Date"` is always true (`date` is a Date or string).
  - `controls/collapsable-panels/collapsable-panels.jsx:27-28`: a `setTimeout` reads
    `divRef.current.offsetTop` and can run after unmount.
  - `SessionModal/SessionModal.jsx:19-20`: the modal can reopen within the same second after Close.
  - `actionTypes/index.js:191`: `setNoncigarOtherFollowUp: "SET_MC_NONCIGAROTHER_FOLLOWUP "` has a
    trailing space. It's harmless while the reducer uses the same constant.
  - `CohortForm.jsx:10`: imports `DatePicker` but doesn't use it.
  - The Home cohort list is dead code, and `/api/cohort/list` has no `update_time`.
  - HomeTour (`currTab` 0) is unreachable.
  - CohortForm first fetches `cohort_basic_info/0`. (Not re-verified.)
  - EditCohort's `edit_list` mapping crashes when rows for the same acronym have different `id`s. Only
    seen with fixtures; not re-verified.
  - `index.html:136`: `_satellite.pageBottom()` throws when Adobe DTM is blocked.
  - ManageCohort's "Review/View" `<Link>` has `onClick` plus `to`, and `reviewCohort` uses
    `location.assign` (full reload).
  - Select-all on `/select` was flaky right after load in the mocked environment; not reproduced live.
  - The server still uses `moment` (`server/service/emailReminder.js:4`); out of scope.
  - Route errors are logged twice. This is intended: the dev overlay plus `RouteError`.
- **Fix:** a cleanup PR; each item is a few lines.
- **Safe now:** yes for the dead code, the typo, the unused import and the timer guard. The SessionModal
  change needs signed-in QA.

### P-21: Test-only react-bootstrap `Overlay` `act` warning

- **Severity:** Low. **Category:** test/tooling.
- **Where:** the CancerInfoForm "picks a day" Vitest test. The react-bootstrap `Overlay` (Reminder) updates
  after the test finishes.
- **Fix:** wrap the interaction in `await act(...)`, or wait for the overlay to settle.
- **Safe now:** yes.

### P-22: Zero-tolerance screenshot noise; the 1% tolerance once hid a real change

- **Severity:** Low. **Category:** test/tooling.
- **How it shows up:**
  - With `maxDiffPixels: 0`, these shots differ slightly from their baselines: the search and enrollment
    tour shots (desktop and narrow), the narrow cohort-picker menu, and the desktop side-header tooltip
    (35 px of antialiasing).
  - At the default `maxDiffPixelRatio: 0.01`, black-vs-blue card titles once passed.
- **Fix:** keep 1%, but review the diff images whenever CSS changes. Use a tighter per-test
  threshold for text-colour-sensitive shots.
- **Safe now:** n/a.

### P-23: Old narrow select baseline

- **Severity:** Low. **Category:** housekeeping.
- **Where:** `client/tests/visual/__screenshots__/select.spec.js/select-cohort-narrow-darwin.png` is still
  the react-select 3 render. It passes within 1%.
- **Fix:** `npx playwright test tests/visual/select.spec.js --project=narrow --update-snapshots=all`,
  review the image, then commit it.
- **Safe now:** yes.

### P-26: Other tooling gaps

- **Severity:** Low. **Category:** test/tooling.
- **Items:**
  - The client has no ESLint (`react-hooks` rules would catch effect bugs).
  - StrictMode is on in the browser and off in Vitest.
  - jsdom logs "Not implemented: navigation" for `location.assign`.
  - Several visual specs still register their own `pageerror` handler, which `fixtures.js` now covers
    (navigation, pages, questionnaire, select, tooltip and tour each have one).
  - `connect` is still used in EditCohort, ManageCohort and AddNewCohort. That's supported; converting is
    optional.
- **Fix:** add ESLint with `eslint-plugin-react-hooks`; delete the redundant handlers.
- **Safe now:** yes.

### P-27: Bundle growth; Sass 2 blocked

- **Severity:** Low. **Category:** side effect.
- **Details:**
  - CSS grew by about 79 kB from the modular Bootstrap 5 build plus the compat partials.
  - JS grew by about 75–80 kB (router 7, React 19); it's partly offset by route-level code splitting.
  - Sass stays on 1.x and the `@import` deprecations are silenced, until Bootstrap and Vite support
    `@use`.
- **Fix:** optional. Prune unused BS5 modules, and lazy-load `xlsx` when an export runs.
- **Safe now:** n/a.

### P-28: Horizontal overflow at narrow widths

- **Severity:** Cosmetic. **Category:** pre-existing.
- **How it shows up:**
  - The fixed Contact Us tab and its hidden slide-out add 10–40 px of sideways scroll, clip the header's
    left edge, and overlap "Click to Collapse".
  - At 770 px, `/select` is 810 px wide because of the table, and `/contact` is 785 px. Both match the
    baseline.
- **Fix:** `overflow-x: hidden` on the slide-out container, and a responsive wrapper for the `/select`
  table.
- **Safe now:** yes. Check the visual baselines afterwards.

### P-29: Advanced Search AND/OR selects are clipped

- **Severity:** Cosmetic. **Category:** pre-existing.
- **Where:** `/select` → Advanced Search. The selects are 32–35 px wide.
- **Fix:** set a minimum width.
- **Safe now:** yes.

### P-30: Export filename contains spaces

- **Severity:** Cosmetic. **Category:** pre-existing.
- **Where:** the comparison view's "Linkages and Technology" tab exports
  `compare_Linkages and Technology_<yyyyMMdd>.xlsx`.
- **Fix:** replace the spaces with `_`.
- **Safe now:** yes. Check that nothing depends on the old name.

### P-31: Intended visible changes

- **Severity:** Cosmetic / informational. **Category:** intended side effects. They are listed so testers
  don't report them as regressions.
- **Snackbar:**
  - Bootstrap colours; the warning has dark text;
  - a 20 px close icon (MUI's was 12.5 px);
  - closes on a click elsewhere;
  - the X now resets the flag.
- **Tours (Joyride):**
  - the page scrolls to the target, with a spotlight;
  - ESC closes it;
  - the overlay (z 10000) dims the Contact tab and floating submit.
- **Links and buttons (steps 1 and 9):**
  - link-like actions are now `.anchor-button` `<button>`s, with the browser focus ring;
  - Bootstrap 5 computes focus shadows differently.
- **react-select 5:**
  - a darker placeholder;
  - the "Cohort Owner(s)" label id is fixed;
  - new screen-reader guidance text.
- **Dates (steps 5 and 12):**
  - an empty date shows `""` instead of "Invalid date" or today's date;
  - `<time dateTime>` is `yyyy-MM-dd`;
  - the datepicker's required Reminder shows on focus only;
  - the picker opens bottom-start.
- **Routing:**
  - the `/cedcd` prefix is kept on in-app navigation;
  - the leave prompt also covers browser Back and Forward;
  - moves between questionnaire ids aren't blocked;
  - one history entry after a save that creates a draft;
  - route errors show `RouteError`.
- **Code splitting:**
  - lazy pages show a blank area on first load;
  - a stale chunk after a redeploy shows `RouteError`, whose home link recovers.
- **Investigator:** the nested `<form>` became a `<div>`. Check that Enter in an investigator
  field no longer submits anything unexpected.

---

### P-32 Transactional writes

**Deployed to dev · December 23, 2026.** During the [original signed-in retest](dev-review.md#section-d-end-to-end-retest),
an interrupted Section D save persisted a cleared date while keeping the old count. The client
now sends one request. All seven sections include draft creation, data, completion state and
activity in their transactions. Related changes cover shared upserts, cohort creation,
attachment metadata, status transitions and review decisions.

- [x] Verify failed writes with the [disposable MySQL suite](../../server/integration/mysql.mjs).
- [x] Verify retry, simultaneous saves of a published cohort, and rollback after archive.
- [x] Verify failed client saves retain edits and prevent navigation and premature notification.
- [x] Verify the matching dev procedures and SystemAdmin saves, including D counts and date on reload.
- [ ] Repeat on QA with both roles, including a published record without an existing draft.

See [implementation, limitations and rollout](dev-review.md#attachments-and-transactional-saves).

### P-33 Basic Info omits cohorts

Select a published cohort with a null `eligible_gender_id` and another with a valid lookup.
Basic Info receives both IDs but only returns the second cohort. The other six comparison tabs
show both. Seven of 69 published dev records lacked the lookup on December 23, 2026.

**Fixed locally.** The [left join](../../database/Schema/cedcd_StoredProcedures.sql#L537) kept all 69
published records in a read-only query on dev. The [controller](../../server/service/details/basicInfoController.js)
uses `N/P` for missing sex or restrictions. The query keys each column by cohort ID even when the
profile row has a different ID. After deployment, verify selections and profile links across all tabs.

### P-34 Blank investigator replacement

On dev the number of people stayed at four but the blank investigator had a new ID after an
unrelated description edit. A disposable MySQL 8 test with the actual questionnaire routes confirmed
data loss on a partially completed record.

1. Save an incomplete A draft with an institution and email and an empty investigator name.
   Verify both fields exist in the category 3 row in `person`.
2. Reload through `cohort_basic_info`. On `d3615216` the read procedure excludes the row.
   The API returns an empty placeholder with ID zero.
3. Save the reloaded list with a description change. The save procedure inserts a blank investigator
   and deletes the omitted row. The original institution and email are gone.
4. Repeat with a name. The ID, institution and email all survive.

**Fixed locally.** The [read procedure](../../database/Schema/cedcd_StoredProcedures.sql#L2033)
returns every investigator with the original ID. The [API](../../server/routes/questionnaire.js)
only supplies a placeholder when the list is empty. Omitting the list fails validation. Explicitly
removing a row still works. The [regression suite](../../server/integration/mysql.mjs) verifies
repeat saves, malformed input, rollback on stale IDs and a new draft from a published cohort.
Reload Section A after deployment and repeat the test on a disposable draft. Existing lost values
would need a separate recovery source.

### P-35 Empty comparison request

On a fresh connection, `CALL SELECT_cohort_basic_info('')` raises MySQL error 1146 because
`tempIntTable` has not been created. The API returns HTTP 200 with an empty list and no
`cohorts` property. After a comparison with explicit IDs, the same empty request returned all
four published test records. The [comparison button](../../client/src/components/Details/FloatingSubmit.jsx)
is disabled when no cohorts are selected. The normal selected-ID flow passed at both URL prefixes.

Define the empty-selection response explicitly and test it on both fresh and reused connections.
Keep database failures distinguishable from successful empty responses.

### P-36 Sex terminology

The [release requirement](dev-review.md#sex-labels-and-values) applies to every user-facing
label. These strings were already present at `8ad11d21`.

- The [Enrollment](../../client/src/components/Tour/Boxes/EnrollmentTour.jsx),
  [Cancer](../../client/src/components/Tour/Boxes/CancerTour.jsx) and
  [Biospecimen](../../client/src/components/Tour/Boxes/BiospecimenTour.jsx) tours say “Starting with Gender”.
  Biospecimen has no Sex filter, so its instructions should describe its actual controls.
- The [Advanced Search tooltip](../../client/src/components/Details/Details.jsx#L1105)
  refers to the “gender filter”.
- The [cancer workbook column](../../client/src/components/Cancer/Cancer.jsx#L410) and
  [search and count export criteria](../../server/routes/common.js) use “Gender”.
  Preserve the data keys when correcting display text. Check the downloaded workbooks and
  [export fixture](../../client/tests/visual/enrollment-export.spec.js).
