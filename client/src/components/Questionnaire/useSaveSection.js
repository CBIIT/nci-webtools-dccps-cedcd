import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import actions from "../../actions";
import { fetchCohort } from "../../reducers/cohort";
import { setHasUnsavedChanges } from "../../reducers/unsavedChangesReducer";
import { saveQuestionnaireSection } from "../../services/query";
import useNavigateToCohort from "./useNavigateToCohort";

// Section D submits cancer information and counts together. The other sections share the
// same status contract, including failures returned in an HTTP 200 response.
const sections = {
  A: ["update_cohort_basic", actions.cohortActions.setSectionAStatus],
  B: ["upsert_enrollment_counts", actions.enrollmentCountActions.setSectionBStatus],
  C: ["update_major_content", actions.majorContentActions.setSectionCStatus],
  E: ["update_mortality", actions.mortalityActions.setSectionEStatus],
  F: ["update_dlh", actions.dataLinkageActions.setSectionFStatus],
  G: ["update_specimen", actions.specimenActions.setSectionGStatus],
};

export default function useSaveSection(section, values, { setSuccessMsg, setFailureMsg, sectionPicker }) {
  const dispatch = useDispatch();
  const cohortId = useSelector((state) => state.cohortIDReducer);
  const userID = useSelector((state) => state.user.id);
  const navigateToCohort = useNavigateToCohort();
  const [endpoint, setFormStatus] = sections[section];
  const pending = useRef(null);

  useEffect(() => {
    return () => {
      pending.current = null;
    };
  }, [cohortId]);

  return async (status, continueTo) => {
    if (pending.current) return;
    setFailureMsg(false);
    setSuccessMsg(false);
    const body = { ...values, userID, [`section${section}Status`]: status };
    const request = saveQuestionnaireSection(`/api/questionnaire/${endpoint}/${cohortId}`, body);
    pending.current = request;
    let result;
    try {
      result = await request;
    } catch {
      if (pending.current === request) {
        pending.current = null;
        setFailureMsg(true);
      }
      return;
    }
    // A save that finished after leaving the form must not change the active cohort.
    if (pending.current !== request) return;
    pending.current = null;

    dispatch(setHasUnsavedChanges(false));
    dispatch(setFormStatus(status));
    dispatch(actions.sectionActions.setSectionStatus(section, status));

    // Section A names the draft and its metadata differently from the other sections.
    const info = result.newCohortInfo ?? result.data;
    if (info?.investigators) dispatch(actions.cohortActions.setInvestigators(info.investigators));
    if (info?.status) dispatch({ type: "SET_COHORT_STATUS", value: info.status });
    const draftId = info?.newCohortID ?? info?.duplicated_cohort_id;
    if (draftId && +draftId !== +cohortId) {
      for (const item of info.sectionStatusList ?? []) {
        dispatch(actions.sectionActions.setSectionStatus(item.page_code, item.status));
      }
      dispatch(actions.cohortIDAction.setCohortId(draftId));
      dispatch(fetchCohort(draftId));
      navigateToCohort(draftId);
    } else if (info) {
      dispatch(fetchCohort(cohortId));
    }

    if (continueTo) sectionPicker(continueTo);
    else setSuccessMsg(true);
  };
}
