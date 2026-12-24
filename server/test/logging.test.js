import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("Winston emits one JSON line per event with Datadog context and no driver SQL", () => {
  const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import tracer from "dd-trace";
    import { createLogger } from "./service/logger.js";
    const logger = createLogger("cedcd");
    tracer.trace("test.request", () => {
      logger.info("example");
      logger.error(Object.assign(new Error("query failed"), { code: "ER_TEST", sql: "private-statement" }));
    });
  `], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
    env: {
      NODE_OPTIONS: "--import dd-trace/initialize.mjs",
      DD_SERVICE: "cedcd-backend",
      DD_ENV: "test",
      DD_VERSION: "fixture",
      DD_LOGS_INJECTION: "true",
      DD_TRACE_STARTUP_LOGS: "false",
      DD_INSTRUMENTATION_TELEMETRY_ENABLED: "false",
      DD_TRACE_AGENT_URL: "unix:///nonexistent/cedcd-test.sock",
    },
  });
  assert.doesNotMatch(output, /private-statement/);
  const lines = output.trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].message, "example");
  assert.equal(lines[1].code, "ER_TEST");
  assert.equal(lines[1].label, "cedcd");
  assert.equal(lines[0].dd.service, "cedcd-backend");
  assert.equal(lines[0].dd.env, "test");
  assert.equal(lines[0].dd.version, "fixture");
  assert.ok(lines[0].dd.trace_id && lines[0].dd.span_id);
  assert.deepEqual(lines[1].dd, lines[0].dd);
});
