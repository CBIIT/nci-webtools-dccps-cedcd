# CEDCD Client

React client for CEDCD, built with [Vite](https://vite.dev). Requires Node.js 22.12 or later.

## Scripts

| Command | Description |
| --- | --- |
| `npm start` / `npm run dev` | Start the Vite dev server on http://localhost:3000. Requests to `/api` are proxied to the API server at http://localhost:8221. |
| `npm run build` | Build the production bundle into `build/`. |
| `npm run preview` | Serve the production build locally on port 3000, with the same `/api` proxy. |
| `npm test` | Run the unit tests once with Vitest. |
| `npm run test:watch` | Run Vitest in watch mode. |

## Notes

- Files that contain JSX must use the `.jsx` extension.
- Static assets in `public/` are served from the site root, for example `/assets/img/...`.
- Environment variables exposed to the client must be prefixed with `VITE_` and read with `import.meta.env`.

## Migration notes

- [Vite migration: QA findings and known bugs](../docs/vite-migration-bugs.md)
- [Vite migration: limitations from keeping React 16 and legacy packages](../docs/vite-migration-legacy-limitations.md)
