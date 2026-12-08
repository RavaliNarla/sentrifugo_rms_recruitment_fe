import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import PrivateRoute from "./PrivateRoute";
import PrivilegeRoute from "./PrivilegeRoute";
import Layout from "./Layout";
import Unauthorized from "../modules/auth/Unauthorized";
import HrmsEntry from "../modules/auth/HrmsEntry";
import Dashboard from "../modules/dashboard/Dashboard";
import JobPostings from "../modules/jobPosting/JobPostings";
import CreateRequisition from "../modules/jobPosting/CreateRequisition";
import AddPosition from "../modules/jobPosting/AddPosition";
import Approvals from "../modules/approvals/Approvals";
import OfferApprovals from "../modules/offerApprovals/OfferApprovals";
import CandidateWorkflow from "../modules/candidateWorkflow/CandidateWorkflow";
import ScheduleInterviewPage from "../modules/candidateWorkflow/ScheduleInterviewPage";
import CommitteeManagement from "../modules/committeeManagement/CommitteeManagement";
import InterviewerSchedule from "../modules/interviewer/InterviewerSchedule";
import UsersPage from "../modules/admin/UsersPage";
import DepartmentsPage from "../modules/admin/DepartmentsPage";
import LocationsPage from "../modules/admin/LocationsPage";
import PositionTitlesPage from "../modules/admin/PositionTitlesPage";
import EducationQualificationsPage from "../modules/admin/EducationQualificationsPage";
import SpecializationsPage from "../modules/admin/SpecializationsPage";
import CertificationsPage from "../modules/admin/CertificationsPage";

function withLayout(element) {
  return <Layout>{element}</Layout>;
}

function App() {
  return (
    <>
      <ToastContainer position="top-right" autoClose={3000} />
      <Routes>
        {/* Login.js stays in the repo. Direct password sign-in is not a route anymore. */}
        <Route path="/login" element={<Navigate to="/unauthorized" replace />} />
        <Route path="/hrms-entry" element={<HrmsEntry />} />
        <Route path="/sagarsoft/login" element={<Navigate to="/unauthorized" replace />} />
        <Route path="/sagarsoft/*" element={<Navigate to="/unauthorized" replace />} />
        <Route path="/unauthorized" element={<Unauthorized />} />

        <Route path="/dashboard" element={<PrivateRoute>{withLayout(<Dashboard />)}</PrivateRoute>} />

        <Route
          path="/job-postings"
          element={
            <PrivateRoute>
              <PrivilegeRoute privilege="JobPostings">{withLayout(<JobPostings />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />
        <Route
          path="/job-postings/create-requisition"
          element={
            <PrivateRoute>
              {/* Also reachable read-only from Requisition Approvals, so L1/L2 approvers without JobPostings need access too. */}
              <PrivilegeRoute privilegesRequired={["JobPostings", "RequisitionApprovals", "L1Approval", "L2Approval", "L3Approval"]}>{withLayout(<CreateRequisition />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />
        <Route
          path="/job-postings/:requisitionId/add-position"
          element={
            <PrivateRoute>
              {/* Also reachable read-only from Requisition Approvals, so L1/L2 approvers without JobPostings need access too. */}
              <PrivilegeRoute privilegesRequired={["JobPostings", "RequisitionApprovals", "L1Approval", "L2Approval", "L3Approval"]}>{withLayout(<AddPosition />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />

        <Route
          path="/approvals"
          element={
            <PrivateRoute>
              <PrivilegeRoute privilege="RequisitionApprovals">{withLayout(<Approvals />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />

        <Route
          path="/offer-approvals"
          element={
            <PrivateRoute>
              <PrivilegeRoute privilege="OfferApprovals">{withLayout(<OfferApprovals />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />

        <Route
          path="/candidate-workflow"
          element={
            <PrivateRoute>
              <PrivilegeRoute
                privilegesRequired={["CandidatePool", "InterviewPool", "CompensationPool", "OfferPool"]}
              >
                {withLayout(<CandidateWorkflow />)}
              </PrivilegeRoute>
            </PrivateRoute>
          }
        />
        <Route
          path="/candidate-workflow/schedule-interview"
          element={
            <PrivateRoute>
              <PrivilegeRoute privilegesRequired={["CandidatePool", "InterviewPool"]}>
                {withLayout(<ScheduleInterviewPage />)}
              </PrivilegeRoute>
            </PrivateRoute>
          }
        />

        <Route
          path="/committee-management"
          element={
            <PrivateRoute>
              <PrivilegeRoute privilege="CommitteeManagement">{withLayout(<CommitteeManagement />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />

        <Route
          path="/interviewer"
          element={
            <PrivateRoute>
              <PrivilegeRoute privilege="Interview">{withLayout(<InterviewerSchedule />)}</PrivilegeRoute>
            </PrivateRoute>
          }
        />

        <Route
          path="/admin/users"
          element={<PrivateRoute><PrivilegeRoute privilege="Admin">{withLayout(<UsersPage />)}</PrivilegeRoute></PrivateRoute>}
        />
        <Route
          path="/admin/departments"
          element={<PrivateRoute><PrivilegeRoute privilege="MasterData">{withLayout(<DepartmentsPage />)}</PrivilegeRoute></PrivateRoute>}
        />
        <Route
          path="/admin/locations"
          element={<PrivateRoute><PrivilegeRoute privilege="MasterData">{withLayout(<LocationsPage />)}</PrivilegeRoute></PrivateRoute>}
        />
        <Route
          path="/admin/position-titles"
          element={<PrivateRoute><PrivilegeRoute privilege="MasterData">{withLayout(<PositionTitlesPage />)}</PrivilegeRoute></PrivateRoute>}
        />
        <Route
          path="/admin/education-qualifications"
          element={<PrivateRoute><PrivilegeRoute privilege="MasterData">{withLayout(<EducationQualificationsPage />)}</PrivilegeRoute></PrivateRoute>}
        />
        <Route
          path="/admin/specializations"
          element={<PrivateRoute><PrivilegeRoute privilege="MasterData">{withLayout(<SpecializationsPage />)}</PrivilegeRoute></PrivateRoute>}
        />
        <Route
          path="/admin/certifications"
          element={<PrivateRoute><PrivilegeRoute privilege="MasterData">{withLayout(<CertificationsPage />)}</PrivilegeRoute></PrivateRoute>}
        />

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
}

export default App;
