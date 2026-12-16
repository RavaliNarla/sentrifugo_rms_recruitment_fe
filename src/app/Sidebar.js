import React from "react";
import { NavLink } from "react-router-dom";
import { useSelector } from "react-redux";
import logo from "../assets/sagar-logo.png";
import { clearAllReturnContexts } from "../shared/workflowContext";

/**
 * Vertical nav, styled after the Sagar Cement Learning Hub sidebar: a green
 * gradient rail with a logo chip at top, section-labelled nav groups, and a
 * footer showing the signed-in user's role. Items are shown/hidden per the
 * signed-in user's privileges (same privilege flags PrivilegeRoute checks).
 */
const Sidebar = () => {
  const user = useSelector((state) => state.user);
  const privileges = user.privileges || {};

  const showCandidateWorkflow =
    privileges.CandidatePool || privileges.InterviewPool || privileges.CompensationPool || privileges.OfferPool;
  const showRequisitionApprovals = !!privileges.RequisitionApprovals;
  const showOfferApprovals = !!privileges.OfferApprovals;

  return (
    <aside className="sidebar">
      <NavLink to="/dashboard" className="sidebar-brand" onClick={clearAllReturnContexts}>
        <img src={logo} alt="Sagar Recruitment Hub" className="sidebar-logo" />
      </NavLink>

      <nav
        className="sidebar-nav"
        onClick={(e) => {
          // Manual left-nav leave: drop any pending list→detail return context.
          if (e.target.closest("a")) clearAllReturnContexts();
        }}
      >
        {privileges.Dashboard && (
          <>
            <div className="nav-label">Recruitment</div>
            <NavLink to="/dashboard" className={({ isActive }) => (isActive ? "active" : "")}>
              <i className="bi bi-grid-1x2-fill" />
              <span className="label">Dashboard</span>
            </NavLink>
          </>
        )}
        {privileges.JobPostings && (
          <NavLink to="/job-postings" className={({ isActive }) => (isActive ? "active" : "")}>
            <i className="bi bi-briefcase-fill" />
            <span className="label">Job Postings</span>
          </NavLink>
        )}
        {showCandidateWorkflow && (
          <NavLink to="/candidate-workflow" className={({ isActive }) => (isActive ? "active" : "")}>
            <i className="bi bi-people-fill" />
            <span className="label">Candidate Management</span>
          </NavLink>
        )}
        {privileges.CommitteeManagement && (
          <NavLink to="/committee-management" className={({ isActive }) => (isActive ? "active" : "")}>
            <i className="bi bi-diagram-3-fill" />
            <span className="label">Panel Management</span>
          </NavLink>
        )}

        {(showRequisitionApprovals || showOfferApprovals) && (
          <>
            <div className="nav-label">Approvals</div>
            {showRequisitionApprovals && (
              <NavLink to="/approvals" className={({ isActive }) => (isActive ? "active" : "")}>
                <i className="bi bi-check2-square" />
                <span className="label">Requisition Approvals</span>
              </NavLink>
            )}
            {showOfferApprovals && (
              <NavLink to="/offer-approvals" className={({ isActive }) => (isActive ? "active" : "")}>
                <i className="bi bi-envelope-paper-fill" />
                <span className="label">Offer Approvals</span>
              </NavLink>
            )}
          </>
        )}

        {privileges.Interview && (
          <>
            <div className="nav-label">Interviews</div>
            <NavLink to="/interviewer" className={({ isActive }) => (isActive ? "active" : "")}>
              <i className="bi bi-person-video3" />
              <span className="label">My Interview Schedule</span>
            </NavLink>
          </>
        )}

        {(privileges.Admin || privileges.MasterData) && (
          <>
            <div className="nav-label">Administration</div>
            {privileges.Admin && (
              <NavLink to="/admin/users" className={({ isActive }) => (isActive ? "active" : "")}>
                <i className="bi bi-person-badge-fill" />
                <span className="label">Users</span>
              </NavLink>
            )}
            {privileges.MasterData && (
              <>
                <NavLink to="/admin/departments" className={({ isActive }) => (isActive ? "active" : "")}>
                  <i className="bi bi-building" />
                  <span className="label">Departments</span>
                </NavLink>
                <NavLink to="/admin/locations" className={({ isActive }) => (isActive ? "active" : "")}>
                  <i className="bi bi-geo-alt-fill" />
                  <span className="label">Locations</span>
                </NavLink>
                <NavLink to="/admin/position-titles" className={({ isActive }) => (isActive ? "active" : "")}>
                  <i className="bi bi-award-fill" />
                  <span className="label">Position Titles</span>
                </NavLink>
                <NavLink to="/admin/education-qualifications" className={({ isActive }) => (isActive ? "active" : "")}>
                  <i className="bi bi-mortarboard-fill" />
                  <span className="label">Education Qualifications</span>
                </NavLink>
                <NavLink to="/admin/specializations" className={({ isActive }) => (isActive ? "active" : "")}>
                  <i className="bi bi-mortarboard" />
                  <span className="label">Specializations</span>
                </NavLink>
                <NavLink to="/admin/certifications" className={({ isActive }) => (isActive ? "active" : "")}>
                  <i className="bi bi-patch-check-fill" />
                  <span className="label">Certifications</span>
                </NavLink>
              </>
            )}
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        © 2021, Sagar Cement. All rights reserved. Powered by Sagarsoft
      </div>
    </aside>
  );
};

export default Sidebar;
