import { constants } from "node:fs";
import { mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import fileUpload from "express-fileupload";
import config from "../config/index.js";

// The storage directory is flat. Reject paths instead of silently stripping a
// directory from an uploaded name and saving a different name in the database.
export const parseAttachment = fileUpload({ preservePath: true, defParamCharset: "utf8" });

function attachmentPath(name) {
  if (typeof name !== "string" || !name || name.startsWith(".") || /[\\/:\x00-\x1f\x7f]/.test(name)) return null;
  const root = path.resolve(config.file_path);
  const target = path.resolve(root, name);
  return path.dirname(target) === root ? target : null;
}

function canManage(user, id) {
  return (
    user?.role === "SystemAdmin" ||
    (user?.role === "CohortAdmin" && user.cohorts?.some((cohort) => Number(cohort.id) === Number(id)))
  );
}

// Check every reference before the procedure replaces the active document list.
// A pending upload can belong to the published ID just before the first draft save.
export async function canReferenceAttachments(req, references) {
  if (!references.length) return true;
  const id = req.params.id;
  if (!canManage(req.user, id) || references.some(({ name }) => !attachmentPath(name))) return false;

  const rows = await req.app.locals.mysql.query(
    `SELECT c.id AS cohort_id, d.filename, d.category
     FROM cohort target JOIN cohort c ON c.id = target.id OR
       (target.status IN ('new', 'draft', 'rejected') AND c.status = 'published'
        AND c.acronym = target.acronym)
     LEFT JOIN cohort_document d ON d.cohort_id = c.id AND d.attachment_type = 1 AND d.status = 1
     WHERE target.id = ?`,
    [id],
  );
  return references.every(
    ({ name, category }) =>
      rows.some((row) => row.filename === name && row.category === category) ||
      req.session?.uploads?.some(
        (file) =>
          file.userId === req.user.id &&
          file.name === name &&
          file.category === category &&
          rows.some((row) => row.cohort_id === file.cohortId),
      ),
  );
}

async function canDownload(req, name) {
  // Upload precedes the questionnaire save that creates the document row.
  if (
    req.user &&
    req.session?.uploads?.some(
      (file) => file.name === name && file.userId === req.user.id && canManage(req.user, file.cohortId),
    )
  )
    return true;

  const documents = await req.app.locals.mysql.query(
    `SELECT d.cohort_id, d.category, LOWER(c.status) AS status
     FROM cohort_document d JOIN cohort c ON c.id = d.cohort_id
     WHERE BINARY d.filename = ? AND d.status = 1 AND d.attachment_type = 1`,
    [name],
  );
  return documents.some(
    (doc) => (doc.status === "published" && [0, 1, 4, 5].includes(doc.category)) || canManage(req.user, doc.cohort_id),
  );
}

export async function downloadAttachment(req, res) {
  const { filename } = req.params;
  const target = attachmentPath(filename);
  res.set("Cache-Control", "private, no-store");
  if (!target) return res.sendStatus(400);
  try {
    if (!(await canDownload(req, filename))) return res.sendStatus(404);
  } catch {
    return res.sendStatus(500);
  }

  let data;
  try {
    // Never follow a symlink out of the configured directory. Inspect the same
    // descriptor we read, even if a file is replaced during the request.
    const file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      if (!(await file.stat()).isFile()) return res.sendStatus(404);
      data = await file.readFile();
    } finally {
      await file.close();
    }
  } catch {
    return res.sendStatus(404);
  }

  const extension = path.extname(filename).toLowerCase();
  res.set("X-Content-Type-Options", "nosniff");
  if (extension === ".pdf") {
    res.type("application/pdf");
  } else {
    res.attachment(filename);
    if (![".doc", ".docx", ".ppt", ".pptx"].includes(extension)) res.type("application/octet-stream");
  }
  res.send(data);
}

export async function uploadAttachments(req, res) {
  const { id, category } = req.params;
  if (!/^[1-9]\d*$/.test(id) || !/^[0-5]$/.test(category)) return res.sendStatus(400);
  if (!canManage(req.user, id)) return res.sendStatus(403);
  const files = [req.files?.cohortFile].flat();
  // cohort_document.filename is varchar(100) in the existing utf8 schema.
  if (
    !files.length ||
    files.some(
      (file) =>
        !attachmentPath(file?.name) ||
        !file.size ||
        file.truncated ||
        file.name.length > 100 ||
        Buffer.byteLength(file.name) > 255 ||
        /[\uD800-\uDFFF]/.test(file.name) ||
        (category === "5" && !/\.pdf$/i.test(file.name)),
    )
  )
    return res.status(400).json({ status: 400 });

  const created = [];
  try {
    // The directory may be missing an older document. Do not let a new upload
    // become the content of a pre-existing public or archived link.
    const existing = await req.app.locals.mysql.query(
      "SELECT id FROM cohort_document WHERE attachment_type = 1 AND filename IN (?) LIMIT 1",
      [files.map((file) => file.name)],
    );
    if (existing.length) return res.status(409).json({ status: 409 });
    await mkdir(config.file_path, { recursive: true });
    for (const file of files) {
      const target = attachmentPath(file.name);
      // Files are shared across cohorts and published versions. Never overwrite
      // another document, including via a pre-existing symlink.
      const handle = await open(target, "wx");
      created.push(target);
      try {
        await handle.writeFile(file.data);
      } finally {
        await handle.close();
      }
    }
    req.session.uploads ??= [];
    for (const file of files) {
      req.session.uploads.push({
        name: file.name,
        userId: req.user.id,
        cohortId: Number(id),
        category: Number(category),
      });
    }
    res.json({ status: 200 });
  } catch (error) {
    for (const target of created) {
      await unlink(target).catch(() => req.app.locals.logger.error("Could not remove an incomplete attachment"));
    }
    const status = error.code === "EEXIST" && error.syscall === "open" ? 409 : 500;
    res.status(status).json({ status });
  }
}
