import { resolveApi } from "../../src/test/fixtures/api";

// Serves /api/** from the shared fixtures and blocks third-party requests (CDN scripts, analytics,
// web fonts) so screenshots don't depend on the network or the database.
export async function mockBackend(page) {
  const unhandled = [];

  await page.route(
    (url) => !["localhost", "127.0.0.1"].includes(url.hostname),
    (route) => route.abort(),
  );

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    let body = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = request.postData();
    }
    const resolved = resolveApi(request.method(), request.url(), body);
    if (!resolved.found) unhandled.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.fulfill({
      status: resolved.found ? 200 : 404,
      contentType: "application/json",
      body: JSON.stringify(resolved.found ? resolved.body : { status: 404 }),
    });
  });

  return { unhandled };
}
