import { resolveApi, apiPath } from "../../src/test/fixtures/api";

const blockedRequests = new WeakMap();

export function wasBlockedByMock(page, url) {
  return blockedRequests.get(page)?.has(url);
}

// Serves /api/** from the shared fixtures and blocks third-party requests (CDN scripts, analytics,
// web fonts) so screenshots don't depend on the network or the database.
// overrides use the mockFetch format, [method, path pattern, handler(match, body)], and are checked first.
export async function mockBackend(page, overrides = []) {
  const unhandled = [];
  const blocked = new Set();
  blockedRequests.set(page, blocked);

  await page.route(
    (url) => !["localhost", "127.0.0.1"].includes(url.hostname),
    (route) => {
      blocked.add(route.request().url());
      return route.abort();
    },
  );

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    let body = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = request.postData();
    }
    const path = apiPath(request.url());
    const override = overrides.find(([method, pattern]) => method === request.method() && pattern.test(path));
    const resolved = override
      ? { found: true, body: await override[2](path.match(override[1]), body) }
      : resolveApi(request.method(), request.url(), body);
    if (!resolved.found) unhandled.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.fulfill({
      status: resolved.found ? 200 : 404,
      contentType: "application/json",
      body: JSON.stringify(resolved.found ? resolved.body : { status: 404 }),
    });
  });

  return { unhandled };
}
