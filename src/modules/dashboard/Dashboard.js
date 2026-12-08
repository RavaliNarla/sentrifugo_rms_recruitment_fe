import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import recruiterApiService from "../../core/recruiterApiService";
import "../jobPosting/JobPostings.css";

const QUICK_ACCESS = [
  { to: "/job-postings", privilege: "JobPostings", icon: "bi-briefcase-fill", label: "Job Postings", desc: "Requisitions & positions" },
  { to: "/candidate-workflow", anyPrivilege: ["CandidatePool", "InterviewPool", "CompensationPool", "OfferPool"], icon: "bi-people-fill", label: "Candidate Management", desc: "Screening to offer" },
  { to: "/committee-management", privilege: "CommitteeManagement", icon: "bi-diagram-3-fill", label: "Panel Management", desc: "Panels & schedules" },
  { to: "/approvals", privilege: "RequisitionApprovals", icon: "bi-check2-square", label: "Requisition Approvals", desc: "Requisition sign-off" },
  { to: "/offer-approvals", privilege: "OfferApprovals", icon: "bi-envelope-check", label: "Offer Approvals", desc: "Offer letter sign-off" },
  { to: "/interviewer", privilege: "Interview", icon: "bi-person-video3", label: "My Interviews", desc: "Score candidates" },
  { to: "/admin/users", privilege: "Admin", icon: "bi-people", label: "Users", desc: "Manage users" },
  { to: "/admin/departments", privilege: "MasterData", icon: "bi-building", label: "Master data", desc: "Departments & more" },
];

/** SCL_38: tip under Quick access, matched to what that login can actually do. */
const roleTip = (privileges = {}) => {
  const canApprove = !!(privileges.RequisitionApprovals || privileges.OfferApprovals);
  if (canApprove && (privileges.Admin || privileges.MasterData)) {
    const adminBits = [
      privileges.Admin ? "users" : null,
      privileges.MasterData ? "master data" : null,
    ].filter(Boolean).join(" and ");
    return `Use the navigation on the left to approve pending items and to manage ${adminBits}.`;
  }
  if (canApprove) {
    if (privileges.RequisitionApprovals && privileges.OfferApprovals) {
      return "Use the navigation on the left to review and approve pending requisitions and offer letters.";
    }
    if (privileges.RequisitionApprovals) {
      return "Use the navigation on the left to review and approve pending requisitions.";
    }
    return "Use the navigation on the left to review and approve pending offer letters.";
  }
  if (privileges.JobPostings || privileges.CandidatePool || privileges.OfferPool) {
    return "Use the navigation on the left to manage job postings, candidates, interviews, and offers.";
  }
  if (privileges.Interview) {
    return "Use the navigation on the left to view your scheduled interviews and submit candidate scores.";
  }
  if (privileges.Admin && privileges.MasterData) {
    return "Use the navigation on the left to manage users and master data such as departments, locations, and certifications.";
  }
  if (privileges.Admin) {
    return "Use the navigation on the left to manage RMS users and their privileges.";
  }
  if (privileges.MasterData) {
    return "Use the navigation on the left to manage master data such as departments, locations, position titles, and certifications.";
  }
  if (privileges.CommitteeManagement) {
    return "Use the navigation on the left to manage interview panels and schedules.";
  }
  return "Use the navigation on the left to explore the sections available for your account.";
};

const METRICS = [
  { key: "TOTAL_REQUISITIONS", label: "Total Requisitions", field: "totalRequisitions", icon: "bi-file-earmark-text", colorClass: "stat-icon-neutral" },
  { key: "REQUISITIONS_PENDING_APPROVAL", label: "Requisitions Pending Approval", field: "pendingApprovalRequisitions", icon: "bi-hourglass-split", colorClass: "stat-icon-warn" },
  { key: "APPROVED", label: "Approved Requisitions", field: "approvedRequisitions", icon: "bi-check-circle", colorClass: "stat-icon-completed" },
  { key: "FULFILLED", label: "Fulfilled Requisitions", field: "fulfilledRequisitions", icon: "bi-flag-fill", colorClass: "stat-icon-progress" },
  { key: "TOTAL_CANDIDATES", label: "Total Candidates", field: "totalCandidates", icon: "bi-people", colorClass: "stat-icon-neutral" },
  { key: "SHORTLISTED", label: "Shortlisted", field: "shortlistedCandidates", icon: "bi-star-fill", colorClass: "stat-icon-warn" },
  { key: "SCHEDULED", label: "Scheduled for Interview", field: "scheduledCandidates", icon: "bi-calendar-event", colorClass: "stat-icon-progress" },
  { key: "QUALIFIED", label: "Qualified", field: "qualifiedCandidates", icon: "bi-award-fill", colorClass: "stat-icon-completed" },
  { key: "OFFERS_PENDING_APPROVAL", label: "Offers Pending Approval", field: "pendingApprovalOffers", icon: "bi-hourglass-split", colorClass: "stat-icon-warn" },
  { key: "OFFERS_SENT", label: "Offers Sent", field: "offersSent", icon: "bi-envelope-paper-fill", colorClass: "stat-icon-purple" },
];

const StatTile = ({ label, value, icon, colorClass, onClick }) => (
  <button type="button" className="stat-tile-v2 stat-tile-clickable" onClick={onClick} title={`View ${label} details`}>
    <div>
      <div className="stat-num-v2">{value ?? "-"}</div>
      <div className="stat-label-v2">{label}</div>
    </div>
    <div className={`stat-icon-v2 ${colorClass}`}>
      <i className={`bi ${icon}`} />
    </div>
  </button>
);

const DashboardDetailModal = ({ open, loading, detail, onClose }) => {
  if (!open) return null;
  const columns = detail?.columns || [];
  const rows = detail?.rows || [];
  return (
    <div className="modal show d-block" tabIndex={-1} style={{ background: "rgba(0,0,0,0.45)" }} onClick={onClose}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content">
          <div className="modal-header">
            <div>
              <h5 className="modal-title mb-0">{detail?.title || "Details"}</h5>
              <div className="text-muted fs-13">
                {loading ? "Loading records…" : `${rows.length} record${rows.length === 1 ? "" : "s"}`}
              </div>
            </div>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body">
            {loading ? (
              <div className="text-muted py-5 text-center">
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                Loading…
              </div>
            ) : rows.length === 0 ? (
              <div className="text-muted py-5 text-center">No records for this metric.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered table-hover align-middle mb-0 approval-history-table">
                  <thead>
                    <tr>
                      <th style={{ width: 60 }}>S.No</th>
                      {columns.map((col) => <th key={col}>{col}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        {columns.map((col) => <td key={col}>{row[col] ?? "-"}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const user = useSelector((state) => state.user);
  const privileges = user.privileges || {};
  const [summary, setSummary] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    if (!privileges.JobPostings) return;
    recruiterApiService.getDashboardSummary()
      .then((res) => setSummary(res.data.data))
      .catch(() => setSummary(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [privileges.JobPostings]);

  const openMetric = async (metric) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail({ title: metric.label, columns: [], rows: [] });
    try {
      const res = await recruiterApiService.getDashboardDetails(metric.key);
      setDetail(res.data.data);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to load metric details");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const quickAccessItems = QUICK_ACCESS.filter((item) => {
    if (item.privilege) return !!privileges[item.privilege];
    if (item.anyPrivilege) return item.anyPrivilege.some((p) => privileges[p]);
    return false;
  });

  const requisitionMetrics = METRICS.slice(0, 4);
  const candidateMetrics = METRICS.slice(4, 8);
  const offerMetrics = METRICS.slice(8); // Offers Pending Approval + Offers Sent

  return (
    <div>
      {quickAccessItems.length > 0 && (
        <>
          <div className="section-title-mini">Quick access</div>
          <div className="row g-3 mb-3">
            {quickAccessItems.map((item) => (
              <div className="col-6 col-md-4 col-lg-2" key={item.to}>
                <Link to={item.to} className="app-card qa-card">
                  <span className="qa-icon"><i className={`bi ${item.icon}`} /></span>
                  <span className="fw-bold">{item.label}</span>
                  <span className="qa-desc">{item.desc}</span>
                  {item.tip && <span className="qa-tip">{item.tip}</span>}
                </Link>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="app-card mb-4">
        <p className="text-muted m-0">{roleTip(privileges)}</p>
      </div>

      {summary && (
        <>
          <div className="section-title-mini">Recruitment overview</div>
          <p className="text-muted fs-13 mb-2">Click a metric to view the underlying records.</p>
          <div className="stat-row-v2 mb-4">
            {requisitionMetrics.map((m) => (
              <StatTile
                key={m.key}
                label={m.label}
                value={summary[m.field]}
                icon={m.icon}
                colorClass={m.colorClass}
                onClick={() => openMetric(m)}
              />
            ))}
          </div>
          <div className="stat-row-v2">
            {candidateMetrics.map((m) => (
              <StatTile
                key={m.key}
                label={m.label}
                value={summary[m.field]}
                icon={m.icon}
                colorClass={m.colorClass}
                onClick={() => openMetric(m)}
              />
            ))}
          </div>
          <div className="stat-row-v2 mt-3" style={{ gridTemplateColumns: "repeat(2, 1fr)", maxWidth: 520 }}>
            {offerMetrics.map((m) => (
              <StatTile
                key={m.key}
                label={m.label}
                value={summary[m.field]}
                icon={m.icon}
                colorClass={m.colorClass}
                onClick={() => openMetric(m)}
              />
            ))}
          </div>
        </>
      )}

      <DashboardDetailModal
        open={detailOpen}
        loading={detailLoading}
        detail={detail}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  );
};

export default Dashboard;
