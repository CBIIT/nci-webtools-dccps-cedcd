import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";

process.env.LOG_LEVEL = "silent";
const { getConnectionPool } = await import("../components/mysql.js");
const { setValue } = await import("../components/cache.js");
const { default: config } = await import("../config/index.js");
const { default: cohort } = await import("../routes/cohort.js");
const { default: common } = await import("../routes/common.js");

async function api(t, query, connectionError = null) {
  const pool = getConnectionPool({});
  t.after(() => pool.end());
  t.mock.method(pool, "getConnection", (done) => {
    if (connectionError) return done(connectionError);
    done(null, { query, release() {} });
  });
  const app = express();
  app.use(express.json());
  app.use("/cohort", cohort);
  app.use("/", common);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  return async (path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, result.status);
    return result;
  };
}

test("all comparison tabs distinguish empty selections, invalid IDs, no matches and SQL failures", async (t) => {
  const calls = [];
  const post = await api(t, (sql, args, done) => {
    calls.push(args[1]);
    if (args[1] === "22") return done(new Error("private database error"));
    done(null, [[]]);
  });
  const empty = { status: 200, data: { cohorts: [], list: [] } };
  for (const tab of ["basicInfo", "baseline", "followup", "cancer", "mortality", "linkages", "specimen"]) {
    const path = "cohort/details/" + tab;
    for (const cohorts of [undefined, null, "", [], "  "]) {
      assert.deepEqual(await post(path, { cohorts }), empty);
    }
    for (const cohorts of [[1, null], ["3,4"], [0], [-1], [true], {}, "1,abc"]) {
      assert.equal((await post(path, { cohorts })).status, 400);
    }
    assert.deepEqual(calls, []);
    assert.deepEqual(await post(path, { cohorts: ["4", 5] }), empty);
    assert.deepEqual(await post(path, { cohorts: "4, 5" }), empty);
    const failed = await post(path, { cohorts: [22] });
    assert.equal(failed.status, 500);
    assert.doesNotMatch(JSON.stringify(failed), /private database error/);
    assert.deepEqual(calls.splice(0), ["4,5", "4,5", "22"]);
  }
});

function exportBody() {
  const fields = {
    gender: [1],
    age: [],
    race: [],
    ethnicity: [],
    type: [],
    state: [],
    cohort: [],
    data: [],
    cancer: [],
    specimen: [],
    booleanOperationBetweenField: ["AND"],
    booleanOperationWithInField: [],
  };
  return {
    filter: { ...fields, participant: fields, study: fields, collect: fields },
    advancedFilter: fields,
    paging: { page: 0 },
  };
}

test("the retired Home export returns 410 without calling MySQL", async (t) => {
  const query = t.mock.fn((sql, args, done) => done(null, [[]]));
  const post = await api(t, query);
  const legacy = { searchText: "Alpha", orderBy: { column: "cohort_name", order: "asc" }, paging: { page: 0 } };
  for (const body of [{}, legacy]) {
    const result = await post("export/home", body);
    assert.equal(result.status, 410);
    assert.match(result.message, /Search Cohorts/);
    assert.equal(result.data, undefined);
  }
  assert.equal(query.mock.callCount(), 0);
});

const exportRoutes = ["select", "advancedSelect", "enrollment", "cancer", "biospecimen"];

for (const route of exportRoutes) {
  test(`export/${route} distinguishes database failures from empty results`, async (t) => {
    setValue("lookup:gender", [{ id: 1, gender: "Female" }], -1);
    const path = "export/" + route;
    const error = new Error("private database error");
    const unavailable = await api(t, null, error);
    const failed = await unavailable(path, exportBody());
    assert.equal(failed.status, 500);
    assert.match(failed.message, /export/i);
    assert.doesNotMatch(JSON.stringify(failed), /private database error/);
    assert.equal(failed.data, undefined);

    const post = await api(t, (sql, args, done) => done(error));
    assert.deepEqual(await post(path, exportBody()), failed);
    const empty = await api(t, (sql, args, done) => done(null, [[]]));
    const { status, data } = await empty(path, exportBody());
    assert.equal(status, 200);
    const table = Object.keys(data.list).find((key) => key !== "Criteria");
    assert.deepEqual(data.list[table][route === "enrollment" ? "sections" : "rows"], []);
  });
}

test("active export routes use the configured tier and show Sex in criteria, even without counts", async (t) => {
  const originalTier = config.APP_TIER;
  t.after(() => {
    config.APP_TIER = originalTier;
  });
  setValue("lookup:gender", [{ id: 1, gender: "Female" }], -1);
  const post = await api(t, (sql, args, done) => done(null, [[]]));
  for (const tier of ["dev", "qa", "stage", "prod"]) {
    config.APP_TIER = tier;
    const hostname = tier === "prod" ? "cedcd.nci.nih.gov" : `cedcd-${tier}.nci.nih.gov`;
    for (const route of exportRoutes) {
      const { data } = await post("export/" + route, exportBody());
      const table = Object.keys(data.list).find((key) => key !== "Criteria");
      assert.equal(data.list[table].header[0][0], `Cohort Data Export Generated from the CEDCD Website (${hostname})`);
      const criteria = data.list.Criteria.header.flat().join(" ");
      assert.doesNotMatch(criteria, /gender/i);
      if (["select", "advancedSelect", "enrollment", "cancer"].includes(route)) assert.match(criteria, /\bSex\b/);
    }
  }
});

test("count exports retain lookup values and the cancer row key used by the workbook", async (t) => {
  setValue("lookup:gender", [{ id: 1, gender: "Female" }], -1);
  const row = {
    u_id: 1,
    gender_id: 1,
    gender: "Female",
    cohort_acronym: "EX",
    enrollment_counts: 10,
    cancer_counts: 4,
  };
  const post = await api(t, (sql, args, done) => done(null, [[row]]));
  for (const route of ["enrollment", "cancer"]) {
    const { data } = await post("export/" + route, exportBody());
    assert.deepEqual(data.list.Criteria.header.slice(0, 2), [["Sex:"], [" - Female"]]);
    if (route === "cancer") assert.equal(data.list.Cancer_Counts.rows[0].Gender, "Female");
  }
});
