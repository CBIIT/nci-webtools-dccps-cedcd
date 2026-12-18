# React 19 upgrade: state after the upgrade

The client was upgraded from React 16 to React 19 in 17 steps (0–16), one commit per step, all prefixed
`client:`. This page describes the result: versions, how to test, how the styles and routing are set up,
the decisions that were made, and what still needs a person to check.

## Versions

Runtime dependencies (`package.json`):

| Package | Version | Notes |
| --- | --- | --- |
| `react`, `react-dom` | ^19.3.1 | `createRoot` with root error handlers (`src/reportError.js`). StrictMode is on in the browser. |
| `react-router-dom` | ^7.18.8 | Data router (`createBrowserRouter`), see [Routing](#routing-and-the-cedcd-basename). |
| `react-redux` | ^9.3.1 | Hooks in most components. `connect` remains in EditCohort, ManageCohort and AddNewCohort. |
| `@reduxjs/toolkit`, `redux` | ^2.16.0, ^5.0.1 | `configureStore` with thunk. The immutable and serializable checks are off (see [Known open items](#known-open-items)). |
| `bootstrap`, `react-bootstrap` | ^5.3.9, ^2.10.10 | Styled to look like Bootstrap 4, see [Styles](#styles-bootstrap-5-with-the-bootstrap-4-look). |
| `react-datepicker`, `date-fns` | ^9.1.0, ^4.4.0 | date-fns replaced `moment` and `react-moment`. |
| `react-select` | ^5.10.2 | Wrapped by `src/components/controls/Select.jsx`. |
| `react-tooltip` | ^6.0.14 | Wrapped by `src/components/Tooltip/Tooltip.jsx`. |
| `react-joyride` | ^3.2.0 | Help tours, replaced `react-user-tour`. |
| `file-saver` | ^2.0.5 | Excel downloads. |
| `xlsx` | 0.20.3 | Installed from the SheetJS CDN tarball (`cdn.sheetjs.com`), not npm. |
| `lodash` | ^4.18.1 | Also pinned through `overrides`. |
| `sass` | ^1.57.1 (1.100.0 installed) | Stays on 1.x, see [Sass](#sass). |

Dev dependencies: `vite` ^8.4.4, `@vitejs/plugin-react` ^6.3.1, `vitest` ^5.1.2, `jsdom` ^31.3.0,
`@testing-library/react` ^16.3.3, `@testing-library/dom` ^10.4.2, `@testing-library/jest-dom` ^8.0.0 and
`@playwright/test` ^1.66.0. Node.js 22.12 or later is required.

Removed during the upgrade: `moment`, `react-moment`, `query-string` (now `URLSearchParams`),
`react-user-tour`, `@material-ui/core`, `@material-ui/lab` (the snackbar is now
`src/components/Snackbar`), `prop-types`, and the `babel-polyfill` CDN script in `index.html`.
`prop-types` is still installed as a dependency of react-bootstrap and react-select, but the app no
longer imports it.

`npm audit --omit=dev` reports **0 vulnerabilities**. Step 16 updated `immutable`, a dependency of `sass`,
from 5.1.6 to 5.2.1, within the range sass allows.

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Vitest unit and integration tests (jsdom), about 130 tests. |
| `npx vitest run --silent=false` | The same, with console output shown. |
| `npm run test:visual` | Playwright visual and navigation tests in Chromium. |

### Vitest

- Specs sit next to their components (`*.test.jsx` / `*.test.js`). Setup is in `src/setupTests.js`.
- `failOnConsoleError()` (`src/test/failOnConsoleError.js`), called at the top of a `describe` block, fails
  that block's tests if anything logs a `console.error`, such as a React warning.
- `src/test/mockFetch.js` mocks `fetch` with the fixtures in `src/test/fixtures/` (`api.js`, `admin.js`).
  Playwright uses the same fixtures.
- `src/test/renderApp.jsx`:
  - `renderApp(route)` bootstraps the store like `src/index.jsx` and renders the whole app. It also waits
    for the lazily loaded page (see [Code splitting](#code-splitting)).
  - `renderWithProviders(ui, { route, path })` renders a component inside the Redux provider and a memory
    data router, so `useParams` and `useBlocker` work. It returns the `router` for `router.navigate()`.
  - `renderAtUrl(ui, { url })` uses a browser router at a real jsdom URL, to test the `/cedcd` basename.
- StrictMode is on in the browser (`src/index.jsx`) and off in Vitest.
- CSS isn't processed in Vitest (`css: false`).

### Playwright

- Config: `playwright.config.js`. It starts the Vite dev server on port 3100 and runs two projects:
  `desktop` (1280×800) and `narrow` (770×1000), with timezone America/New_York. A screenshot may differ
  by 1% of its pixels (`maxDiffPixelRatio: 0.01`).
- `tests/visual/apiRoutes.js` (`mockBackend`) answers every `/api` request from the shared fixtures, so no
  backend, VPN or login is needed.
- `tests/visual/fixtures.js` fails a test on any console error or uncaught page error.
- Specs: `pages`, `navigation`, `questionnaire`, `select`, `tooltip` and `tour`.
- Baselines are in `tests/visual/__screenshots__/` and are platform specific (`*-darwin.png`). Font
  Awesome and Google Fonts are blocked, so icons and web fonts don't appear in them.
- After an intended change, update a baseline with
  `npx playwright test <spec> --project=<desktop|narrow> --update-snapshots` and review the image.

## Styles: Bootstrap 5 with the Bootstrap 4 look

The app uses Bootstrap 5.3 and react-bootstrap 2, but keeps the look it had with Bootstrap 4, plus an
older Bootstrap 3 stylesheet that many pages depend on.

- `src/index.scss` imports, in this order:
  1. `src/styles/bootstrap.scss`: a modular Bootstrap 5.3 build (only the parts the app uses).
  2. `src/styles/_bootstrap4-compat.scss`: Bootstrap 4 rules that Bootstrap 5 dropped or changed.
  3. `public/assets/css/bootstrap-v3.css`: the legacy Bootstrap 3 sheet.
  4. `src/styles/typography.scss`.
- `_bootstrap-variables.scss` sets the Bootstrap 4 palette and sizes.
- `_bootstrap-grid.scss`, `_bootstrap-tables.scss` and `_bootstrap-form-check.scss` are ports of the
  Bootstrap 4.6 grid, tables and form checks.
- The Bootstrap 3 sheet has `.show` and `.hide` rules with `!important`, which can fight Bootstrap 5
  components that toggle `.show`.
- react-select (Emotion) and react-tooltip inject their styles at runtime. To override them, use a
  selector with at least two classes.
- Use `.anchor-button` (a `<button>` styled as a link) for link-like actions that have no URL.
- The CSS bundle is about 79 kB larger than with Bootstrap 4. Pruning unused Bootstrap parts is optional.

### Sass

`vite.config.mjs` sets `quietDeps: true` and silences three deprecations: `import`, `global-builtin` and
`if-function`.

- `quietDeps` hides the deprecation warnings from Bootstrap 5.3's own SCSS, which still uses `@import`,
  global color functions and so on.
- Our own `src/index.scss` and the Bootstrap 4 ports in `src/styles/` still use `@import`, global
  built-in functions (`map-keys`, `percentage`, …) and the old `if()` syntax, so those three are silenced.
  Step 16 removed `color-functions` and `slash-div` from the list because no warning needs them; the
  built CSS is unchanged.
- **Sass 2 isn't used.** Sass 2.0 removes the global color functions (`red()`, `green()`, `blue()`,
  `opacity()`, …) that Bootstrap 5.3's `_functions.scss` calls, and Vite 8's peer range is
  `sass ^1.70.0`. Stay on Sass 1.x until Bootstrap and Vite support Sass 2, then migrate `src/styles` to
  `@use`.

## Routing and the `/cedcd` basename

- The router is created once, in `src/index.jsx` (`createAppRouter()` in
  `src/components/RoutedApp/RoutedApp.jsx`). It's a data router (`createBrowserRouter`) because
  `useBlocker` needs one. It has a single splat route; `MainContent.jsx` renders the page routes with
  `<Routes>`.
- The app is served at `/` locally and at `/cedcd` on the servers behind the Apache proxy.
  `src/basename.js`:
  - `getBasename()` returns `/cedcd` only when the current path is `/cedcd` or starts with `/cedcd/`,
    and `""` otherwise.
  - `withBasename(path)` adds the prefix for full-page navigation (`location.assign`, plain `href`s).
- In-app links (`<Link>`, `navigate()`) must use absolute paths such as `/admin/managecohort`; the router
  adds the basename.
- `RouteError` (`src/components/RoutedApp/RouteError.jsx`) is the route `errorElement`. It shows "Something
  Went Wrong" with a link that reloads the home page. Errors are logged by the root error handlers in
  `src/reportError.js`.

### Leave-page prompt

`src/components/RoutedApp/LeavePagePrompt.jsx` uses `useBlocker`; `QuestionnaireHeader` renders it.

- It asks for confirmation on any in-app navigation away from `/cohort/questionnaire/<id>`, including
  browser Back and Forward. Moving between questionnaire ids (for example when saving a published cohort
  creates a draft with a new id) isn't blocked.
- It prompts even when nothing has changed, as it did before the upgrade. Prompting only when there are
  unsaved changes would be a product decision.
- Read-only (review) mode never prompts.
- The browser's `beforeunload` prompt (reload, closing the tab, leaving the site) is active only when the
  form has unsaved changes and isn't read-only.

## Code splitting

Step 16 added route-level code splitting:

- `src/components/MainContent/MainContent.jsx` loads the pages with `React.lazy` inside one
  `<Suspense fallback={null}>`. Unauthorized and ResourceNotFound stay in the main bundle. React Router
  runs navigations in a transition, so the old page stays on screen while the next page's chunk loads.
- `NavBar.jsx` loads the help tour (`TourBox`, react-joyride) lazily. The ⓘ icon shows while it loads.
- **Page CSS stays in the main bundle.** Many page stylesheets contain global rules that other pages rely
  on, so `src/components/MainContent/pageStyles.js` imports them all, in the order they loaded before
  the split. `pageStyles.test.js` fails if a lazy page imports a stylesheet the list misses; add it there,
  in import order.
- If a chunk fails to load (for example in a tab opened before a redeploy, whose old hashed files are
  gone), the route shows `RouteError`. Its home link does a full reload, which picks up the new build.

Build sizes (`npm run build`, minified, before → after):

| Chunk | Before | After |
| --- | --- | --- |
| Main JS (`index-*.js`) | 1,738.95 kB (gzip 463.28) | 461.72 kB (gzip 134.72) |
| Main CSS (`index-*.css`) | 390.89 kB (gzip 60.82) | 390.89 kB (gzip 60.82), unchanged |
| Questionnaire | — | 429.09 kB (gzip 78.87) |
| Workbook (xlsx, Excel exports) | — | 330.44 kB (gzip 108.15) |
| Select (react-select) | — | 80.36 kB (gzip 27.94) |
| lodash | — | 69.70 kB (gzip 25.09) |
| TourBox (react-joyride) | — | 61.40 kB (gzip 19.91) |
| Other page and shared chunks | — | each under 55 kB |

The "chunks larger than 500 kB" warning is gone.

## Manual QA still outstanding

No step could be checked against live data or a signed-in session: the backend and the database need the
NIH VPN, and sign-in needs an NIH login. The automated tests use fixtures. Before release, check the
following in a real browser against the live backend, along with the smoke list in the upgrade plan
(section 6).

**Public pages (live data)**

- The browser console on every public page in development mode: no errors or warnings. Especially the
  select → compare → back flow.
- Home and all nav links; Search Cohorts (filters, paging, sorting, selecting, comparison view with all 7
  tabs); cohort profile from list links, comparison headers, the count tables, a direct URL and a missing
  or invalid `id`; Enrollment, Cancer and Biospecimen (filter, export, clear); Contact form validation and
  submit; an unknown URL and `/unauthorized`.
- Dates: the cohort profile Last Updated and the `/select` publish dates against the database, including a
  record whose time falls in the US evening (the server converts DATETIMEs with its own timezone).

**Excel exports**

- Every export: comparison view (all 7 tabs, `compare_<Tab>_<yyyyMMdd>.xlsx`), cohort select, enrollment,
  cancer and biospecimen.
- Open each file in Excel and LibreOffice: no repair prompt, the right filename, "Export Date:" as a short
  date, numbers stored as numbers.
- Downloads in Safari and Firefox (file-saver 2 changed its fallbacks).

**Help tours and tooltips**

- Every help tour (Search Cohorts, Enrollment, Cancer, Biospecimen) on live data, desktop and narrow:
  scrolling, spotlight and placement. Keyboard (Tab stays in the tooltip, Escape closes, Enter and Space)
  and the screen-reader announcement. Whether the dimmed Contact Us tab and floating submit button during
  a tour are acceptable.
- Comparison view ⓘ tooltips in all 7 tabs: hover and keyboard focus, wrapping of long titles, tracking
  while the table scrolls, the screen-reader announcement, and that clicking ⓘ in a row header still
  toggles the section.
- Tooltips in right and left placements (the visual tests cover only top); error tooltips hide on blur.

**Signed-in pages (SystemAdmin and CohortAdmin)**

- Header and nav user state, role-gated pages, and the signed-out state.
- Questionnaire sections A–G: load, every input group, radio (including re-clicking), checkbox and table
  grid (C, D, E, G), the narrow-width section selector, Save and Save & Continue in every section, the
  section status icons, Submit for Review. Watch the console for Redux `Selector … returned` warnings.
- Saving a published cohort creates a draft and moves to the new id with one Back entry and no
  access-denied flash.
- Investigators and persons: add, remove, the Enter key in investigator fields, `beforeunload` after an
  edit.
- The leave-page prompt on nav tabs, browser Back and Forward, and the header "Back to Manage Cohorts"
  link.
- Date pickers B.2 (most recent enrollment date) and D.2 (confirmed cancer date): pick, clear and type;
  save, reload and check the stored value in a timezone far from UTC; the required-date reminder tooltip;
  the popper inside scrolling panels and at narrow widths; keyboard and screen-reader labels.
- File uploads in sections A and G: FileModal, delete links and the upload spinner, against the real API.
- Snackbar toasts (save success and failure, Submit for Review, admin saves): bottom center above any
  modal, auto-hide after about 4 s, close with the X, the keyboard and a click elsewhere, screen-reader
  announcement.
- Session-timeout modal: countdown, extend and log out against a real server session.

**Admin pages**

- Manage Cohort: list paging and sorting, the "Clear" button, sortable headers, Review (sets "in review"
  with the right user) and View (`location.assign` with the `/cedcd` prefix).
- Add New Cohort and Edit Cohort: pick, remove and clear owners; the server accepts `cohortOwners: []`;
  owner emails; the saved `createBy`; success and failure popups (including the `.modal-header .close`
  button position).
- Manage User and Edit User (`/admin/edituser/:id`): search and filters; add, remove and clear cohorts;
  the server accepts `cohort_list: []`.
- Cohort activity log and its pagination; view-cohort review mode, approve and reject with the comment
  modal.
- Questionnaire SelectCohort picker → questionnaire.

**Accessibility and look**

- Hover and focus of the buttons that replaced links (pager, sort headers, Clear All, export, back, the
  contact flag, comparison tabs) and of `.anchor-button`s; keyboard Tab, Enter and Space on them;
  screen-reader names of the sort headers.
- Focus rings and contrast on buttons and form controls (Bootstrap 5 computes the focus shadow
  differently).
- react-select: keyboard, the screen-reader guidance and "Remove X" labels, the "Cohort Owner(s)" label,
  and the darker placeholder on all selects.

**Browsers, widths and deployment**

- Chrome, Firefox and Safari (the visual tests run Chromium only), including narrow mobile widths.
- The `/cedcd` deployment behind the real Apache proxy, including the login redirects (`target=_self`
  links).
- `docker build -f docker/frontend.dockerfile .` with the **VPN off**, to confirm `npm ci` can fetch the
  `xlsx` tarball from `cdn.sheetjs.com`; then an Excel export from the built image with the VPN on.
- Adobe Analytics (`_satellite`) loads.
- Code splitting: page loads and navigation on a throttled network, and a tab left open across a
  redeploy (navigating should show `RouteError`, and its home link should recover).

## Known open items

- **Four missing visual baselines.** The "date picker open" tests for sections B and D, desktop and
  narrow, have no committed baseline, so they fail on a clean checkout. Generate and review them with
  `npx playwright test -g "date picker open" --update-snapshots`.
- **Old narrow select baseline.** `tests/visual/__screenshots__/select.spec.js/select-cohort-narrow-darwin.png`
  is still the react-select 3 render; it passes within the 1% tolerance. Refresh it with
  `npx playwright test tests/visual/select.spec.js --project=narrow --update-snapshots=all`.
- **Screenshot noise at zero tolerance.** With `maxDiffPixels: 0`, the search and enrollment tour shots
  (desktop and narrow), the narrow cohort-picker menu and the desktop side-header tooltip (35 pixels of
  text antialiasing) differ slightly from their baselines. They pass at the default 1%.
- **EditCohort `notes` can be null.** A NULL from the database gives a React warning about a `null`
  textarea value. It isn't changed to `""` because saving would then turn NULL into an empty string.
- **Redux development checks are off.** `cohortReducer` mutates `sectionAStatus`, so RTK's
  `immutableCheck` and `serializableCheck` stay disabled in `src/index.jsx` and `src/test/renderApp.jsx`.
  Make the reducer immutable before turning them on.
- **react-redux.** The deprecated `batch` wrappers were removed in step 16 (React 18 and later batch all
  updates). EditCohort, ManageCohort and AddNewCohort still use `connect`, which react-redux 9 supports;
  converting them to hooks is optional.
- Other small issues found during the upgrade and left as they were:
  - `cohortActions.cohort_id` is dead code with a bug.
  - In CancerInfoForm, the `"Invalid Date"` check is always true.
  - `collapsable-panels` sets a timeout that can run after unmount.
  - SessionModal can reopen within the same second.
  - A test-only react-bootstrap Overlay `act` warning remains.
  - Duplicate element ids: ContactBox `cu_*` and the mobile header `sectionF`.
  - The cohort list on Home is dead code.
  - The server still uses `moment` (out of scope for the client upgrade).
  - Some visual specs still register their own `pageerror` handler, which `fixtures.js` now covers.
- Class components were kept; converting them isn't needed for React 19.
