// The app can be served from the site root or under /cedcd. The router basename is decided once,
// from the URL the app was loaded with; routes and links are written without the prefix.
export function getBasename(pathname = window.location.pathname) {
  return /^\/cedcd(\/|$)/.test(pathname) ? "/cedcd" : "";
}

// For full page loads (window.location.assign) that must keep the /cedcd prefix.
export function withBasename(path) {
  return getBasename() + path;
}

export function attachmentUrl(filename) {
  return withBasename(`/api/download/${encodeURIComponent(filename)}`);
}
