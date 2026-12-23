# CEDCD Client

React 19 client for CEDCD, built with [Vite](https://vite.dev). Requires Node.js 22.12 or later.

See [docs/react-19-upgrade.md](docs/react-19-upgrade.md) for the package versions, the test setup, the
Bootstrap 4-look styles, routing under `/cedcd`, code splitting, and the manual QA still outstanding
after the React 16 → 19 upgrade.

## Scripts

| Command | Description |
| --- | --- |
| `npm start` / `npm run dev` | Start the Vite dev server on http://localhost:3000. Requests to `/api` are proxied to the API server at http://localhost:8221. |
| `npm run build` | Build the production bundle into `build/`. |
| `npm run preview` | Serve the production build locally on port 3000, with the same `/api` proxy. |
| `npm test` | Run the unit tests once with Vitest. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test:visual` | Run the Playwright visual and navigation tests (Chromium, desktop and narrow widths) against the Vite dev server on port 3100, with a mocked API. Run `npx playwright install chromium` once first. |

## Notes

- Files that contain JSX must use the `.jsx` extension.
- Static assets in `public/` are served from the site root, for example `/assets/img/...`.
- Environment variables exposed to the client must be prefixed with `VITE_` and read with `import.meta.env`.
- In-app links and `navigate()` calls use absolute paths (`/home`); the router adds the `/cedcd` basename
  when the app is served there. Use `withBasename()` from `src/basename.js` for full-page navigation.
- Pages are loaded lazily (`src/components/MainContent/MainContent.jsx`). A stylesheet imported by a page
  must also be listed in `src/components/MainContent/pageStyles.js`; a unit test checks this.
- The `xlsx` package is installed from `cdn.sheetjs.com`, so `npm ci` needs access to that host.

## React 19 release

See the [release checklist](../docs/react-19-upgrade/dev-review.md#remaining-release-work),
[known issues](../docs/react-19-upgrade/existing-problems.md) and
[manual QA guide](../docs/react-19-upgrade/remaining-testing.md).
