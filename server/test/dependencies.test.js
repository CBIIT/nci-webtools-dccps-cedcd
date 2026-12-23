import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { logoutOAuthToolkitSession } from "../service/auth/passportStrategies.js";

// The database module constructs its HTTP logger on import. Keep fixture traffic local.
process.env.LOG_LEVEL = "silent";
process.env.NO_PROXY = "127.0.0.1";
const { getConnectionPool } = await import("../components/mysql.js");
const { default: cohort } = await import("../routes/cohort.js");

async function listen(t, app) {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}`;
}

test("Advanced Search preserves filters, AND/OR choices and pagination", async (t) => {
  // Intercept only the database boundary. No connection to a live database is opened.
  const pool = getConnectionPool({});
  t.after(() => pool.end());
  const queries = [];
  const list = [{ id: 42, acronym: "EX" }];
  t.mock.method(pool, "getConnection", (done) => {
    done(null, {
      query(sql, args, callback) {
        queries.push(args);
        callback(null, [list, [{ total: 16 }]]);
      },
      release() {},
    });
  });
  const app = express();
  app.use(express.json());
  app.use("/api/cohort", cohort);
  const url = await listen(t, app);
  const within = Array(9).fill("OR");
  const advancedFilter = {
    gender: [1, 2],
    age: [],
    state: [],
    race: [],
    ethnicity: [],
    type: [],
    data: [3],
    specimen: [],
    cancer: [21],
    booleanOperationWithInField: within,
  };
  for (const advancedCondition of ["AND", "OR"]) {
    const res = await fetch(url + "/api/cohort/advancedSelect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        advancedFilter,
        advancedCondition,
        orderBy: { column: "cohort_name", order: "asc" },
        paging: { page: 2, pageSize: 15 },
      }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 200, data: { list, total: 16 } });
    assert.deepEqual(queries.shift(), [
      "select_advanced_cohort",
      "1,2",
      "",
      "",
      "",
      "",
      "",
      "3",
      "",
      "21",
      Array(8).fill(advancedCondition).join(","),
      within.join(","),
      "cohort_name",
      "asc",
      15,
      15,
    ]);
  }
});

test("OAuth toolkit logout preserves POST parameters across a local redirect", async (t) => {
  const app = express();
  app.post("/connect/session/logout", (req, res) => res.redirect(307, "/complete?" + req.originalUrl.split("?")[1]));
  app.post("/complete", (req, res) =>
    res.json({ params: req.query, authenticated: Boolean(req.headers.authorization) }),
  );
  const baseUrl = await listen(t, app);
  const tokenSet = { id_token: "test+value", id_token_type: "test" };
  const result = await logoutOAuthToolkitSession({ baseUrl, clientId: "example", clientSecret: "test", tokenSet });
  assert.deepEqual(result, { params: tokenSet, authenticated: true });
});
