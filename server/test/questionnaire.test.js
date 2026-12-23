import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import questionnaire from "../routes/questionnaire.js";
import { withTransaction } from "../components/mysql.js";

const count = { cancer_id: 1, race_id: 7, ethnicity_id: 3, gender_id: 1, case_type_id: 1, cancer_counts: 0 };
const payload = {
  info: { ci_confirmed_cancer_date: null, ci_confirmed_cancer_year: null },
  counts: [count],
  status: "incomplete",
};
const draft = { success: 1, duplicated_cohort_id: 95, status: "draft" };
const sections = [{ page_code: "D", status: "incomplete" }];

async function setup(t, query, role = "CohortAdmin") {
  const app = express();
  app.locals.logger = { error() {} };
  app.locals.mysql = { query };
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 42, role, cohorts: [{ id: 105 }] };
    next();
  });
  app.use(questionnaire);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  return async (body = payload, path = "update_cancer_section/105") => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
}

test("Section D saves the entire edit in one call using the session actor", async (t) => {
  const calls = [];
  const post = await setup(t, async (sql, params) => {
    calls.push([sql, params]);
    return [[draft], sections];
  });
  const result = await post();
  assert.deepEqual(calls, [["CALL update_cancer_section(?, ?, ?)", ["105", 42, JSON.stringify(payload)]]]);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { duplicated_cohort_id: 95, status: "draft", sectionStatusList: sections });
});

test("Section D rejects rollback packets, stale metadata and SQL errors", async (t) => {
  let result;
  const post = await setup(t, async () => {
    if (!result) throw new Error("database unavailable");
    return result;
  });
  for (result of [
    null,
    [],
    [{ affectedRows: 0 }],
    [[{ ...draft, success: 0 }], sections],
    [[draft], []],
    [[draft], [{ page_code: "D", status: "complete" }]],
    [[{ ...draft, duplicated_cohort_id: null }], sections],
  ]) {
    const response = await post();
    assert.equal(response.status, 500);
    assert.equal(response.body.status, 500);
  }
});

test("incomplete or ambiguous requests and retired split writes never reach MySQL", async (t) => {
  let calls = 0;
  const post = await setup(t, () => calls++);
  for (const fields of [
    { info: {} },
    { status: "new" },
    { counts: null },
    { counts: [count, count] },
    { counts: [{ ...count, cancer_counts: -1 }] },
    { counts: [{ ...count, case_type_id: null }] },
  ]) {
    assert.equal((await post({ ...payload, ...fields })).status, 400);
  }
  for (const path of ["update_cancer_info/105", "update_cancer_count/105"]) {
    assert.equal((await post([], path)).status, 409);
  }
  assert.equal(calls, 0);
});

test("a cohort owner cannot decide a review or use the status route to publish", async (t) => {
  const post = await setup(t, () => assert.fail("must not execute SQL"));
  assert.equal((await post({}, "approve/105")).status, 401);
  assert.equal((await post({}, "reject/105")).status, 401);
  assert.equal((await post({}, "reset_cohort_status/105/published")).status, 403);
});

for (const failure of [null, "begin", "write", "commit", "rollback"]) {
  test(`transaction connection lifecycle on ${failure ?? "success"}`, async () => {
    const calls = [];
    const operation = (name) => (done) => {
      calls.push(name);
      done(failure === name ? new Error(name) : null);
    };
    const connection = {
      beginTransaction: operation("begin"),
      commit: operation("commit"),
      rollback: operation("rollback"),
      query() {},
      release: () => calls.push("release"),
      destroy: () => calls.push("destroy"),
    };
    const mysql = { connection: { getConnection: (done) => done(null, connection) } };
    const transaction = withTransaction(mysql, async () => {
      calls.push("write");
      if (failure === "write" || failure === "rollback") throw new Error("write");
      return "saved";
    });
    if (failure) await assert.rejects(transaction);
    else assert.equal(await transaction, "saved");
    const expected = ["begin"];
    if (failure !== "begin") expected.push("write");
    if (!failure || failure === "commit") expected.push("commit");
    if (failure) expected.push("rollback");
    expected.push(failure === "rollback" ? "destroy" : "release");
    assert.deepEqual(calls, expected);
  });
}
