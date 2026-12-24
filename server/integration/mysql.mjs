// Run explicitly with npm run test:mysql. No application database settings are used.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import mysqlDriver from "mysql";

process.env.LOG_LEVEL = "silent";
const { getConnectionPool, upsert } = await import("../components/mysql.js");
const { default: questionnaire } = await import("../routes/questionnaire.js");
const { default: cohort } = await import("../routes/cohort.js");
const { default: common } = await import("../routes/common.js");
const { saveCohort } = await import("../service/models/cohort.js");

function docker(args, input) {
  return execFileSync("docker", args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"] }).trim();
}

async function database(t) {
  const password = randomBytes(24).toString("hex");
  const container = docker([
    "run",
    "--rm",
    "-d",
    "--tmpfs",
    "/var/lib/mysql",
    "-p",
    "127.0.0.1::3306",
    "-e",
    "MYSQL_RANDOM_ROOT_PASSWORD=yes",
    "-e",
    "MYSQL_DATABASE=cedcd",
    "-e",
    "MYSQL_USER=tester",
    "-e",
    `MYSQL_PASSWORD=${password}`,
    "mysql:8.0",
    "--skip-log-bin",
    "--default-authentication-plugin=mysql_native_password",
  ]);
  t.after(() => docker(["stop", container]));
  const port = Number(docker(["port", container, "3306/tcp"]).split(":").at(-1));
  assert.ok(Number.isInteger(port) && port > 0);
  const cli = ["exec", "-i", container, "sh", "-c", 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -h127.0.0.1 -utester cedcd'];
  for (let attempts = 0; ; attempts++) {
    try {
      docker(cli, "SELECT 1");
      break;
    } catch (error) {
      if (attempts >= 60) throw error;
      await delay(1000);
    }
  }
  docker(cli, readFileSync(new URL("../../database/Schema/cedcd_Tables.sql", import.meta.url)));
  // Exercise the importer with the same ESM preload used by ECS, without a live Agent.
  const importer = fileURLToPath(new URL("../../database/import.js", import.meta.url));
  const options = {
    cwd: new URL("../../database/", import.meta.url),
    encoding: "utf8",
    env: {
      NODE_OPTIONS: "--import dd-trace/initialize.mjs",
      DD_SERVICE: "cedcd-worker",
      DD_TRACE_DISABLED_PLUGINS: "mysql2",
      DD_TRACE_STARTUP_LOGS: "false",
      DD_INSTRUMENTATION_TELEMETRY_ENABLED: "false",
      DD_TRACE_AGENT_URL: "unix:///nonexistent/cedcd-test.sock",
      MYSQL_HOST: "127.0.0.1",
      MYSQL_PORT: String(port),
      MYSQL_USER: "tester",
      MYSQL_PASSWORD: password,
      MYSQL_DB: "cedcd",
    },
    stdio: "pipe",
  };
  await t.test("import failure exits nonzero, logs an error code and closes the connection", () => {
    assert.throws(() => execFileSync(process.execPath, [importer, "deploy_scripts/missing-fixture.sql"], options),
      (error) => {
        assert.equal(error.status, 1);
        assert.match(error.stdout, /Database error code: ENOENT/);
        assert.match(error.stdout, /Database connection closed/);
        assert.doesNotMatch(error.stdout, /completed successfully|127\.0\.0\.1/);
        return true;
      });
  });
  const progress = execFileSync(process.execPath, [importer], options);
  assert.match(progress, /Successfully executed: Schema\/cedcd_StoredProcedures\.sql/);
  assert.match(progress, /Successfully executed: Schema\/cedcd_Views\.sql/);
  assert.match(progress, /Database update completed successfully!/);
  const pool = getConnectionPool({
    host: "127.0.0.1",
    port,
    user: "tester",
    password,
    db: "cedcd",
    connectionLimit: 6,
  });
  t.after(() => promisify(pool.end).call(pool));
  function freshConnection() {
    return mysqlDriver.createConnection({ host: "127.0.0.1", port, user: "tester", password, database: "cedcd" });
  }
  return { connection: pool, query: promisify(pool.query).bind(pool), upsert, freshConnection };
}

const cancer = {
  info: { ci_confirmed_cancer_year: 2024, ci_confirmed_cancer_date: "2024-03-15", ci_ascertained_self_reporting: 1 },
  counts: [{ cancer_id: 1, gender_id: 1, race_id: 7, ethnicity_id: 3, case_type_id: 1, cancer_counts: 47 }],
  status: "incomplete",
};

test("isolated MySQL 8 questionnaire transactions", async (t) => {
  const mysql = await database(t);
  const { query } = mysql;
  let injectedFailures = 0;
  mysql.query = async (...args) => {
    try {
      return await query(...args);
    } catch (error) {
      if (error.sqlMessage === "test failure") injectedFailures++;
      else t.diagnostic(error.sqlMessage ?? error.message);
      throw error;
    }
  };
  const app = express();
  app.locals.mysql = mysql;
  app.locals.logger = { error() {} };
  app.use(express.json());
  app.use("/cohort", cohort);
  app.use(common);
  app.use((req, res, next) => {
    req.user = req.headers.owner ? { id: 900, role: "CohortAdmin" } : { id: 1, role: "SystemAdmin" };
    next();
  });
  app.use(questionnaire);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const post = async (path, body = {}, owner = false) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(owner && { owner: "yes" }) },
      body: JSON.stringify(body),
    });
    return { code: response.status, data: await response.json() };
  };
  const create = async (acronym, owners = [900]) => {
    const body = {
      cohortName: "Synthetic",
      cohortAcronym: acronym,
      cohortType: "Etiology",
      createBy: 1,
      cohortOwners: owners,
      outdated: false,
    };
    await query("CALL insert_new_cohort(?)", [JSON.stringify(body)]);
    return (await query("SELECT id FROM cohort WHERE acronym = ?", [acronym]))[0].id;
  };
  const dataTables = (await query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'"))
    .map((row) => Object.values(row)[0])
    .filter((table) => !table.startsWith("lu_"));
  async function snapshot() {
    const rows = {};
    for (const table of dataTables) {
      rows[table] = (await query("SELECT * FROM ??", [table])).map((row) => JSON.stringify(row)).sort();
    }
    return rows;
  }
  async function rollbackAt(event, operation, condition = "TRUE") {
    const before = await snapshot();
    const initialFailures = injectedFailures;
    await query(`CREATE TRIGGER fail_write BEFORE ${event} FOR EACH ROW
      BEGIN IF ${condition} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test failure'; END IF; END`);
    try {
      await operation();
      if (!event.includes("cohort_activity_log") && condition === "TRUE") {
        assert.equal(injectedFailures, initialFailures + 1, `failure trigger never reached for ${event}`);
      }
      const after = await snapshot();
      for (const table of dataTables) assert.deepEqual(after[table], before[table], `${event} changed ${table}`);
    } finally {
      await query("DROP TRIGGER fail_write");
    }
  }
  await query(
    "INSERT INTO user (id,first_name,last_name,access_level,email,active_status) VALUES (900,'QA','Owner','CohortAdmin','qa@example.invalid','Y')",
  );
  const source = await create("QA");
  const save = (id, owner = true) => post(`update_cancer_section/${id}`, cancer, owner);
  const failSave = async (id) => assert.equal((await save(id)).code, 500);

  await t.test("new cohort rolls back its initialized sections when owner assignment fails", async () => {
    await assert.rejects(create("BAD", [900, 999999]));
    assert.deepEqual(await query("SELECT id FROM cohort WHERE acronym = 'BAD'"), []);
  });
  await t.test("each failing Section D write rolls back all data on an existing cohort", async () => {
    for (const event of [
      "UPDATE ON cancer_info",
      "UPDATE ON cancer_count",
      "UPDATE ON cohort_edit_status",
      "INSERT ON cohort_activity_log",
      "UPDATE ON cohort",
    ]) {
      await rollbackAt(event, () => failSave(source));
    }
    assert.equal((await save(source)).code, 200);
    await rollbackAt("UPDATE ON cancer_count", async () => {
      const result = await post(`update_cancer_section/${source}`, {
        ...cancer,
        info: { ci_confirmed_cancer_year: null, ci_confirmed_cancer_date: null },
      });
      assert.equal(result.code, 500);
    });
  });
  await query("UPDATE cohort SET status='published',document_ver='8.1' WHERE id=?", [source]);
  await query("INSERT INTO person (cohort_id, category_id, name) VALUES (?,3,'PI'), (?,3,'PI')", [source, source]);
  await query("INSERT INTO cohort_document (cohort_id, attachment_type, category, filename) VALUES (?,1,0,'one.pdf')", [
    source,
  ]);
  await t.test("published save rolls back the entire draft, mappings and activity on failure", async () => {
    await rollbackAt("INSERT ON mortality", () => failSave(source));
    await rollbackAt("UPDATE ON cancer_count", () => failSave(source));
    await rollbackAt("UPDATE ON cohort_edit_status", () => failSave(source));
  });
  let draft;
  await t.test("concurrent saves and retries share one draft and one creation event", async () => {
    const results = await Promise.all([save(source), save(source, false)]);
    for (const result of results) assert.equal(result.code, 200);
    draft = results[0].data.data.duplicated_cohort_id;
    assert.notEqual(draft, source);
    assert.equal(results[1].data.data.duplicated_cohort_id, draft);
    assert.equal((await save(source)).data.data.duplicated_cohort_id, draft);
    assert.equal((await query("SELECT * FROM cohort WHERE acronym='QA' AND status='draft'")).length, 1);
    assert.equal((await query("SELECT * FROM cohort_activity_log WHERE cohort_id=?", [draft])).length, 1);
    assert.equal((await query("SELECT * FROM mapping_old_PI_Id_To_New WHERE cohort_id=?", [draft])).length, 2);
    assert.equal((await query("SELECT * FROM mapping_old_file_Id_To_New WHERE cohort_id=?", [draft])).length, 1);
    assert.equal(
      (await query("SELECT status FROM cohort_edit_status WHERE cohort_id=? AND page_code='D'", [draft]))[0].status,
      "incomplete",
    );
    assert.equal(
      (
        await query("SELECT DATE_FORMAT(ci_confirmed_cancer_date,'%Y-%m-%d') AS d FROM cancer_info WHERE cohort_id=?", [
          draft,
        ])
      )[0].d,
      "2024-03-15",
    );
    assert.equal((await query("SELECT MAX(cancer_counts) AS n FROM cancer_count WHERE cohort_id=?", [draft]))[0].n, 47);
  });
  if (!draft) return;
  const grid = {};
  for (const row of await query("SELECT * FROM enrollment_count WHERE cohort_id=?", [draft]))
    grid[`${row.race_id}${row.ethnicity_id}${row.gender_id}`] = 7;
  const counts = {};
  for (const row of await query("SELECT * FROM specimen_count WHERE cohort_id=?", [draft]))
    counts[`${row.cancer_id}-${row.specimen_id}`] = 13;
  for (const [section, endpoint, fields] of [
    [
      "A",
      "update_cohort_basic",
      {
        investigators: [{ name: "New PI", email: "qa@example.invalid", institution: "QA" }],
        cohort_description: "Test",
        questionnaireFileName: [{ filename: "one.pdf" }],
        mainFileName: [],
        publicationFileName: [],
        specimenFileName: [],
        dataFileName: [],
        questionnaire_url: [],
        publication_url: [],
        main_cohort_url: [],
      },
    ],
    ["B", "upsert_enrollment_counts", { ...grid, mostRecentDate: "2024-04-22" }],
    ["C", "update_major_content", { seStatusBaseLine: 1 }],
    ["E", "update_mortality", { mortalityYear: 2020 }],
    ["F", "update_dlh", { dataOnlineURL: "https://example.invalid" }],
    ["G", "update_specimen", { counts }],
  ]) {
    await t.test(`section ${section} rolls back after its data writes and accepts a retry`, async () => {
      const request = () =>
        post(`${endpoint}/${draft}`, { ...fields, [`section${section}Status`]: "incomplete", userID: 999999 });
      await rollbackAt("UPDATE ON cohort", async () => assert.equal((await request()).code, 500));
      const result = await request();
      assert.equal(result.code, 200, JSON.stringify(result.data));
      assert.equal(result.data.status, 200);
    });
  }
  await t.test("Section A preserves incomplete investigators and supports explicit removal", async () => {
    const id = await create("INV");
    const read = async (cohortId = id) => {
      const result = await post(`cohort_basic_info/${cohortId}`, {}, true);
      assert.equal(result.code, 200);
      return result.data;
    };
    const write = (investigators, cohort_description = "Initial") =>
      post(
        `update_cohort_basic/${id}`,
        {
          investigators,
          cohort_description,
          questionnaireFileName: [],
          mainFileName: [],
          publicationFileName: [],
          questionnaire_url: [],
          publication_url: [],
          main_cohort_url: [],
          sectionAStatus: "incomplete",
        },
        true,
      );
    const rows = [
      { name: "", institution: "QA", email: "qa@example.invalid" },
      { name: "Named PI", institution: "Test", email: "named@example.invalid" },
      { name: "", institution: "", email: "" },
      { name: "Name only", institution: "", email: "" },
    ];
    const created = await write(rows);
    assert.equal(created.code, 200);
    const saved = created.data.newCohortInfo.investigators;
    assert.equal(saved.length, rows.length);
    const expected = rows.map((row, i) => ({ ...row, personId: saved[i].personId }));
    assert.ok(expected.every((row) => row.personId > 0));
    const loaded = await read();
    assert.deepEqual(loaded.data.investigators, expected);
    const errors = Object.keys(loaded.error).filter((key) => key.startsWith("investigator_"));
    assert.deepEqual(errors.sort(), [
      "investigator_email_2",
      "investigator_email_3",
      "investigator_inst_2",
      "investigator_inst_3",
      "investigator_name_0",
      "investigator_name_2",
    ]);
    assert.equal((await write(loaded.data.investigators, "Changed description")).code, 200);
    assert.deepEqual((await read()).data.investigators, expected);

    for (const invalid of [
      undefined,
      {},
      [null],
      [{}],
      [{ name: "", email: 123 }],
      [{ personId: expected[0].personId, name: "Missing fields" }],
      [{ ...expected[0], personId: -1 }],
      [expected[0], expected[0]],
    ]) {
      assert.equal((await write(invalid)).code, 400);
    }
    const stale = [{ ...expected[0], personId: 999999 }];
    assert.equal((await write(stale, "Must roll back")).code, 500);
    assert.equal((await read()).data.cohort_description, "Changed description");
    assert.deepEqual((await read()).data.investigators, expected);
    const retained = [expected[0], expected[2], expected[3]];
    assert.equal((await write(retained)).code, 200);
    assert.deepEqual((await read()).data.investigators, retained);
    assert.equal((await write([])).code, 200);
    assert.deepEqual((await read()).data.investigators, [{ personId: 0, name: "", institution: "", email: "" }]);

    // The first save against a published cohort must map existing IDs to the new draft.
    assert.equal((await write(rows)).code, 200);
    await query("UPDATE cohort SET status='published',document_ver='8.1' WHERE id=?", [id]);
    const published = (await read()).data.investigators;
    const copy = await write(published, "Draft only");
    assert.equal(copy.code, 200);
    const newId = copy.data.newCohortInfo.newCohortID;
    assert.notEqual(newId, id);
    const draftRows = (await read(newId)).data.investigators;
    assert.deepEqual(
      draftRows.map(({ name, institution, email }) => ({ name, institution, email })),
      rows,
    );
    assert.ok(draftRows.every((row) => !published.some((source) => source.personId === row.personId)));
    assert.deepEqual((await read()).data.investigators, published);
  });
  await t.test("a user without an assignment cannot write a draft or submit it", async () => {
    const other = await create("OTHER", [1]);
    const before = await snapshot();
    await failSave(other);
    assert.equal((await post(`reset_cohort_status/${other}/submitted`, {}, true)).code, 500);
    assert.deepEqual(await snapshot(), before);
  });
  await t.test("attachment references, removal and failed copies stay scoped to their cohort", async () => {
    const [document] = await query("SELECT id, status FROM cohort_document WHERE cohort_id=? AND filename='one.pdf'", [
      draft,
    ]);
    assert.equal(document.status, 1);
    const [original] = await query("SELECT id FROM cohort_document WHERE cohort_id=?", [source]);
    const remove = () => post("deleteFile", { id: original.id, cohortId: source });
    await rollbackAt("UPDATE ON cohort_document", async () => assert.equal((await remove()).code, 500));
    assert.equal((await remove()).data.data, draft);
    assert.equal((await query("SELECT status FROM cohort_document WHERE id=?", [document.id]))[0].status, 0);
    assert.equal((await query("SELECT status FROM cohort_document WHERE id=?", [original.id]))[0].status, 1);
  });
  await t.test("shared upsert rolls back parent and related rows", async () => {
    const edit = { name: "Changed", cohort_activity_log: [{ activity: "draft" }] };
    await rollbackAt("INSERT ON cohort_activity_log", () => assert.rejects(saveCohort(mysql, edit, draft, { id: 1 })));
    assert.equal((await saveCohort(mysql, edit, draft, { id: 1 })).id, draft);
  });
  await t.test("editing a cohort or user rolls back when a later assignment fails", async () => {
    const before = await snapshot();
    const [result] = await query("CALL update_cohort(?)", [
      JSON.stringify({
        id: draft,
        cohortName: "Bad edit",
        cohortAcronym: "QA",
        cohortType: "Etiology",
        outdated: false,
        notes: "test",
        cohortOwners: [999999],
      }),
    ]);
    assert.equal(result[0].success, 0);
    assert.deepEqual(await snapshot(), before);
    const [user] = await query("CALL update_user_profile(900,?)", [
      JSON.stringify({
        email: "new@example.invalid",
        first_name: "New",
        last_name: "Test",
        user_role: "CohortAdmin",
        active_status: "Y",
        cohort_list: ["MISSING"],
      }),
    ]);
    assert.equal(user[0].rowAffacted, 0);
    assert.deepEqual(await snapshot(), before);
  });
  await t.test("missing grid cells cannot silently discard a submitted count", async () => {
    const id = await create("GRID");
    await query("DELETE FROM enrollment_count WHERE cohort_id=? AND race_id=1 AND gender_id=1 AND ethnicity_id=1", [
      id,
    ]);
    const before = await snapshot();
    assert.equal((await post(`upsert_enrollment_counts/${id}`, { ...grid, sectionBStatus: "complete" })).code, 500);
    assert.deepEqual(await snapshot(), before);
  });
  await t.test("status, rejection and approval roll back including archive and activity", async () => {
    const fail = async (route) => assert.equal((await post(route)).code, 500);
    for (const status of ["submitted", "in review"]) {
      const path = `reset_cohort_status/${draft}/${encodeURIComponent(status)}/900`;
      await rollbackAt("INSERT ON cohort_activity_log", () => fail(path));
      assert.equal((await post(path)).code, 200);
    }
    await rollbackAt("INSERT ON cohort_activity_log", () => fail(`reject/${draft}`));
    await rollbackAt("UPDATE ON cohort", () => fail(`approve/${draft}`), "NEW.status='published'");
    await rollbackAt("INSERT ON cohort_activity_log", () => fail(`approve/${draft}`));
    assert.equal((await post(`approve/${draft}`)).data, true);
    assert.equal((await post(`approve/${draft}`)).code, 500);
    assert.equal((await post(`reject/${draft}`)).code, 500);
    assert.deepEqual(
      (await query("SELECT id FROM cohort WHERE acronym='QA' AND status='published'")).map((row) => row.id),
      [draft],
    );
    assert.equal((await query("SELECT status FROM cohort WHERE id=?", [source]))[0].status, "archived");
  });
  await t.test("concurrent approval and rejection cannot both commit", async () => {
    const next = (await save(draft, false)).data.data.duplicated_cohort_id;
    await query("UPDATE cohort SET status='in review' WHERE id=?", [next]);
    const decisions = await Promise.all([post(`approve/${next}`), post(`reject/${next}`, { notes: "Revise" })]);
    assert.equal(decisions.filter((result) => result.code === 200 && result.data === true).length, 1);
    const [published] = await query("SELECT COUNT(*) AS total FROM cohort WHERE acronym='QA' AND status='published'");
    assert.equal(published.total, 1);
    const [events] = await query(
      "SELECT COUNT(*) AS total FROM cohort_activity_log WHERE cohort_id=? AND activity IN ('published','rejected')",
      [next],
    );
    assert.equal(events.total, 1);
  });
  await t.test("Basic Info retains selected published cohorts when sex is missing", async () => {
    const missing = await create("MISSING_SEX");
    const complete = await create("KNOWN_SEX");
    const unpublished = await create("DRAFT_ONLY");
    await query("UPDATE cohort SET status='published' WHERE id IN (?,?)", [missing, complete]);
    await query("UPDATE cohort_basic SET eligible_gender_id=1, restrictions='1_0_0_0_0_0_0_0' WHERE cohort_id=?", [
      complete,
    ]);
    // The profile link and data cells must use the cohort ID even when the basic row has its own ID.
    await query("UPDATE cohort_basic SET id=id+1000 WHERE cohort_id=?", [missing]);

    const response = await post("cohort/details/basicInfo", { cohorts: [missing, complete, unpublished] });
    assert.equal(response.code, 200);
    const { cohorts, list } = response.data.data;
    assert.deepEqual(
      cohorts.map((row) => row.cohort_id),
      [complete, missing],
    );
    const sex = list.find((row) => row.name === "Sex");
    assert.equal(sex[`c_${missing}`], "N/P");
    assert.equal(sex[`c_${complete}`], "Female");
    const restrictions = list.find((row) => row.type === "array");
    assert.deepEqual(restrictions[`c_${missing}`], ["N/P"]);
    assert.deepEqual(restrictions[`c_${complete}`], ["None"]);
  });
  await t.test("basic and advanced search exports include published cohorts and exclude drafts", async () => {
    const published = await create("EXPORT_PUB");
    const draft = await create("EXPORT_DRAFT");
    await query("UPDATE enrollment_count SET enrollment_counts=1 WHERE cohort_id IN (?,?)", [published, draft]);
    await query("UPDATE cohort SET status='published', publish_time=NOW() WHERE id=?", [published]);
    const participant = { gender: [], age: [], race: [], ethnicity: [], type: [] };
    const study = { state: [] };
    const collect = { data: [], cancer: [], specimen: [] };
    const body = {
      filter: { participant, study, collect },
      advancedFilter: { ...participant, ...study, ...collect, booleanOperationWithInField: Array(8).fill("OR") },
      advancedCondition: "AND",
      orderBy: { column: "cohort_acronym", order: "asc" },
      paging: { page: 0 },
    };
    for (const route of ["select", "advancedSelect"]) {
      const { code, data } = await post("export/" + route, body);
      assert.equal(code, 200, route);
      const rows = data.data.list.Cohort_Selection.rows;
      assert.ok(rows.some((row) => row.id === published && row.enrollment_total > 0), route);
      assert.ok(!rows.some((row) => row.id === draft), route);
    }
  });

  await t.test("count exports distinguish populated results from an empty cohort selection", async () => {
    const published = await create("COUNT_PUB");
    const draft = await create("COUNT_DRAFT");
    await query("UPDATE cohort SET status='published' WHERE id=?", [published]);
    await query("UPDATE enrollment_count SET enrollment_counts=5 WHERE cohort_id=?", [published]);
    await query("UPDATE cancer_count SET cancer_counts=7 WHERE cohort_id=?", [published]);
    await query("UPDATE specimen_count SET specimens_counts=9 WHERE cohort_id=?", [published]);
    for (const [route, sheet] of [
      ["enrollment", "Enrollment_Counts"],
      ["cancer", "Cancer_Counts"],
      ["biospecimen", "Biospecimen_Counts"],
    ]) {
      const exportRows = async (id) => {
        const filter = { gender: [], race: [], ethnicity: [], cancer: [], specimen: [], cohort: [id] };
        const { code, data } = await post("export/" + route, { filter });
        assert.equal(code, 200, route);
        assert.equal(data.status, 200, route);
        const table = data.data.list[sheet];
        return table.rows ?? table.sections.flatMap((section) => section.rows);
      };
      assert.ok((await exportRows(published)).some((row) => row.COUNT_PUB > 0), route);
      assert.deepEqual(await exportRows(draft), [], route);
    }
  });

  await t.test("comparison tabs ignore connection history and only return requested published IDs", async () => {
    const selected = await create("COMPARE_A");
    const second = await create("COMPARE_B");
    const draftOnly = await create("COMPARE_DRAFT");
    await query("UPDATE cohort SET status='published' WHERE id IN (?,?)", [selected, second]);
    const procedures = {
      basicInfo: "basic_info",
      baseline: "baseline_data",
      followup: "followup_data",
      cancer: "cancer_info",
      mortality: "mortality",
      linkages: "linkages_technology",
      specimen: "specimen_overview",
    };
    for (const [tab, suffix] of Object.entries(procedures)) {
      const connection = mysql.freshConnection();
      const run = promisify(connection.query).bind(connection);
      try {
        const call = (ids) => run("CALL ??(?)", ["SELECT_cohort_" + suffix, ids]).then(([rows]) => rows);
        assert.deepEqual(await call(""), [], tab + " fresh connection");
        // Other application procedures still leave a temporary ID table in pooled sessions.
        await run("CALL ConvertIntToTable(?)", [String(selected)]);
        const rows = await call(`${second}, ${draftOnly}, ${selected}`);
        const ids = new Set(rows.map((row) => row.c_id ?? row.id));
        assert.deepEqual(ids, new Set([selected, second]), tab + " selected IDs");
        for (const empty of ["", null, "   "]) assert.deepEqual(await call(empty), [], tab + " reused connection");
      } finally {
        connection.end();
      }
      const path = "cohort/details/" + tab;
      const response = await post(path, { cohorts: [selected, draftOnly] });
      assert.equal(response.code, 200, tab);
      assert.deepEqual(response.data.data.cohorts.map((row) => row.cohort_id), [selected], tab);
      const empty = { status: 200, data: { list: [], cohorts: [] } };
      assert.deepEqual((await post(path, { cohorts: [] })).data, empty);
      assert.deepEqual((await post(path, { cohorts: [draftOnly] })).data, empty);
    }
  });
});
