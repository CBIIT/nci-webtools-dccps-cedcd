import { vi } from "vitest";
import { resolveApi, apiPath } from "./fixtures/api";

function parseBody(body) {
  if (typeof body !== "string") return body;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function jsonResponse(status, body) {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (name.toLowerCase() === "content-type" ? "application/json" : null) },
    json: async () => JSON.parse(text),
    text: async () => text,
  };
}

/**
 * Replaces global fetch with a stub that serves src/test/fixtures/api.js.
 * overrides: [[method, pathRegExp, (match, body, call) => responseJson | { __status, body }], ...]
 * checked before the shared fixtures. Unmatched requests get a 404 and are recorded in `unhandled`.
 */
export function mockFetch(overrides = []) {
  const calls = [];
  const unhandled = [];

  const fetchMock = vi.fn(async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    const method = (init.method || "GET").toUpperCase();
    const body = parseBody(init.body);
    const path = apiPath(url);
    const call = { method, url, path, body };
    calls.push(call);

    for (const [overrideMethod, pattern, handler] of overrides) {
      const match = overrideMethod.toUpperCase() === method && path.match(pattern);
      if (match) {
        const result = await handler(match, body, call);
        if (result && result.__status) return jsonResponse(result.__status, result.body);
        return jsonResponse(200, result);
      }
    }

    const resolved = resolveApi(method, url, body);
    if (resolved.found) return jsonResponse(200, resolved.body);

    unhandled.push(call);
    return jsonResponse(404, { status: 404, error: `No fixture for ${method} ${path}` });
  });

  vi.stubGlobal("fetch", fetchMock);
  return { fetch: fetchMock, calls, unhandled };
}
