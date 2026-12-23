import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import express from "express";
import config from "../config/index.js";
import common from "../routes/common.js";
import questionnaire from "../routes/questionnaire.js";

const owner = { id: 1, role: "CohortAdmin", cohorts: [{ id: 95 }] };

async function setup(t) {
  const root = await mkdtemp(path.join(tmpdir(), "cedcd-attachments-"));
  const oldPath = config.file_path;
  const dir = path.join(root, "attachments");
  config.file_path = dir;
  const app = express();
  const state = { documents: [], session: {}, saves: [] };
  app.use(express.json());
  app.locals.logger = { error() {} };
  app.locals.mysql = {
    query: async (sql, [first, id, payload]) => {
      if (sql.startsWith("CALL")) {
        state.saves.push(JSON.parse(payload));
        const page_code = first === "update_dlh" ? "F" : "A";
        const draft = [{ duplicated_cohort_id: Number(id) }];
        const sections = [{ page_code, status: "incomplete" }];
        return [[{ rowsAffacted: 1 }], ...(page_code === "A" ? [[]] : []), draft, [{ status: "draft" }], sections];
      }
      if (sql.includes("FROM cohort target")) {
        assert.equal(first, "95");
        return state.allowedRows;
      }
      return state.documents.filter((row) => [first].flat().includes(row.filename));
    },
  };
  app.use((req, res, next) => {
    req.user = state.user;
    req.session = state.session;
    next();
  });
  app.use("/api", common);
  app.use("/api/questionnaire", questionnaire);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    config.file_path = oldPath;
    server.close();
    await rm(root, { recursive: true, force: true });
  });
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const download = (name) => fetch(`${base}/download/${encodeURIComponent(name)}`);
  const upload = (names, category = 0) => {
    const body = new FormData();
    for (const name of names) body.append("cohortFile", new Blob(["data"]), name);
    return fetch(`${base}/questionnaire/upload/95/${category}`, { method: "POST", body });
  };
  const publish = (filename) => state.documents.push({ filename, category: 0, status: "published", cohort_id: 105 });
  const save = (section, name) => {
    const isA = section === "A";
    const file = { filename: name, status: 1 };
    const body = isA
      ? {
          investigators: [],
          questionnaireFileName: [file],
          mainFileName: [],
          publicationFileName: [],
          sectionAStatus: "incomplete",
        }
      : { dataFileName: file, sectionFStatus: "incomplete" };
    return fetch(`${base}/questionnaire/${isA ? "update_cohort_basic" : "update_dlh"}/95`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  };
  return { state, dir, download, upload, publish, save };
}

test("published attachments preserve names and MIME types and download unknown formats as binary", async (t) => {
  const { dir, download, publish } = await setup(t);
  await mkdir(dir);
  for (const [name, type] of [
    ["GCS protocol #1 + 50%.PDF", "application/pdf"],
    ["file.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["file.ppt", "application/vnd.ms-powerpoint"],
    ["file.html", "application/octet-stream"],
    ["file", "application/octet-stream"],
  ]) {
    await writeFile(path.join(dir, name), "document");
    publish(name);
    const response = await download(name);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), type);
    if (type !== "application/pdf") assert.match(response.headers.get("content-disposition"), /^attachment;/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(await response.text(), "document");
  }
});

test("downloads reject non-leaf paths and cannot follow symlinks or serve missing files or directories", async (t) => {
  const { dir, download, publish } = await setup(t);
  await mkdir(dir);
  await writeFile(path.join(dir, "..", "outside.pdf"), "private");
  await symlink("../outside.pdf", path.join(dir, "link.pdf"));
  await mkdir(path.join(dir, "folder"));
  for (const name of ["../outside.pdf", "..\\outside.pdf", "nested/file", ".env", "null\0.pdf"]) {
    publish(name);
    assert.equal((await download(name)).status, 400);
  }
  for (const name of ["link.pdf", "folder", "missing.pdf"]) {
    publish(name);
    assert.equal((await download(name)).status, 404);
  }
});

test("draft and archived documents are not public and owners only see their assigned cohort", async (t) => {
  const { state, dir, download } = await setup(t);
  await mkdir(dir);
  await writeFile(path.join(dir, "draft.pdf"), "draft");
  const doc = { filename: "draft.pdf", category: 5, cohort_id: 95, status: "draft" };
  state.documents.push(doc);
  const status = async () => (await download(doc.filename)).status;
  assert.equal(await status(), 404);
  state.user = owner;
  assert.equal(await status(), 200);
  doc.cohort_id = 1;
  doc.status = "archived";
  assert.equal(await status(), 404);
  state.user = { role: "SystemAdmin" };
  assert.equal(await status(), 200);
  state.user = null;
  doc.status = "published";
  doc.category = 2;
  assert.equal(await status(), 404);
});

test("multi-file upload completes before success and pending files are private to the uploader", async (t) => {
  const { state, dir, upload, download } = await setup(t);
  const names = ["Alpha + #1.pdf", "Béta.pdf"];
  assert.equal((await upload(names)).status, 401);
  state.user = { ...owner, cohorts: [] };
  assert.equal((await upload(names)).status, 403);
  state.user = owner;
  assert.deepEqual(await (await upload(names)).json(), { status: 200 });
  for (const name of names) {
    assert.equal(await readFile(path.join(dir, name), "utf8"), "data");
    assert.equal(await (await download(name)).text(), "data");
  }
  state.session = {};
  assert.equal((await download(names[0])).status, 404);
});

test("failed upload cleans up the batch without overwriting published files or following links", async (t) => {
  const { state, dir, upload, publish } = await setup(t);
  state.user = owner;
  publish("missing.pdf");
  assert.equal((await upload(["missing.pdf"])).status, 409);
  await mkdir(dir);
  await writeFile(path.join(dir, "old.pdf"), "original");
  await symlink("old.pdf", path.join(dir, "link.pdf"));
  for (const name of ["old.pdf", "link.pdf"]) {
    const response = await upload(["new.pdf", name]);
    assert.equal(response.status, 409);
    assert.deepEqual(await readdir(dir), ["link.pdf", "old.pdf"]);
    assert.equal(await readFile(path.join(dir, "old.pdf"), "utf8"), "original");
  }
  assert.equal(state.session.uploads, undefined);
});

test("invalid uploads and failed storage return explicit errors", async (t) => {
  const { state, dir, upload } = await setup(t);
  state.user = owner;
  for (const names of [[], ["../outside.pdf"], ["..\\outside.pdf"], [".hidden"], ["x".repeat(101)]]) {
    assert.equal((await upload(names)).status, 400);
  }
  assert.equal((await upload(["file.doc"], 5)).status, 400);
  await writeFile(dir, "not a directory");
  assert.equal((await upload(["document.pdf"])).status, 500);
});

for (const [section, category] of [
  ["A", 0],
  ["F", 5],
]) {
  test(`${section} saves only authorized active references or uploads for that cohort and category`, async (t) => {
    const { state, upload, save } = await setup(t);
    state.user = owner;
    state.allowedRows = [{ cohort_id: 95, category, filename: "current.pdf" }, { cohort_id: 105 }];
    assert.equal((await save(section, "current.pdf")).status, 200);
    assert.equal((await save(section, "other.pdf")).status, 403);
    assert.equal((await save(section, "../file.pdf")).status, 403);
    assert.equal((await upload(["new.pdf"], category)).status, 200);
    assert.equal((await save(section, "new.pdf")).status, 200);
    const staged = state.session.uploads[0];
    staged.cohortId = 105;
    assert.equal((await save(section, "new.pdf")).status, 200);
    staged.cohortId = 999;
    assert.equal((await save(section, "new.pdf")).status, 403);
    staged.cohortId = 95;
    staged.category = 4;
    assert.equal((await save(section, "new.pdf")).status, 403);
    staged.category = category;
    state.user = { ...owner, id: owner.id + 1 };
    assert.equal((await save(section, "new.pdf")).status, 403);
    state.user = { ...owner, cohorts: [] };
    assert.equal((await save(section, "current.pdf")).status, 403);
    assert.equal(state.saves.length, 3);
    const last = state.saves.at(-1);
    if (section === "A") assert.deepEqual(last.questionnaireFileName, ["new.pdf"]);
    else assert.equal(last.dataFileName, "new.pdf");
  });
}
