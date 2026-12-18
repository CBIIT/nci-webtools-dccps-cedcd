import React, { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import Unauthorized from "../Unauthorized/Unauthorized";
import ResourceNotFound from "../ResourceNotFound/ResourceNotFound";
import RequireAuthorization from "../RequireAuthorization/RequireAuthorization";
import "./pageStyles";
import "./MainContent.css";

// Pages are loaded on demand, so each route (and the libraries only it uses) gets its own chunk.
const Home = lazy(() => import("../Home/Home"));
const Details = lazy(() => import("../Details/Details"));
const Enrollment = lazy(() => import("../Enrollment/Enrollment"));
const Cancer = lazy(() => import("../Cancer/Cancer"));
const Biospecimen = lazy(() => import("../Biospecimen/Biospecimen"));
const About = lazy(() => import("../About/About"));
const Information = lazy(() => import("../Information/Information"));
const Contact = lazy(() => import("../Contact/Contact"));
const Questionnaire = lazy(() => import("../Questionnaire/Questionnaire"));
const ManageCohort = lazy(() => import("../Admin/ManageCohort"));
const NewCohort = lazy(() => import("../Admin/AddNewCohort"));
const EditCohort = lazy(() => import("../EditCohort/EditCohort"));
const SelectCohort = lazy(() => import("../SelectCohort/SelectCohort"));
const ManageUser = lazy(() => import("../Admin/ManageUser"));
const EditUser = lazy(() => import("../Admin/EditUser"));
const CohortActivity = lazy(() => import("../Admin/CohortActivity"));

// Paths are relative to the router basename ("" or "/cedcd", see src/basename.js). Matching is exact
// unless a path ends in "/*"; those are the routes that weren't `exact` in react-router 5.
// `resetKey` changes when a nav tab or home card is clicked. Home and Details were remounted on every
// such click in react-router 5 (inline `component` functions), so they still are.
export default function MainContent({ onClickLink, resetKey }) {
  const admin = (element) => <RequireAuthorization role="SystemAdmin">{element}</RequireAuthorization>;
  const cohortOwner = (element) => (
    <RequireAuthorization role={["SystemAdmin", "CohortAdmin"]}>{element}</RequireAuthorization>
  );

  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Home key={resetKey} onClickLink={onClickLink} />} />
        <Route path="/home/*" element={<Home key={resetKey} onClickLink={onClickLink} />} />
        <Route path="/select/*" element={<Details key={resetKey} />} />
        <Route path="/enrollment" element={<Enrollment />} />
        <Route path="/cancer" element={<Cancer />} />
        <Route path="/biospecimen" element={<Biospecimen />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/cohort/questionnaire" element={cohortOwner(<SelectCohort />)} />
        <Route path="/cohort/questionnaire/:id" element={cohortOwner(<Questionnaire />)} />
        <Route path="/cohort" element={<Information />} />
        <Route path="/admin/managecohort" element={admin(<ManageCohort />)} />
        <Route path="/admin/viewcohort/:id" element={admin(<Questionnaire isReadOnly />)} />
        <Route path="/admin/manageuser" element={admin(<ManageUser />)} />
        <Route path="/admin/newcohort" element={admin(<NewCohort />)} />
        <Route path="/admin/editcohort" element={admin(<EditCohort />)} />
        <Route path="/admin/newuser" element={admin(<EditUser isNew={true} />)} />
        <Route path="/admin/edituser/:id" element={admin(<EditUser isNew={false} />)} />
        <Route path="/admin/activitylog/:abbreviation" element={admin(<CohortActivity />)} />
        <Route path="/unauthorized/*" element={<Unauthorized />} />
        <Route path="*" element={<ResourceNotFound />} />
      </Routes>
    </Suspense>
  );
}
