# React 19 client guide

This guide covers the React 19 dependencies, test setup, styles, routing and code splitting.
See the [release checklist](../../docs/react-19-upgrade/dev-review.md#remaining-release-work)
for deployment requirements and open verification work.

## Versions

Runtime dependencies (`package.json`):

| Package | Version | Notes |
| --- | --- | --- |
| `react`, `react-dom` | ^19.3.1 | `createRoot` with root error handlers (`src/reportError.js`). StrictMode is on in the browser. |
| `react-router-dom` | ^7.18.8 | Data router (`createBrowserRouter`), see [Routing](#routing-and-the-cedcd-basename). |
| `react-redux` | ^9.3.1 | Hooks in most components. `connect` remains in EditCohort, ManageCohort and AddNewCohort. |
| `@reduxjs/toolkit`, `redux` | ^2.16.0, ^5.0.1 | `configureStore` with thunk. The immutable and serializable checks are off (see [Redux checks](#manual-qa-and-maintenance)). |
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

The [dependency review](../../docs/react-19-upgrade/dev-review.md#dependency-status) records the client,
server and importer audit results separately. The upgrade updated `immutable`, a dependency of `sass`,
from 5.1.6 to 5.2.1, within the range sass allows.

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Vitest unit and integration tests (jsdom), 167 passing in the dev review. |
| `npx vitest run --silent=false` | The same, with console output shown. |
| `npm run test:visual` | Playwright visual and navigation tests in Chromium. |
| `npm run test:visual -- --config=playwright.compat.config.js --workers=4` | Firefox and WebKit interactions at both widths, with screenshot comparisons disabled. Install with `npx playwright install firefox webkit`. |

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
- `tests/visual/fixtures.js` fails on unexpected console and page errors. Firefox reports CORS and
  integrity errors for the Font Awesome script when the test blocks it. The fixture checks that the
  mock actually aborted that URL before ignoring those two messages.
- The original specs cover pages, navigation, the questionnaire, selects, tooltips and tours.
  The [dev review](../../docs/react-19-upgrade/dev-review.md) adds draft saves, save feedback, profile
  entry, questionnaire access, review notification and enrollment workbook download checks.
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

[useSectionChanges](../src/components/Questionnaire/useSectionChanges.js) compares the active
section with its most recently loaded or successfully saved answers. The warning clears after
a successful save or when all edits are reverted. A failed save retains the previous baseline.

- [LeavePagePrompt](../src/components/RoutedApp/LeavePagePrompt.jsx) uses `useBlocker` for route
  changes, including browser history and switching cohorts. The section selector and Previous
  and Next buttons use the same warning state inside the questionnaire.
- Save & Continue and draft creation clear the flag before navigating. Read-only pages never prompt.
- A browser `beforeunload` listener covers reloads, tab closes and external links while edits remain.

## Code splitting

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

## Manual QA and maintenance

Use the [manual test checklist](../../docs/react-19-upgrade/remaining-testing.md) for live data,
signed-in workflows, accessibility and deployment checks. The [issue tracker](../../docs/react-19-upgrade/existing-problems.md)
records known limitations and intended UI changes (P-31).

The Redux development checks remain disabled in `src/index.jsx` and `src/test/renderApp.jsx`.
Questionnaire saves now copy status and user ID into the request payload. Check nested state
mutations and date serialization before enabling `immutableCheck` and `serializableCheck`.
