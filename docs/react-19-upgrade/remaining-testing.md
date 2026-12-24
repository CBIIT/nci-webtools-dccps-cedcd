# CEDCD React 19 upgrade: remaining testing

Record the release commit, role, environment and browser for each test run. Use React 16
at `8ad11d21` as the comparison baseline. See the [issue tracker](existing-problems.md)
for the P-n references and intended changes (P-31).

**Tags**
- **[Login CA]**: needs a CohortAdmin login.
- **[Login SA]**: needs a SystemAdmin login.
- **[Public]**: public pages with live data.
- **[Browsers]**: other browsers.
- **[A11y]**: accessibility.
- **[Deploy]**: deployment or Docker.
- **[Excel]**: Excel or LibreOffice.

## Setup

Use a registered QA callback for NIH staging login. The direct localhost callback returned
`invalid_redirect_uri` during testing. Restarting the API clears its in-memory sessions.
Before saving, confirm the [matching procedures, API and client](dev-review.md#deployment-and-remaining-verification)
are installed.

1. **Turn the NIH VPN on.** The database and the staging login need it.
2. Install server dependencies and run the server tests. The [dependency follow-up](dev-review.md#dependency-status) passed a clean install.
   ```sh
   cd server
   npm ci
   npm test
   ```
   Start the API on port 8221 with a registered redirect URI. The usual entry point is `node --env-file=.env index.js`. It also starts reminder emails and cohort status jobs. Keep scheduled jobs disabled when testing locally against a shared database.
3. Start the client: `cd client && npm start`. It runs on http://localhost:3000, with `/api` proxied to
   8221.
4. Open http://localhost:3000 and sign in through the NIH staging login. Use a **CohortAdmin** for the
   questionnaire (section T-1) and a **SystemAdmin** for the admin pages (T-2).
5. Keep DevTools open. Watch the console for React warnings, Redux `Selector … returned` warnings and
   errors, and the network tab for failed `/api` calls.
6. **For `/cedcd` checks** set `APP_PATH=/cedcd` on local Apache. The default empty prefix proxies only
   `/api`. Use the deployed tier for callback and session verification (T-5).
7. **Docker (T-5.1)** Build off VPN to avoid download failures. Reconnect for the shared dev database
   and staging login. The local fixture suites run without either service.
8. Don't submit the Contact form for real (it sends email) unless that's intended.
9. Use disposable cohorts approved for the test, including a published test cohort for draft creation.

**For each item, fill in:** `Result: ☐ pass ☐ fail ☐ n/a` · `Tester:` · `Date:` · `Notes:`

## Public QA coverage

The live-QA run used the VPN and the real database, with no login, in Chromium, in dev, preview and
simulated `/cedcd`, at desktop and 770 px. It found **no regressions** against React 16. It covered:

- Home and navigation; Search Cohorts filters, paging, sorting, select,
  compare (all 7 tabs) and back;
- profile from the list link, direct URL and bad ids;
- View Cohort Data;
- Enrollment, Cancer and Biospecimen filter, export and clear;
- export files parsed with `xlsx` (names, headers, dates);
- help tours and ⓘ tooltips on hover;
- browser Back and Forward;
- narrow 770 px;
- Contact form validation (no submit);
- the unknown URL and `/unauthorized`;
- `npm run build && npm run preview`.

## SystemAdmin follow-up on dev

The [deployed SystemAdmin tests](dev-review.md#signed-in-systemadmin-results) used `d3615216`
on December 23, 2026. The [earlier localhost run](dev-review.md#authenticated-dev-verification)
used the split Section D save. Keep the role-specific tests below for QA.

| Checks | Completed | Still open |
| --- | --- | --- |
| T-1 questionnaire | SystemAdmin saved A, B, C, E, F and G. Verified A and B on reload, the published-to-existing-draft transition, Cancel on an edited form and Confirm on a clean one. | Repeat as CohortAdmin, including a published record with no existing draft, uploads, cross-zone dates, browser history and session expiry. |
| T-1 Section D | A count and date persisted together on dev. Verified Save & Continue, reload, database values and restoration. Rollback, concurrency and retry passed in isolation. | Repeat on QA with both roles, a new draft and a controlled failed save. |
| T-1.8 attachments | [SystemAdmin uploaded a synthetic PDF](dev-review.md#section-f-attachment-check) on draft 95. Reload and signed-in viewing passed. Signed-out access returned 404. | Check Section A, CohortAdmin access, byte comparison, conflicts, removal and a first save from a published cohort. |
| T-2.1–2.3 | Checked cohort selection, filters, paging, sorting, Clear, View, zero results and duplicate acronyms. | Account and owner writes, email and Submitted → In Review. |
| T-2.4–2.6 | Viewed published sections A–G, checked disabled decisions, three activity entries and the SystemAdmin menu. | Submission, approval, rejection, mail delivery, longer activity history, sign-out and CohortAdmin gating. Check narrow header overflow (P-28). |

---

**To verify P-33 on dev**, compare one published cohort missing sex with one that has it. Verify the
same two IDs and correct profile links across all seven tabs. Basic Info should show `N/P` for absent
sex and restrictions. The [read-only query check](dev-review.md#investigator-and-comparison-fixes)
covered all 69 published dev cohorts.

**After deploying P-35**, send `{"cohorts":[]}` to each `POST /api/cohort/details/<tab>` before
and after a populated comparison. Expect HTTP 200 and empty `data.list` and `data.cohorts` arrays.
Check that a draft ID never adds a column. With a simulated failed request, verify the error
message appears and export is unavailable. See the [automated checks](dev-review.md#comparison-and-export-follow-up).

### Sex labels and choices

- Verify **Sex** in visible labels, screen-reader names, help tours, tooltips, comparison rows and
  workbook headers. Check the [P-36 fixes](existing-problems.md#p-36-sex-terminology) in the
  Advanced Search tooltip, count tours, criteria sheets and cancer workbook. Confirm the cancer
  column still contains the correct values. The Biospecimen tour should describe its actual filters.
- Confirm Enrollment offers Male, Female and Unknown (shown as “Unknown/Not Reported”).
  Cancer counts use the existing male and female subset. Keep previously hidden fields hidden.
- Check the separate **Eligible sex** choices in Section A and cohort search. The baseline uses
  All for unrestricted eligibility. Preserve its ID and keep it distinct from Unknown.
- In Basic Info verify that a stored Unknown value stays Unknown and a missing lookup displays
  `N/P`. Neither a missing value nor an unrestricted cohort should be recoded as Unknown.

## T-1. Questionnaire: CohortAdmin (highest risk)

Test each item twice: on `/` (dev server), and on the deployed `/cedcd` tier when it's available (T-5.2).

### T-1.1 Save and navigation in every section [Login CA]
- **Check:**
  - Open a cohort via SelectCohort → questionnaire.
  - Load, edit and **Save** in sections A–G. Confirm the form stays open.
  - In A–F, verify **Save & Continue** opens the next section only after a successful save.
  - The section status icons update.
  - Test **Submit for Review** with a complete test cohort and controlled mail recipients.
  - The URL keeps the `/cedcd` prefix on the deployed tier.
  - No Redux `Selector … returned` warnings.
- **Compare:** React 16 saves the same values. In-app navigation preserves the prefix.

### T-1.2 Saving a published cohort creates a draft [Login CA]
- **Check:** edit a *published* cohort and save. The app moves to the new draft id with **one** Back entry
  and no access-denied flash. Back returns to the page before the questionnaire.
- **Compare:** one history entry. React 16 may flash.

### T-1.3 Leave-page prompt [Login CA]

[SystemAdmin verification on localhost](dev-review.md#p-3-authenticated-localhost-verification)
passed against the dev database. Repeat T-1.3 and T-1.4 on the deployed build as CohortAdmin.

- Open a clean section. Try a navigation link, Back, Forward, the cohort picker, another
  section and Previous or Next. Each move should work without a prompt.
- Edit the Section A description. Selecting the current section should keep the edit.
  Switching sections or leaving the questionnaire should ask for confirmation. Choose
  **Cancel** and check that the value remains. Choose **Confirm**, return and check that
  only the saved value appears.
- Check and uncheck C.15 N/A on a blank draft. Navigation should be immediate.
  Enter a year in an initially empty E.1, discard it and return. The year should be blank.
- Restore the original answer and verify navigation is immediate. Repeat after a successful
  Save. Save & Continue and moving to a newly created draft should proceed without asking.
  On a failed save, verify that the edit stays visible and leaving still prompts.
- Check submitted and read-only review pages with SystemAdmin. Neither should prompt.

### T-1.4 `beforeunload` warning [Login CA]

- With a disposable draft, edit the description, a person, an investigator or an attachment
  in A. Try a count or date in B and D, and answers in C, E, F and G.
- Reload or close the tab while an edit remains. Dismiss the browser warning and confirm
  the edit stays visible. Revert all changes or save, then repeat. The browser should
  allow the reload or close silently.
- Repeat in supported browsers with a signed-in session. Record browser and device when
  a native prompt is suppressed.

### T-1.5 Date pickers B.2 and D.2 (react-datepicker 9) [Login CA] [A11y]
- **Check:**
  - Pick, clear and type a date (the most recent enrollment date in B.2, the confirmed cancer date in D.2).
  - Save, reload, and confirm the same date shows.
  - Check the stored value in the DB, or with an admin view, **with the machine timezone set far from
    UTC**, for example America/Los_Angeles in the evening, and also Asia/Kolkata (P-8).
  - The required-date Reminder appears on **focus**.
  - The popper opens bottom-start, isn't clipped inside scrolling panels, and works at a narrow width.
  - Keyboard navigation in the calendar; the screen reader reads the field label.
- **Compare:** React 16 / datepicker 2 stores the same date. Intended: Reminder on focus only, popper
  bottom-start.

### T-1.6 Every input group and grid [Login CA]
- **Check:**
  - Every radio, including re-clicking a selected radio (behavior must match React 16; P-13).
  - Checkboxes, text fields, and the table grids in C, D, E and G.
  - Arrow-key selection in radio groups.
  - The narrow-width section selector, including section G (it has duplicate id `sectionF`, P-18).
- **Compare:** React 16.

### T-1.7 Investigators and persons [Login CA]
- **Check:**
  - Save an institution and email before supplying a name. Check both fields after reload and after
    saving an unrelated description change ([P-34](existing-problems.md#p-34-blank-investigator-replacement)).
  - Reload the questionnaire after deployment. Mix named, blank and partial rows, remove a middle
    row and confirm only that row disappears. Verify IDs, validation messages and unsaved changes.
    Repeat on a new draft from a published cohort and verify the published people stay unchanged.
  - Add and remove persons.
  - Press **Enter** in an investigator field: no unexpected submit or reload (the `<form>` became a `<div>`).
  - Validation messages.
- **Compare:** React 16. Intended: no nested form.

### T-1.8 File uploads in sections A and F [Login CA]

- Upload a uniquely named PDF, save, reload and open the encoded download link. Check that the
  bytes match, including after the first save changes the selected draft ID.
- Confirm that a conflicting filename shows a warning and leaves the original intact. Remove a file
  and save, then verify that the published copy is still available.
- Check that signed-out users can open active public files but cannot open private draft files.
- Verify the storage mount on QA. See [P-1 results](dev-review.md#attachments-and-transactional-saves).

### T-1.9 Snackbar toasts [Login CA] [A11y]
- **Check:**
  - Save success, save failure (for example with the backend stopped), and Submit for Review.
  - The toast is bottom center, above any modal, and auto-hides after about 4 s.
  - It closes with the X, with the keyboard, and with a click elsewhere.
  - A screen reader announces it.
- **Compare:** expected snackbar behavior includes Bootstrap colours, dark text on warning, a 20 px X, click-away
  closes.

### T-1.10 Session-timeout modal [Login CA]
- **Check:**
  - Let the session approach its timeout. The modal shows a countdown.
  - **Extend** keeps the session; **Log out** signs out.
  - After Close, check whether it reopens within a second (pre-existing, P-20).
- **Compare:** React 16.

### T-1.11 Bootstrap 5 layout on the questionnaire [Login CA] [Browsers]
- **Check:** at desktop and narrow widths, compare these with React 16:
  - the section header, status icons and Reminder tooltips;
  - the modals (leave, review, errors), including the `.modal-header .close` position;
  - tables, form checks and the grid gutters.
- **Compare:** React 16. Bootstrap 5 is styled to look like Bootstrap 4.

### T-1.12 Console sweep, signed in [Login CA]
- **Check:** with the console open on every section, record any React warnings. Expected ones:
  - the EditCohort `notes` warning (SA, P-12);
  - possibly uncontrolled↔controlled or `value` null warnings on the questionnaire (P-17).
- **Compare:** check every page for React warnings.

## T-2. Admin pages: SystemAdmin

### T-2.1 Add New Cohort and Edit Cohort with react-select multi [Login SA]
- **Check:**
  - Pick, remove and clear owners.
  - Save with **no owners**: the server accepts `cohortOwners: []`.
  - Owner emails are sent.
  - The saved `createBy` is correct.
  - Success and failure popups, including the close button position.
  - The "Cohort Owner(s)" label is linked to the select.
  - A cohort with NULL notes shows the textarea warning (P-12, known).
- **Compare:** React 16 / react-select 3. Intended: darker placeholder, label id fix.

### T-2.2 Manage User and Edit User (`/admin/edituser/:id`) with react-select multi [Login SA]
- **Check:**
  - Search and filters.
  - Add, remove and clear cohorts.
  - Save with **no cohorts**: the server accepts `cohort_list: []`.
  - Add a new user.
- **Compare:** React 16.

### T-2.3 Manage Cohort [Login SA]
- **Check:**
  - Paging, sortable headers (now buttons) and "Clear".
  - **Review** sets "in review" with the right user.
  - **View** works through `location.assign` and keeps the `/cedcd` prefix on the deployed tier.
- **Compare:** React 16.

### T-2.4 View cohort review mode, approve and reject [Login SA]
- **Check:** `/admin/viewcohort/:id`:
  - review mode is read-only;
  - approve;
  - reject with the comment modal;
  - the status updates;
  - the emails.
- **Compare:** React 16.

### T-2.5 Activity log [Login SA]
- **Check:** `/admin/activitylog/:abbreviation`: the entries, pagination and dates.
- **Compare:** React 16.

### T-2.6 Header, nav and role gating [Login SA] [Login CA]
- **Check:**
  - The user name and state in the header.
  - Admin pages are hidden or blocked for a CohortAdmin.
  - Sign out returns to the signed-out state.
  - `/unauthorized` while signed in.
- **Compare:** React 16.

### T-2.7 Bootstrap 5 layout on the admin pages [Login SA] [Browsers]
- **Check:** at desktop and narrow widths: tables, buttons, modals, react-select menus (not clipped, above
  the tables) and pagination.
- **Compare:** React 16.

## T-3. Accessibility (needs a keyboard and a screen reader, VoiceOver or NVDA)

### T-3.1 Buttons that replaced links [A11y] [Public] [Login SA]
- **Check:**
  - Tab, Enter, Space, the hover and focus rings on: the pager, sort headers, Clear All, export, back, the
    contact flag, the comparison tabs and every `.anchor-button`.
  - The screen-reader names of the sort headers.
  - Focus rings and contrast on form controls.
- **Compare:** intended: they're `<button>`s now, and Bootstrap 5 draws focus shadows differently.

### T-3.2 Help tours (joyride) [A11y] [Public]
- **Check:**
  - Tab stays inside the tooltip.
  - Escape closes; Enter and Space work.
  - The screen reader announces each step.
  - Decide whether dimming the Contact tab and the floating submit during a tour is acceptable.
- **Compare:** see tour changes in P-31.

### T-3.3 Comparison ⓘ tooltips [A11y] [Public]
- **Check:**
  - Keyboard focus shows the tooltip.
  - The screen reader reads the content: currently nothing useful (P-19).
  - Left and right placements; error tooltips hide on blur.
  - Clicking ⓘ in a row header still toggles the section.
- **Compare:** React 16 / react-tooltip 3.

### T-3.4 react-select [A11y] [Login SA] [Public]
- **Check:** keyboard use, the screen-reader guidance, the "Remove X" labels and the placeholder contrast,
  in the admin selects and the public filters.
- **Compare:** React 16 / react-select 3.

## T-4. Exports, browsers and remaining public checks

### T-4.1 Open the exports in Excel and LibreOffice [Excel]
- **Check:** for every export (compare ×7 tabs, basic and advanced search, enrollment, cancer, biospecimen):
  - no repair prompt;
  - the right filename;
  - "Export Date:" as a short date;
  - numbers stored as numbers;
  - blank values: note where they show as `0` (P-5, pre-existing);
  - the header names the correct website ([P-9](existing-problems.md#p-9-export-hostname)).
    Compare exports should match the browser hostname. Server exports should name
    `cedcd.nci.nih.gov` in production and `cedcd-<tier>.nci.nih.gov` elsewhere.
- **Compare:** the same files from React 16 / production.

### T-4.2 Safari and Firefox [Browsers] [Public]
- **Automated coverage.** Firefox 162.0 and WebKit 27.2 each passed 154 interactions against Docker Apache using fixtures at 1280×800 and 770×1000. The runs included workbook download and readback, dates, tours, tooltips, selects and modals. Check actual Safari, mobile devices, live logins, third-party resources and visual parity separately.
- **Check:**
  - The export downloads work, since file-saver 2 changed its fallbacks.
  - Tours, tooltips, the date display, and the narrow mobile width.
  - Signed in: datepickers, react-select and modals (T-1.5, T-2.1).
- **Compare:** React 16 in the same browser.

### T-4.3 Dates against raw DB values [Public]
- **Check:** the profile "Last Updated" and the `/select` publish dates against the DB rows, including a
  record whose time falls in the US evening (the server converts DATETIMEs with its own timezone).
- **Compare:** React 16 showed the same dates (live QA confirmed they match the baseline), but nobody has
  checked them against the DB.

### T-4.4 Profile entry points not yet covered [Public]
- **Check:** open a profile from the comparison view's column headers and from the count tables
  (Enrollment, Cancer, Biospecimen).
- **Compare:** React 16.

### T-4.5 Contact form, real submit [Public]
- **Check:** submit once, with agreement, to a test address. The success message shows and the email
  arrives.
- **Compare:** React 16.

### T-4.6 Throttled network and code splitting [Public]
- **Check:**
  - With "Slow 3G", page loads and navigation work. Lazy pages briefly show a blank area (intended).
  - Leave a tab open across a redeploy, then navigate: `RouteError` shows and its home link recovers.
- **Compare:** see routing and lazy loading in P-31.

### T-4.7 Home export retirement [Public] [Deploy]

After deploying [P-37](existing-problems.md#p-37-legacy-home-export) to dev, verify the following.

- Send `POST /api/export/home` with a JSON body of `{}`. Check HTTP and JSON status 410,
  directions to Search Cohorts and no workbook data. Check backend logs for any
  `cohort_published` errors at the request time.
- Load Home and confirm it makes no list or export request. Follow each of the four cards
  and open Help to confirm the tour matches the destination.
- From Search Cohorts, use **Export Table** with visible results in both basic and advanced
  mode. Compare cohort names, acronyms and enrollment totals to the page.
- Monitor the old route and review any integration reports before dropping the 410 response.

### T-4.8 Export errors and retries [Public] [Deploy]

After deploying [P-38](existing-problems.md#p-38-active-export-query-failures), check
**Export Table** in basic and advanced Search Cohorts, Enrollment Counts, Cancer Counts
and Biospecimen Counts. Use a filter with visible results on each page.

1. In the test browser, block only the corresponding `/api/export/` request and select
   **Export Table**. Expect “Unable to export the table. Please try again.” and no file.
   Leave the shared database and network configuration unchanged.
2. Unblock the request. Check that the current filters, results and page are intact.
   Select **Export Table** again. Check for exactly one workbook and compare the
   criteria and data with the results. Search exports should include all matching pages.
3. Use the [server tests](../../server/test/comparisons-exports.test.js) for simulated
   connection and SQL failures, including HTTP and JSON status 500. Browser request
   blocking exercises the client only.

## T-5. Deployment

### T-5.1 Docker build [Deploy]
- **P-34 and P-33 rebuild.** The frontend, backend and importer rebuilt with `--pull --no-cache`.
  The importer installed the procedures and views on disposable MySQL 8. Both Apache prefixes
  passed the selected-ID comparison. See the [container checks](dev-review.md#docker-follow-up)
  and repeat the [empty-selection check](existing-problems.md#p-35-empty-comparison-request) after refreshing the procedures.
- **December 23 dependency rerun passed.** All three images rebuilt without cached layers and started after Docker Desktop restarted. The importer passed success and failure checks against disposable MariaDB 11.8.10. The subsequent P-1 and P-32 builds passed 23 backend tests, 154 Chromium checks, 308 Firefox and WebKit checks, and the separate MySQL 8 suite. See [verification details](dev-review.md#dependency-status).
- **Dev follow-up.** The frontend image built off VPN with `npm ci --allow-remote=root`.
  The local Apache image passed the enrollment workbook download check using fixtures at both widths.
  Live exports also completed over VPN. The cancer workbook contained 212 zeroes for absent values and all three headers showed an undefined environment. See the [live results](dev-review.md#live-verification-with-the-vpn-connected).
- **Check:**
  - With the **VPN off**: `docker build -f docker/frontend.dockerfile .` from the repo root. `npm ci`
    must fetch `xlsx` from `cdn.sheetjs.com`.
  - Then, with the **VPN on**, run the image against the backend and do one Excel export.
- **Compare:** the current dev image builds.

### T-5.2 `/cedcd` behind the real Apache proxy (dev or QA tier) [Deploy] [Login CA]
- **Local result.** The rebuilt Apache image served the enrollment and questionnaire deep links and their assets. With `APP_PATH=/cedcd`, `/cedcd/api/ping` returned JSON and protected lookup returned 401 through the actual API router. Repeat on the deployed React 19 tier with a registered login callback.
- **Check:**
  - The assets load under `/cedcd`.
  - Deep links and a refresh on a deep link.
  - The login redirects (`target=_self` links) come back to `/cedcd`.
  - Repeat T-1.1, T-1.3 and T-2.3's View on the tier.
- **Compare:** the current tier running React 16.

### T-5.3 Adobe Analytics [Deploy]
- **Check:** `_satellite` loads on the deployed tier and page views are recorded. When it's blocked,
  `pageBottom()` throws (pre-existing, P-20).
- **Compare:** production.

---

**Count:** 34 items (T-1: 12, T-2: 7, T-3: 4, T-4: 8, T-5: 3).

**Automated suites to rerun after a fix**
- In `client/`, run `npm test` (189 Vitest tests) and `npm run build`. Use `npm test -- --maxWorkers=2` under load.
- Run `npm run test:visual -- --update-snapshots=none` for Chromium.
- Run `npm run test:visual -- --config=playwright.compat.config.js --workers=4` for Firefox and WebKit interactions.
- In `server/`, run `npm test` (33 Node tests).
- With Docker running and dependencies installed in `database/` and `server/`, run `npm run test:mysql` in `server/` for 23 isolated scenarios plus the suite wrapper.
