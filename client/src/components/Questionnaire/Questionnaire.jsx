import React, { useEffect, useState } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useLocation, useParams } from "react-router-dom";
import QuestionnaireHeader from "../QuestionnaireHeader/QuestionnaireHeader";
import { LeavePageDialog } from "../RoutedApp/LeavePagePrompt";
import Unauthorized from "../Unauthorized/Unauthorized";
import { fetchCohort } from "../../reducers/cohort";
import { initializeLookup } from "../../reducers/lookupReducer";
import SelectCohort from "../SelectCohort/SelectCohort";
import CohortForm from "../CohortForm/CohortForm";
import EnrollmentCountsForm from "../EnrollmentCounts/EnrollmentCountsForm";
import MajorContentForm from "../MajorContentForm/MajorContentForm";
import CancerInfoForm from "../CancerInfoForm/CancerInfoForm";
import MortalityForm from "../MortalityForm/MortalityForm";
import SpecimenForm from "../SpecimenForm/SpecimenForm";
import DataLinkageForm from "../DataLinkageForm/DataLinkageForm";
import allactions from "../../actions";

const Questionnaire = ({ ...props }) => {
  const dispatch = useDispatch();
  const userSession = useSelector((state) => state.user);
  const cohort = useSelector((state) => state.cohort);
  const [current, setCurrent] = useState("A");
  const [pendingSection, setPendingSection] = useState(null);
  const store = useStore();
  const readOnly = props.isReadOnly || /review|submitted/i.test(cohort.status);
  const selectSection = (section) => {
    if (section === current) return;
    if (!readOnly && store.getState().unsavedChangesReducer) setPendingSection(section);
    else setCurrent(section);
  };
  const location = useLocation();
  const { id } = useParams();

  const isAuthorized = userSession && (userSession.role === "CohortAdmin" || userSession.role === "SystemAdmin");
  const hasAccess =
    userSession && (userSession.role === "SystemAdmin" || (userSession.cohorts || []).map((c) => +c.id).includes(+id));
  const Content = {
    A: CohortForm,
    B: EnrollmentCountsForm,
    C: MajorContentForm,
    D: CancerInfoForm,
    E: MortalityForm,
    F: DataLinkageForm,
    G: SpecimenForm,
  }[current];

  useEffect(() => {
    if (id) {
      if (!cohort || !cohort.id || +cohort.id !== +id) {
        dispatch(fetchCohort(+id));
      }
      dispatch(initializeLookup());
      dispatch(allactions.cohortIDAction.setCohortId(+id));
    }
  }, [location, id]);

  if (!isAuthorized) return <Unauthorized />;
  else if (!hasAccess) return <SelectCohort />;

  return (
    <div className="w-100">
      <QuestionnaireHeader activeSection={current} handler={selectSection} isReadOnly={props.isReadOnly} />
      <LeavePageDialog
        show={!!pendingSection}
        message="You have unsaved changes. Discard them and leave this section?"
        cancel={() => setPendingSection(null)}
        confirm={() => {
          setCurrent(pendingSection);
          setPendingSection(null);
        }}
      />
      <Content
        key={location.state?.draftFrom ?? +id}
        isReadOnly={readOnly}
        sectionPicker={selectSection}
        cohortId={+id}
      />
    </div>
  );
};

export default Questionnaire;
