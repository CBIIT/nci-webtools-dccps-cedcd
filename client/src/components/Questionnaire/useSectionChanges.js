import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useSelector, useStore } from "react-redux";
import isEqual from "lodash/isEqual";
import { setHasUnsavedChanges } from "../../reducers/unsavedChangesReducer";

const sections = {
  A: "cohortReducer",
  B: "enrollmentCountsReducer",
  C: "majorContentReducer",
  D: "cancerInfoReducer",
  E: "mortalityReducer",
  F: "dataLinkageReducer",
  G: "specimenReducer",
};

// A database NULL and 0 both render unchecked. Restrict this equivalence to
// checkbox answers so an explicit No or a typed zero is still an edit.
const checkboxes = new Set([
  "eligible_disease", "data_collected_in_person", "data_collected_phone", "data_collected_paper",
  "data_collected_web", "data_collected_other", "requireNone", "requireCollab", "requireIrb", "requireData",
  "restrictGenoInfo", "restrictOtherDb", "restrictCommercial", "restrictOther", "strategy_routine",
  "strategy_mailing", "strategy_aggregate_study", "strategy_individual_study", "strategy_committees",
  "strategy_invitation", "strategy_participant_input", "strategy_other",
  ...["tobaccoUse", "cigar", "pipe", "tobacco", "ecigar", "noncigarOther"].flatMap((name) => [
    name + "BaseLine", name + "FollowUp",
  ]),
  "cancerRelatedConditionsNA", "cancerToxicity", "cancerLateEffects", "cancerSymptom", "cancerOther",
  "ci_ascertained_self_reporting", "ci_ascertained_tumor_registry", "ci_ascertained_medical_records",
  "ci_ascertained_other", "ci_treatment_data_surgery", "ci_treatment_data_radiation",
  "ci_treatment_data_chemotherapy", "ci_treatment_data_hormonal_therapy", "ci_treatment_data_bone_stem_cell",
  "ci_treatment_data_other", "ci_data_source_admin_claims", "ci_data_source_electronic_records",
  "ci_data_source_chart_abstraction", "ci_data_source_patient_reported", "ci_data_source_other",
  "ci_cancer_subtype_histological", "ci_cancer_subtype_molecular",
  "deathIndex", "deathCertificate", "otherDeath", "icd9", "icd10", "notCoded", "otherCode",
  "dbGaP", "BioLINCC", "otherRepo",
  ...["Serum", "Plasma", "BuffyCoat", "OtherDerivative"].flatMap((name) => [
    "bioBloodBaseline" + name, "bioBloodOtherTime" + name,
  ]),
  "bioMetaOutcomesInCancerStudy", "bioMetaOutcomesInCvdStudy", "bioMetaOutcomesInDiabetesStudy",
  "bioMetaOutcomesInOtherStudy",
]);

// Keep a detached copy even for legacy controls that edit nested objects in place.
// Inputs can return strings for numeric answers and "" for an initially null field.
function answers(values, section) {
  const result = {};
  for (const [key, value] of Object.entries(values)) {
    if (value == null || value === "" || key === "cohort_id" || /^section[A-G]Status$/.test(key)) continue;
    // Enrollment row/column totals are derived. Empty grid cells render as zero.
    const enrollmentCell = section === "B" && /^\d{3}$/.test(key);
    if (enrollmentCell && (/^8|41$/.test(key) || +value === 0)) continue;
    if ((section === "counts" || checkboxes.has(key)) && +value === 0) continue;
    if (value instanceof Date || key === "mostRecentDate") {
      result[key] = new Date(value).toDateString();
    } else if (Array.isArray(value)) {
      result[key] = value.map((item) => (item && typeof item === "object" ? answers(item) : item));
    } else if (typeof value === "object") {
      result[key] = answers(value, key);
    } else {
      result[key] = String(value);
    }
  }
  return result;
}

export default function useSectionChanges(section) {
  const store = useStore();
  const key = sections[section];
  const values = useSelector((state) => state[key]);
  // A keeps its entered values and assigned investigator IDs when a new draft
  // is created. The other sections reload from the draft's own endpoint.
  const loadId = useSelector((state) => (section === "A" ? section : state.cohortIDReducer));
  const [loadedId, setLoadedId] = useState(null);
  const baseline = useRef(null);
  const [saving, setSaving] = useState(false);

  // Only one section owns the warning. Clear it on confirmed navigation,
  // including a change of cohort that keeps the questionnaire header mounted.
  useLayoutEffect(() => () => store.dispatch(setHasUnsavedChanges(false)), [store]);

  // Loads dispatch several updates. Read the completed form synchronously so
  // Save & Continue and draft redirects see the clean state in the same tick.
  const markClean = useCallback(() => {
    baseline.current = answers(store.getState()[key], section);
    setLoadedId(loadId);
    store.dispatch(setHasUnsavedChanges(false));
  }, [store, key, section, loadId]);

  useLayoutEffect(() => {
    if (loadedId !== loadId || !baseline.current) return;
    const dirty = !isEqual(baseline.current, answers(values, section));
    if (dirty !== store.getState().unsavedChangesReducer) store.dispatch(setHasUnsavedChanges(dirty));
  }, [values, store, section, loadId, loadedId]);

  return { markClean, busy: loadedId !== loadId || saving, setSaving };
}
