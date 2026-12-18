// The stylesheets of the lazily loaded pages (see MainContent.jsx), in the order they loaded before the
// pages were split out. Many of them hold global rules that other pages rely on, so they stay in the main
// bundle and apply on every page, as before. pageStyles.test.js checks that this list stays complete.
import "../Home/Home.css";
import "../PageSummary/PageSummary.css";
import "../Paging/Paging.css";
import "../TableHeader/TableHeader.css";
import "../Details/Details.css";
import "../SelectBox/SelectBox.css";
import "../GenderList/GenderList.css";
import "../Tooltip/Tooltip.scss";
import "../Details/FloatingSubmit.css";
import "../Enrollment/Enrollment.css";
import "../Cancer/Cancer.css";
import "../controls/collapsable-panels/collapsable-panels.scss";
import "../Biospecimen/Biospecimen.css";
import "../About/About.css";
import "../Information/Information.css";
import "../Contact/Contact.css";
import "../QuestionnaireHeader/QuestionnaireHeader.css";
import "react-datepicker/dist/react-datepicker.css";
import "../CohortForm/Investigator/Investigator.css";
import "../Snackbar/Snackbar.scss";
import "../controls/modal/fileModal.scss";
import "../CohortForm/CohortForm.scss";
import "../EnrollmentCounts/EnrollmentCounts.css";
import "../CancerInfoForm/CancerInfoForm.css";
import "../MortalityForm/MortalityForm.css";
import "../Admin/TableHeaderManageCohort.css";
import "../Admin/ManageCohort.css";
import "../Admin/AddNewCohort.css";
import "../EditCohort/EditCohort.css";
