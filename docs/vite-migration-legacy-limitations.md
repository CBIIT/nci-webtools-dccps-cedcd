# Vite migration: limitations from keeping React 16 and legacy packages

The client moved from Create React App (`react-scripts@3`) to Vite. Only the **build and test tooling** changed. Every runtime dependency stayed on its existing major version. This kept the migration low-risk and easy to review, but it leaves constraints in place. This document lists those constraints, explains why each exists, and points to the work needed to remove it.

**Current tooling:**
- Vite 8
- `@vitejs/plugin-react` 6
- Vitest 5 with jsdom
- Node.js 22.12 or later

**Current runtime (installed versions):**
- React and React DOM 16.14
- Material-UI v4
- React Router 5
- Redux 4 with React Redux 7 and Redux Toolkit 1.9
- React Bootstrap 1 with Bootstrap 4

---

## 1. React 16

| Limitation | Details |
|---|---|
| Legacy root API | `src/index.jsx` mounts the app with `ReactDOM.render`. React 18's `createRoot` features aren't available: concurrent rendering, automatic batching outside event handlers, `useTransition`/`useDeferredValue` and streaming. |
| Minimum version 16.14 | `@vitejs/plugin-react` compiles JSX with the automatic runtime (`react/jsx-runtime`), which first shipped in React 16.14. `package.json` still declares `"react": "^16.2.0"`, which allows older versions. The lockfile installs 16.14.0, so this works today. **Recommendation:** tighten the range to `^16.14.0` so a fresh resolution can't pick a version without `jsx-runtime`. |
| Fast Refresh is limited for class components | The codebase has 58 class components. Vite's React Fast Refresh preserves state only in function components, so editing a class component remounts it and loses its state during development. |
| Newer React libraries are blocked | Current majors of most React libraries require React 18 or later. See section 2. |

## 2. Pinned dependencies

Each of these packages is held on an old major version because the newer major needs React 18 or later, contains breaking API changes, or both.

| Package | Installed | Latest | Why it's held back | Upgrade cost |
|---|---|---|---|---|
| `@material-ui/core` / `@material-ui/lab` | 4.12.4 / 4.0.0-alpha.61 | v4 is end-of-life. It was replaced by `@mui/material` v5+ | v4 supports only React 16.8 and 17. MUI v5+ is a new package with a different styling engine (Emotion). | High: rename imports and rework styles across components |
| `react-router-dom` | 5.3.4 | 7.x | v6+ removes `Switch`, `withRouter`, `component=` routes and `history` props. | High: rewrite routing in `MainContent.jsx` and every component wrapped in `withRouter` |
| `react-redux` / `redux` / `@reduxjs/toolkit` | 7.2.9 / 4.2.1 / 1.9.7 | 9.x / 5.x / 2.x | react-redux 8+ requires React 18 for `useSyncExternalStore` without the shim. RTK 2 requires Redux 5. | Medium |
| `react-bootstrap` / `bootstrap` | 1.6.8 / 4.6.2 | 2.x / 5.x | react-bootstrap 2 targets Bootstrap 5, which renames many classes and utilities. The app also loads a Bootstrap 3 stylesheet (`public/assets/css/bootstrap-v3`). | High: visual regressions across every page |
| `react-datepicker` | 3.8.0 | 9.x | Newer versions require newer React and `date-fns` versions. | Medium |
| `react-select` | 3.2.0 | 5.x | Styling and API changes. | Medium |
| `react-tooltip` | 4.5.1 | 6.x | v5+ changed its API. v4 depends on a vulnerable `uuid` (moderate). | Medium |
| `react-moment` / `moment` | 0.7.9 / 2.30.1 | 2.x / 2.31 | `moment` is in maintenance mode, and it has a moderate path-traversal advisory that a patch release fixes. | Low to medium |
| `react-user-tour` | 3.0.0 | 3.0.0, unmaintained | No maintained version exists. See section 4. | Replace the library |
| `query-string` | 6.14.1 | 10.x | v7+ is ESM-only. v6 pulls in a vulnerable `decode-uri-component` (high; denial of service). | Low |
| `file-saver` | 1.3.8 | 2.0.5 | Not upgraded under the "no runtime upgrades" scope. | Low |
| `xlsx` (SheetJS) | 0.18.5 | 0.18.5 on npm | SheetJS no longer publishes to npm. The npm version has **high** advisories (prototype pollution, ReDoS) and no fix on npm. Fixed builds are only on SheetJS's own CDN. | Low to medium: switch the install source and retest every export |

`npm audit --omit=dev` currently reports 7 vulnerabilities (3 moderate, 4 high), all from the packages above plus a transitive `immutable`. Several fixes need breaking major upgrades. None of these vulnerabilities came from the migration.

## 3. Tests

| Limitation | Details |
|---|---|
| `@testing-library/react` stuck on v12 | v12 is the last version that supports React below 18 (its peer dependency is `react <18`). v13+ uses `createRoot` and needs React 18, so the newer `renderHook` and `act` behavior isn't available. |
| `react-user-tour` is mocked in tests | `src/setupTests.js` mocks `react-user-tour`. Its dependency `scroll-to` resolves only through the package's `"browser"` field, which Node and Vitest ignore, so the library can't load in jsdom. Help tours aren't covered by unit tests. |
| Minimal coverage | The only test is a smoke test (`App.test.jsx`) that renders `<App />` with a Redux store, a router and a stubbed `fetch`. Page behavior was checked by hand (see [vite-migration-bugs.md](vite-migration-bugs.md)). |

## 4. Runtime warnings that remain

These warnings appear in the browser console in development builds. They also appear in production's CRA build when it runs in development mode, so the migration didn't cause them. They are hidden in production builds.

| Warning | Source |
|---|---|
| `componentWillMount` / `componentWillReceiveProps` has been renamed | Third-party libraries: `react-select` 3 (and its `react-input-autosize`), `react-motion` (pulled in by `react-user-tour`) and `react-moment` 0.7. App code doesn't use these lifecycles. Newer React versions require the `UNSAFE_` prefix, and future versions remove these lifecycles. |
| Unknown event handler property `onTouchTap` | `react-user-tour`. `onTouchTap` came from the abandoned `react-tap-event-plugin`. |
| A future version of React will block `javascript:` URLs | 43 `href="javascript:void(0);"` links in app code. React 19 blocks these URLs. |
| Each child in a list should have a unique `key` prop | `Cancer` component. |
| Failed prop type: `children` is required in `Sheet`; `checked` without `onChange` | App code (`Sheet` is in `components/Workbook/Workbook.jsx`). |
| Can't perform a React state update on an unmounted component | App code: a fetch callback runs after the component unmounts. React 18 removed this warning, but the leak itself is real. |

The `javascript:` URLs, `react-select` 3 and `react-user-tour` (with `react-motion`) must be fixed before upgrading past React 18.

## 5. Build and styling

| Limitation | Details |
|---|---|
| Bootstrap 4 SCSS on modern Dart Sass | Bootstrap 4 uses `@import`, global built-in functions, `/` division and legacy color functions. These deprecations are silenced in `vite.config.mjs` with `quietDeps` and `silenceDeprecations: ["import", "global-builtin", "color-functions", "slash-div", "if-function"]`. `sass` stays on 1.x. Future major Dart Sass releases will remove these features, so check before upgrading. |
| No code splitting | Every route is imported statically, so the build produces one JS chunk of about 1.7 MB (about 455 KB gzipped) and Vite warns that a chunk is larger than 500 kB. `React.lazy` works in React 16.6 and later, so route-level splitting is possible without a React upgrade. It was out of scope for this migration. |
| Build warnings about unresolved `/assets/...` URLs | The CSS refers to images and fonts in `public/assets` by absolute path. Vite intentionally leaves these for the browser to resolve, and they work at runtime, but each one produces a build warning. |
| Browser support | CRA's `browserslist` was removed. Vite's default target is modern browsers that support native ES modules, and Internet Explorer isn't supported. `index.html` still loads `babel-polyfill` from a CDN, which modern browsers don't need. |
| No linting in the dev server | CRA ran `eslint-config-react-app` while developing. Vite doesn't include a linter, and none was added. |
| Node.js version | Vite 8 requires Node 20.19+ or 22.12+. `package.json` sets `"engines": { "node": ">=22.12.0" }`. The Docker image uses Node 24. |
| Environment variables | Only variables prefixed with `VITE_` are exposed to the client, through `import.meta.env`. `REACT_APP_*` no longer works. The `VITE_APP_VERSION` build argument is passed in but isn't read by any code yet. |

---

## Suggested upgrade order

Each step should be its own change, tested with the steps in [vite-migration-bugs.md](vite-migration-bugs.md#test-log).

1. **Low-risk fixes that don't need React 18:**
   - Tighten `react`/`react-dom` to `^16.14.0`.
   - Move `xlsx` to SheetJS's CDN build.
   - Upgrade `query-string` and `moment`.
   - Replace `javascript:void(0)` links with buttons or `onClick` handlers that call `preventDefault`.
   - Fix the missing keys, prop types and unmounted-update warnings.
   - Add ESLint.
   - Add route-level `React.lazy` code splitting.
2. **Replace `react-user-tour`** with a maintained tour library, or a small in-house component.
3. **Upgrade to React 17.** MUI v4 and react-redux 7 support it. Check for any remaining legacy lifecycle use in dependencies.
4. **Migrate to React Router 6 or 7.**
5. **Upgrade to React 18:**
   - Mount the app with `createRoot`.
   - Upgrade react-redux to 8 or 9 and RTK to 2.
   - Upgrade `@testing-library/react` to 13 or later.
   - Upgrade the date picker, select and tooltip libraries.
6. **Migrate MUI v4 to `@mui/material`** and **Bootstrap 4 to 5** with react-bootstrap 2. These are the largest visual changes, so do them last and compare screenshots before and after.
