// The API routes for Cohort admin functions (protected for logged in Cohort owners only)
import express from "express";
import Router from "express-promise-router";
import * as mysql from "../components/mysql.js";
import * as cache from "../components/cache.js";
import { canReferenceAttachments, parseAttachment, uploadAttachments } from "../service/attachments.js";
import ejs from "ejs";
import config from "../config/index.js";
import * as mail from "../components/mail.js";
import { approveCohort, getCohort, saveCohort } from "../service/models/cohort.js";
/*const { ifError } = require('assert');
const { send } = require('process');
const { lang } = require('moment'); */
const router = Router();

router.use((request, response, next) => {
  const { user } = request;
  //console.log(" session user ", user);
  if (!user || !["CohortAdmin", "SystemAdmin"].includes(user.role)) {
    response.status(401).json("Unauthorized").end();
  } else {
    next();
  }
});

router.post("/sendEmail", async function (req, res, next) {
  try {
    await mail.sendMail(config.mail.from, req.body.email, req.body.topic, req.body.message, "");
    res.json({ status: 200, data: "sent" });
  } catch (e) {
    res.json({ status: 200, data: "failed" });
  }
});

router.post("/select_owners_from_id", async function (req, res) {
  let params = [req.body.id];
  let proc = "select_owners_from_id";

  mysql.callProcedure(proc, params, function (result) {
    if (result && result[0][0]) res.json({ status: 200, data: result[0] });
    else res.json({ status: 400 });
  });
});

router.post("/select_admin_info", async function (req, res) {
  let params = [req.body.id];
  let proc = "select_admin_info";

  mysql.callProcedure(proc, params, function (result) {
    if (result && result[0][0]) res.json({ status: 200, data: result[0] });
    else res.json({ status: 400 });
  });
});

router.post("/upload/:id/:category", parseAttachment, uploadAttachments);

router.post("/deleteFile", async (req, res) => {
  try {
    const [result, draft] = await req.app.locals.mysql.query("CALL delete_cohort_file(?, ?, ?)", [
      req.body.id,
      req.body.cohortId,
      req.user.id,
    ]);
    if (result?.[0]?.rowsAffacted !== 1 || !draft?.[0]?.new_id) throw new Error("Attachment update failed");
    res.json({ status: 200, data: draft[0].new_id });
  } catch {
    res.status(500).json({ status: 500 });
  }
});

// The stored procedure owns the transaction. A CALL resolves only once the
// complete response (including COMMIT) has arrived on the same connection.
async function saveSection(req, res, section, procedure, payload, attachments = []) {
  const status = payload[`section${section}Status`];
  if (!["complete", "incomplete"].includes(status)) {
    return res.status(400).json({ status: 400, message: "Invalid section status" });
  }
  try {
    if (attachments.length && !(await canReferenceAttachments(req, attachments))) {
      return res.status(403).json({ status: 403, message: "Invalid attachment reference" });
    }
    const results = await req.app.locals.mysql.query("CALL ??(?, ?)", [
      procedure,
      req.params.id,
      JSON.stringify({ ...payload, userID: req.user.id }),
    ]);
    const flag = results[0]?.[0];
    const offset = section === "A" ? 2 : 1;
    const id = results[offset]?.[0]?.duplicated_cohort_id;
    const cohortStatus = results[offset + 1]?.[0]?.status;
    const sectionStatusList = results[offset + 2];
    if (
      (flag?.rowsAffacted ?? flag?.rowAffacted) !== 1 ||
      !id ||
      cohortStatus !== "draft" ||
      !Array.isArray(sectionStatusList) ||
      !sectionStatusList.some((row) => row.page_code === section && row.status === status)
    )
      throw new Error("Incomplete section save result");

    const metadata = { status: cohortStatus, sectionStatusList };
    const data =
      section === "A"
        ? { newCohortInfo: { ...metadata, newCohortID: id, investigators: results[1] } }
        : { data: { ...metadata, duplicated_cohort_id: id } };
    res.json({ status: 200, message: "update successful", ...data });
  } catch (error) {
    req.app.locals.logger.error({ section, code: error.code, message: "Questionnaire save failed" });
    res.status(500).json({ status: 500, message: "update failed" });
  }
}

router.post("/update_cohort_basic/:id", function (req, res) {
  // An omitted list must not be treated as an intentional removal of every investigator.
  const investigators = req.body?.investigators;
  if (!Array.isArray(investigators)) {
    return res.status(400).json({ status: 400, message: "Invalid investigator list" });
  }
  const fieldsForInvestigator = ["name", "institution", "email"];
  const existingIds = new Set();
  for (const row of investigators) {
    const { personId: id = 0 } = row ?? {};
    if (!Number.isSafeInteger(id) || id < 0 || existingIds.has(id)) {
      return res.status(400).json({ status: 400, message: "Invalid or duplicate investigator ID" });
    }
    // New rows can start with just one field. Existing rows must explicitly send
    // even empty fields so that a partial payload cannot silently clear them.
    if (id) existingIds.add(id);
    const hasText = (key) => typeof row?.[key] === "string";
    if (id ? !fieldsForInvestigator.every(hasText) : !fieldsForInvestigator.some(hasText)) {
      return res.status(400).json({ status: 400, message: "Invalid investigator" });
    }
    for (const key of fieldsForInvestigator) {
      if (row[key] != null && typeof row[key] !== "string") {
        return res.status(400).json({ status: 400, message: "Invalid investigator field" });
      }
      row[key] = row[key]?.replace(/\n/g, "\\n") ?? "";
    }
  }
  let keys = [
    "cohort_description",
    "cohort_web_site",
    "completerName",
    "completerPosition",
    "completerEmail",
    "contacterName",
    "contacterPosition",
    "contacterEmail",
    "collaboratorName",
    "collaboratorPosition",
    "collaboratorEmail",
    "eligible_disease_cancer_specify",
    "eligible_disease_other_specify",
    "time_interval",
    "data_collected_other_specify",
    "restrictions_other_specify",
    "strategy_other_specify",
  ];
  keys.forEach((k) => (req.body[k] = req.body[k] ? req.body[k].replace(/\n/g, "\\n") : ""));

  let body = { ...req.body };
  if (body.clarification_contact === 1) {
    body.contacterName = body.completerName;
    body.contacterPosition = body.completerPosition;
    body.contacterCountry = body.completerCountry;
    body.contacterPhone = body.completerPhone;
    body.contacterEmail = body.completerEmail;
  }

  if (body.sameAsSomeone === 0) {
    body.collaboratorName = body.completerName;
    body.collaboratorPosition = body.completerPosition;
    body.collaboratorCountry = body.completerCountry;
    body.collaboratorPhone = body.completerPhone;
    body.collaboratorEmail = body.completerEmail;
  } else if (body.sameAsSomeone === 1) {
    body.collaboratorName = body.contacterName;
    body.collaboratorPosition = body.contacterPosition;
    body.collaboratorCountry = body.contacterCountry;
    body.collaboratorPhone = body.contacterPhone;
    body.collaboratorEmail = body.contacterEmail;
  }
  const attachments = [];
  const fields = ["questionnaireFileName", "mainFileName", "dataFileName", "specimenFileName", "publicationFileName"];
  for (const [category, key] of fields.entries()) {
    // Categories 2 and 3 are no longer part of the form.
    if (category === 2 || category === 3) continue;
    if (!Array.isArray(body[key])) return res.status(400).json({ status: 400, message: "Missing attachment list" });
    body[key] = body[key].map((file) => file?.filename);
    for (const name of body[key]) attachments.push({ name, category });
  }
  return saveSection(req, res, "A", "update_cohort_basic", body, attachments);
});

router.post("/cohort_basic_info/:id", function (req, res) {
  let id = req.params.id;
  let func = "get_cohort_basic_info";
  let params = [id];
  mysql.callProcedure(func, params, function (results) {
    const basic_info = {};
    const cohort_errors = {};
    Object.assign(basic_info, { ...results[0][0] }); //basic info

    Object.keys(basic_info).forEach((k) => {
      if (
        ![
          "cohort_description",
          "cohort_web_site",
          "clarification_contact",
          "eligible_disease",
          "sameAsSomeone",
          "eligible_disease_cancer_specify",
          "eligible_disease_other_specify",
          "data_collected_in_person",
          "data_collected_phone",
          "data_collected_paper",
          "data_collected_web",
          "data_collected_other",
          "enrollment_ongoing",
          "enrollment_target",
          "enrollment_year_complete",
          "enrollment_year_end",
          "data_collected_other_specify",
          "requireNone",
          "requireCollab",
          "requireIrb",
          "requireData",
          "restrictGenoInfo",
          "restrictOtherDb",
          "restrictCommercial",
          "restrictOther",
          "strategy_routine",
          "strategy_mailing",
          "strategy_aggregate_study",
          "strategy_individual_study",
          "strategy_committees",
          "strategy_invitation",
          "strategy_participant_input",
          "strategy_other",
          "restrictions_other_specify",
          "strategy_other_specify",
        ].includes(k)
      ) {
        if (!basic_info[k]) cohort_errors[k] = "Required field";
      } else {
        switch (k) {
          case "clarification_contact":
          case "enrollment_ongoing":
            if (![0, 1].includes(basic_info[k])) cohort_errors[k] = "Required field";
            break;
          case "enrollment_target":
          case "enrollment_year_complete":
            if (basic_info.enrollment_ongoing || basic_info.enrollment_ongoing !== 0)
              if (!basic_info[k]) cohort_errors[k] = "Required field";
              else if (basic_info[k] < 0) cohort_errors[k] = "Invalid value";
              else if (k === "enrollment_year_complete" && basic_info[k] < new Date().getFullYear())
                cohort_errors[k] = "Enrollment should not complete in the past";
            break;
          case "enrollment_year_end":
            if (!basic_info.enrollment_ongoing && !basic_info[k]) cohort_errors[k] = "Required field";
            break;
          case "data_collected_other_specify":
            if (basic_info.data_collected_other && !basic_info[k]) cohort_errors[k] = "Required field";
            break;
          case "restrictions_other_specify":
            if (basic_info.restrictOther && !basic_info[k]) cohort_errors[k] = "Required field";
            break;
          case "strategy_other_specify":
            if (basic_info.strategy_other && !basic_info[k]) cohort_errors[k] = "Required field";
            break;
          default:
            break;
        }
      }
    });
    if (
      ![
        "data_collected_in_person",
        "data_collected_phone",
        "data_collected_paper",
        "data_collected_web",
        "data_collected_other",
      ].some((k) => basic_info[k] === 1)
    )
      cohort_errors.dataCollection = "Required field";
    if (
      ![
        "requireNone",
        "requireCollab",
        "requireIrb",
        "requireData",
        "restrictGenoInfo",
        "restrictOtherDb",
        "restrictCommercial",
        "restrictOther",
      ].some((k) => basic_info[k] === 1)
    )
      cohort_errors.requirements = "Required field";
    if (
      ![
        "strategy_routine",
        "strategy_mailing",
        "strategy_aggregate_study",
        "strategy_individual_study",
        "strategy_committees",
        "strategy_invitation",
        "strategy_participant_input",
        "strategy_other",
      ].some((k) => basic_info[k] === 1)
    )
      cohort_errors.strategy = "Required field";
    basic_info.cohort_description = basic_info.cohort_description
      ? basic_info.cohort_description.replace(/\\n/g, "\n")
      : "";
    if (results[1][0] && Object.keys(results[1][0]).length > 0) {
      Object.assign(basic_info, results[1][0]); //completer
      if (!results[1][0].completerName) cohort_errors.completerName = "Required field";
      if (!results[1][0].completerEmail) cohort_errors.completerEmail = "Required field";
      if (!results[1][0].completerPosition) cohort_errors.completerPosition = "Required field";
    } else {
      basic_info.completerName = "";
      basic_info.completerEmail = "";
      basic_info.completerPosition = "";
      basic_info.completerPhone = "";
      basic_info.completerCountry = "+1";
      cohort_errors.completerName = "Required field";
      cohort_errors.completerEmail = "Required field";
      cohort_errors.completerPosition = "Required field";
    }
    if (results[2][0] && Object.keys(results[2][0]).length > 0) {
      Object.assign(basic_info, results[2][0]); //contacter
      if (!basic_info.clarification_contact) {
        if (!results[2][0].contacterName) cohort_errors.contacterName = "Required field";
        if (!results[2][0].contacterEmail) cohort_errors.contacterEmail = "Required field";
        if (!results[2][0].contacterPosition) cohort_errors.contacterPosition = "Required field";
      }
    } else {
      basic_info.contacterName = "";
      basic_info.contacterEmail = "";
      basic_info.contacterPosition = "";
      basic_info.contacterPhone = "";
      basic_info.contacterCountry = "+1";
      if (!basic_info.clarification_contact) {
        cohort_errors.contacterName = "Required field";
        cohort_errors.contacterEmail = "Required field";
        cohort_errors.contacterPosition = "Required field";
      }
    }
    basic_info.investigators = results[3].length ? results[3] : [{ personId: 0, name: "", institution: "", email: "" }];
    basic_info.investigators.forEach(({ name, institution, email }, index) => {
      if (!name) cohort_errors[`investigator_name_${index}`] = "Required field";
      if (!institution) cohort_errors[`investigator_inst_${index}`] = "Required field";
      if (!email) cohort_errors[`investigator_email_${index}`] = "Required field";
    });
    if (results[4][0] && Object.keys(results[4][0]).length > 0) {
      Object.assign(basic_info, results[4][0]);
      if (![0, 1].includes(basic_info.sameAsSomeone)) {
        if (!results[4][0].collaboratorName) cohort_errors.collaboratorName = "Required field";
        if (!results[4][0].collaboratorEmail) cohort_errors.collaboratorEmail = "Required field";
        if (!results[4][0].collaboratorPosition) cohort_errors.collaboratorPosition = "Required field";
      }
    } else {
      basic_info.collaboratorName = "";
      basic_info.collaboratorEmail = "";
      basic_info.collaboratorPosition = "";
      basic_info.collaboratorPhone = "";
      basic_info.collaboratorCountry = "+1";
      if (![0, 1].includes(basic_info.sameAsSomeone)) {
        cohort_errors.collaboratorName = "Required field";
        cohort_errors.collaboratorEmail = "Required field";
        cohort_errors.collaboratorPosition = "Required field";
      }
    }
    basic_info.sectionStatus = results[5];
    basic_info.cohortStatus = results[6][0].cohort_status;

    if (results[7] && Array.isArray(results[7])) {
      basic_info.questionnaireFileName = [];
      basic_info.mainFileName = [];
      basic_info.dataFileName = [];
      basic_info.specimenFileName = [];
      basic_info.publicationFileName = [];
      for (let a of results[7]) {
        switch (a.fileCategory) {
          case 0:
            basic_info.questionnaireFileName.push(a);
            break;
          case 1:
            basic_info.mainFileName.push(a);
            break;

          /*     case 2:
                        basic_info.dataFileName.push(a)
                        break;
                    case 3:
                        basic_info.specimenFileName.push(a)
                        break;
                */
          case 4:
            basic_info.publicationFileName.push(a);
            break;
          default:
            break;
        }
      }
    }

    if (results[8] && Array.isArray(results[8])) {
      basic_info.questionnaire_url = [];
      basic_info.main_cohort_url = [];
      basic_info.data_url = [];
      basic_info.specimen_url = [];
      basic_info.publication_url = [];

      for (let a of results[8]) {
        switch (a.urlCategory) {
          case 0:
            basic_info.questionnaire_url.push(a.website);
            break;
          case 1:
            basic_info.main_cohort_url.push(a.website);
            break;
          /*
                    case 2:
                        basic_info.data_url.push(a.website)
                        break;
                    case 3:
                        basic_info.specimen_url.push(a.website)
                        break;
                */
          case 4:
            basic_info.publication_url.push(a.website);
            break;
          default:
            break;
        }
      }
    }
    res.json({ status: 200, data: basic_info, error: cohort_errors });
  });
});

router.post("/upsert_enrollment_counts/:id", function (req, res) {
  return saveSection(req, res, "B", "update_enrollment_count", req.body);
});

router.post("/enrollment_counts/:id", function (req, res) {
  let id = req.params.id;
  let func = "get_enrollment_counts";
  let params = [];
  params.push(id);
  mysql.callProcedure(func, params, function (result) {
    let enrollmentCounts = {};
    for (let i = 0; i < result[0].length; i++) enrollmentCounts[result[0][i].cellId] = result[0][i].cellCount;
    for (let i = 0; i < result[1].length; i++)
      enrollmentCounts[result[1][i].rowId.toString() + "41"] = result[1][i].rowTotal;
    for (let i = 0; i < result[2].length; i++)
      enrollmentCounts["8" + result[2][i].colId.toString()] = result[2][i].colTotal;
    enrollmentCounts["841"] = result[3][0].grandTotal;
    enrollmentCounts.mostRecentDate = result[4][0].mostRecentDate ? result[4][0].mostRecentDate : "";
    res.json({ data: { ...enrollmentCounts } });
  });
});

router.post("/major_content/:id", function (req, res) {
  let id = req.params.id;
  let func = "get_major_content";
  let params = [];
  params.push(id);
  mysql.callProcedure(func, params, function (result) {
    //logger.debug(result)
    const majorContent = {};
    // remove sex/orientation
    majorContent.counts = result[0].filter((e) => e.category_id !== 43);
    majorContent.cancerInfo = result[1][0];
    if (majorContent) res.json({ status: 200, data: majorContent });
    else res.json({ status: 500, message: "failed to load data" });
  });
});

router.post("/update_major_content/:id", function (req, res) {
  let keys = ["noncigarBaseLineSpecify", "noncigarFollowUpSpecify", "cancerOtherSpecify"];
  keys.forEach((k) => (req.body[k] = req.body[k] ? req.body[k].replace(/\n/g, "\\n") : req.body[k]));
  return saveSection(req, res, "C", "upsert_major_content", req.body);
});

router.post("/mortality/:id", function (req, res) {
  let id = req.params.id;
  let func = "select_mortality";
  let params = [];
  params.push(id);
  mysql.callProcedure(func, params, function (result) {
    const mortality = {};
    mortality.info = result[0];

    if (mortality) res.json({ status: 200, data: mortality });
    else res.json({ status: 500, message: "failed to load data" });
  });
});

router.post("/update_mortality/:id", function (req, res) {
  let keys = ["otherDeathSpecify", "otherCodeSpecify"];
  keys.forEach((k) => (req.body[k] = req.body[k] ? req.body[k].replace(/\n/g, "\\n") : req.body[k]));
  return saveSection(req, res, "E", "update_mortality", req.body);
});

router.post("/dlh/:id", function (req, res) {
  const { logger } = req.app.locals;
  let id = req.params.id;
  let func = "select_dlh";
  let params = [];
  params.push(id);
  mysql.callProcedure(func, params, function (result) {
    const dlh = {};
    dlh.info = result[0];
    dlh.completion = result[1];
    dlh.files = result[2];
    dlh.website = result[3][0] ? result[3][0].website : "";
    logger.debug(dlh);
    if (Object.entries(dlh).length > 0) res.json({ status: 200, data: dlh });
    else res.json({ status: 500, message: "failed to load data" });
  });
});

router.post("/update_dlh/:id", function (req, res) {
  let body = { ...req.body };
  let keys = ["dataOnlineURL", "haveHarmonizationSpecify", "haveDataLinkSpecify", "createdRepoSpecify"];
  keys.forEach((k) => (body[k] = body[k] ? body[k].replace(/\n/g, "\\n") : body[k]));
  const attachments = body.dataFileName?.status === 1 ? [{ name: body.dataFileName.filename, category: 5 }] : [];
  body.dataFileName = attachments[0]?.name ?? "";
  return saveSection(req, res, "F", "update_dlh", body, attachments);
});

router.get("/cancer_count/:id", function (req, res) {
  let id = req.params.id;
  let func = "select_cancer_count";
  let params = [];
  params.push(id);
  mysql.callProcedure(func, params, function (result) {
    if (result) res.json({ status: 200, data: result });
    else res.status(500).json({ status: 500, message: "failed to load data" });
  });
});

router.get("/cancer_info/:id", function (req, res) {
  let func = "select_cancer_info";
  let body = JSON.stringify(req.body);
  let params = [];
  params.push(req.params.id);

  mysql.callJsonProcedure(func, params, function (result) {
    if (result) res.json({ status: 200, data: result });
    else res.status(500).json({ status: 500, message: "failed to load data" });
  });
});

// A cached client must never start the former three-request save.
router.post(["/update_cancer_info/:id", "/update_cancer_count/:id"], (req, res) => {
  res.status(409).json({ status: 409, message: "Reload the questionnaire before saving Section D." });
});

function validCancerSection({ info, counts, status }) {
  if (
    !info ||
    typeof info !== "object" ||
    Array.isArray(info) ||
    !Object.hasOwn(info, "ci_confirmed_cancer_date") ||
    !Object.hasOwn(info, "ci_confirmed_cancer_year") ||
    !Array.isArray(counts) ||
    !["complete", "incomplete"].includes(status)
  )
    return false;

  const dimensions = ["cancer_id", "race_id", "ethnicity_id", "gender_id", "case_type_id"];
  const seen = new Set();
  for (const row of counts) {
    if (
      !row ||
      !dimensions.every((key) => Number.isSafeInteger(row[key]) && row[key] > 0) ||
      !Number.isSafeInteger(row.cancer_counts) ||
      row.cancer_counts < 0 ||
      row.cancer_counts > 2147483647
    )
      return false;
    const key = dimensions.map((field) => row[field]).join("_");
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

router.post("/update_cancer_section/:id", async (req, res) => {
  if (!validCancerSection(req.body ?? {})) {
    return res.status(400).json({ status: 400, message: "Invalid cancer section" });
  }
  try {
    const [result, sectionStatusList] = await req.app.locals.mysql.query("CALL update_cancer_section(?, ?, ?)", [
      req.params.id,
      req.user.id,
      JSON.stringify(req.body),
    ]);
    const row = result?.[0];
    if (
      row?.success !== 1 ||
      !row.duplicated_cohort_id ||
      row.status !== "draft" ||
      !Array.isArray(sectionStatusList) ||
      !sectionStatusList.some((item) => item.page_code === "D" && item.status === req.body.status)
    ) {
      throw new Error("Incomplete cancer section result");
    }
    res.json({
      status: 200,
      message: "update successful",
      data: { duplicated_cohort_id: row.duplicated_cohort_id, status: row.status, sectionStatusList },
    });
  } catch (error) {
    req.app.locals.logger.error({ section: "D", code: error.code, message: "Questionnaire save failed" });
    res.status(500).json({ status: 500, message: "update failed" });
  }
});

router.post("/update_specimen/:id", function (req, res) {
  let keys = [
    "bioOtherBaselineSpecify",
    "bioOtherOtherTimeSpecify",
    "bioMetaOutcomesOtherStudySpecify",
    "bioLabsUsedForAnalysis",
    "bioAnalyticalPlatform",
    "bioSeparationPlatform",
  ];
  keys.forEach((k) => (req.body[k] = req.body[k] ? req.body[k].replace(/\n/g, "\\n") : req.body[k]));
  let body = req.body;
  for (let k of Object.keys(body.counts)) {
    if (body.counts[k] === "") body.counts[k] = 0;
  }
  return saveSection(req, res, "G", "update_specimen_section_data", body);
});

router.get("/cohort/:id(\\d+)", async (request, response) => {
  const { app, params } = request;
  const { mysql, logger } = app.locals;
  const { id } = params;
  try {
    response.json(await getCohort(mysql, id));
  } catch (e) {
    logger.error(e);
    response.status(500).json({ message: "Could not fetch cohort" });
  }
});

router.post("/cohort(/:id(\\d+))?", async (request, response) => {
  const { app, params, body, user } = request;
  const { mysql, logger } = app.locals;
  let id = params ? params.id : undefined; // can be undefined (for new cohorts)

  // The generic writer cannot bypass the section, attachment and review workflows.
  if (
    user.role !== "SystemAdmin" ||
    body.cohort_document ||
    body.cohort_edit_status ||
    (id ? body.status !== undefined : body.status !== "new")
  ) {
    return response.status(403).json({ message: "Use the dedicated questionnaire endpoint" });
  }
  try {
    response.json(await saveCohort(mysql, body, id, user));
  } catch (e) {
    logger.error(e);
    response.status(500).json({ message: "Could not update cohort" });
  }
});

router.get("/lookup", async (request, response) => {
  let { locals } = request.app;
  let { lookup, mysql, logger } = locals;

  try {
    if (!lookup) {
      locals.lookup = lookup = {
        cancer: await mysql.query(`SELECT id, icd9, icd10, cancer FROM lu_cancer  ORDER BY icd9 = '', icd9`),
        case_type: await mysql.query(`SELECT id, case_type FROM lu_case_type`),
        cohort_status: await mysql.query(`SELECT id, cohortstatus FROM lu_cohort_status`),
        data_category: (await mysql.query(`SELECT id, category, sub_category FROM lu_data_category`)).filter(
          (e) => e.id !== 43,
        ),
        ethnicity: await mysql.query(`SELECT id, ethnicity FROM lu_ethnicity`),
        gender: await mysql.query(`SELECT id, gender FROM lu_gender`),
        person_category: await mysql.query(`SELECT id, category FROM lu_person_category`),
        race: await mysql.query(`SELECT id, race FROM lu_race`),
        specimen: await mysql.query(`SELECT id, specimen, sub_category FROM lu_specimen`),
        allcohortlist: await mysql.query(`select distinct name,acronym as id, acronym from cohort`),
        admin: await mysql.query(`select first_name,last_name,email from user where access_level='SystemAdmin'`),
      };
    }
    response.json(lookup);
  } catch (e) {
    logger.error(e);
    response.status(500).json({ message: "Could not fetch lookup tables" });
  }
});

router.post("/get_specimen/:id", function (req, res) {
  let func = "select_questionnaire_specimen_info";
  let params = [];
  params.push(req.params.id);

  mysql.callProcedure(func, params, function (result) {
    if (result && result[0]) {
      const specimenData = {};
      let temp = [];
      specimenData.info = result[1];
      specimenData.details = result[2][0];
      specimenData.counts = {};
      specimenData.emails = "";

      if (result[3].length > 0) {
        for (let e of result[3]) if (e.email) temp.push(e.email);
        specimenData.emails = temp.join(",");
      }

      for (let k of result[0]) specimenData.counts[k.cellId] = k.counts;
      res.json({ status: 200, data: specimenData });
    } else res.json({ status: 500, message: "failed to retrieve data" });
  });
});

router.post("/reset_cohort_status/:id/:status/:uid?", async (req, res) => {
  const { id, status } = req.params;
  if (status !== "submitted" && !(status === "in review" && req.user.role === "SystemAdmin")) {
    return res.status(403).json({ status: 403, message: "Invalid transition" });
  }
  try {
    const [result] = await req.app.locals.mysql.query("CALL reset_cohort_status(?, ?, ?)", [id, status, req.user.id]);
    if (result?.[0]?.rowAffacted !== 1) throw new Error("Status update failed");
    res.json({ status: 200, message: "update was successful" });
  } catch (error) {
    req.app.locals.logger.error({ code: error.code, message: "Status update failed" });
    res.status(500).json({ status: 500, message: "update failed" });
  }
});

router.post("/approve/:id", async (req, res) => {
  if (req.user.role !== "SystemAdmin") return res.status(401).json("Unauthorized");
  try {
    res.json(await approveCohort(req.app.locals.mysql, req.params.id, req.user.id));
  } catch (error) {
    req.app.locals.logger.error({ code: error.code, message: "Approval failed" });
    res.status(500).json(false);
  }
});

router.post("/reject/:id", async (req, res) => {
  if (req.user.role !== "SystemAdmin") return res.status(401).json("Unauthorized");
  try {
    const [result] = await req.app.locals.mysql.query("CALL reject_cohort_status(?, ?, ?)", [
      req.params.id,
      req.user.id,
      req.body.notes,
    ]);
    if (result?.[0]?.rowAffacted !== 1) throw new Error("Rejection failed");
    res.json(true);
  } catch (error) {
    req.app.locals.logger.error({ code: error.code, message: "Rejection failed" });
    res.status(500).json(false);
  }
});

export default router;
