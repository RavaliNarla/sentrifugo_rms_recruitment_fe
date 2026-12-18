import React, { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import recruiterApiService from "../../../core/recruiterApiService";
import SearchableSelect from "../../../shared/SearchableSelect";
import masterApiService from "../../../core/masterApiService";
import Pagination from "../../../shared/Pagination";
import PdfViewerModal from "../../../shared/PdfViewerModal";
import { formatDate, formatIstDateTime } from "../../../shared/dateFormat";
import { useFilePreview } from "../../../shared/useFilePreview";
import DateInput from "../../../shared/DateInput";
import "../../jobPosting/JobPostings.css";

const OFFER_STATUS_PILL = {
  GENERATED: "status-pill-secondary",
  L1_PENDING: "status-pill-warning",
  L2_PENDING: "status-pill-warning",
  L3_PENDING: "status-pill-warning",
  L1_REJECTED: "status-pill-danger",
  L2_REJECTED: "status-pill-danger",
  L3_REJECTED: "status-pill-danger",
  SENT: "status-pill-info",
  ACCEPTED: "status-pill-success",
  SENT_TO_ONBOARDING: "status-pill-info",
  REJECTED: "status-pill-danger",
  EXPIRED: "status-pill-secondary",
};

const OFFER_STATUS_LABELS = {
  GENERATED: "GENERATED",
  L1_PENDING: "L1 PENDING",
  L2_PENDING: "L2 PENDING",
  L3_PENDING: "L3 PENDING",
  L1_REJECTED: "L1 REJECTED",
  L2_REJECTED: "L2 REJECTED",
  L3_REJECTED: "L3 REJECTED",
  SENT: "OFFER LETTER SENT",
  ACCEPTED: "OFFER ACCEPTED",
  SENT_TO_ONBOARDING: "SENT TO ONBOARDING",
  REJECTED: "OFFER REJECTED",
  EXPIRED: "EXPIRED",
};

// Offer Pool status filter: offer status, plus candidates with no offer generated yet.
const OFFER_FILTER_OPTIONS = [
  { value: "NOT_GENERATED", label: "Not Generated" },
  ...["GENERATED", "L1_PENDING", "L2_PENDING", "L3_PENDING", "L1_REJECTED", "L2_REJECTED", "L3_REJECTED", "SENT", "ACCEPTED", "SENT_TO_ONBOARDING", "REJECTED", "EXPIRED"]
    .map((s) => ({ value: s, label: OFFER_STATUS_LABELS[s] || s.replace(/_/g, " ") })),
];

export const getOfferStatusLabel = (status) =>
  OFFER_STATUS_LABELS[status] || (status ? String(status).replace(/_/g, " ") : "-");

/** Same "09-09-2026 12.45pm" format as Job Postings approval history — always IST. */
const formatApprovalDateTime = formatIstDateTime;

// SCL_39: Accept Before Date must be a future date.
const tomorrowStr = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
};

// Joining Date must be after Accept Before Date.
const dayAfter = (dateStr) => {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
};

// SCL_41: selectable until candidate accepts or rejects (SENT can be regenerated/resent).
// L1_PENDING/L2_PENDING are also locked - an offer already submitted for approval can't be
// silently regenerated out from under the approver; it must be decided (or rejected) first.
// SENT_TO_ONBOARDING is terminal for generate; ACCEPTED is selectable only for Send to Onboarding.
const LOCKED_OFFER_STATUSES = ["ACCEPTED", "SENT_TO_ONBOARDING", "REJECTED", "L1_PENDING", "L2_PENDING", "L3_PENDING"];

const OfferPoolTab = ({ positionId, isActive }) => {
  const [candidates, setCandidates] = useState([]);
  const [offers, setOffers] = useState({});
  const [templateId, setTemplateId] = useState("");
  const [acceptBeforeDate, setAcceptBeforeDate] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [selected, setSelected] = useState([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingOnboarding, setSendingOnboarding] = useState(false);
  const [previewHtml, setPreviewHtml] = useState(null);
  const [errors, setErrors] = useState({});
  const [generatedInfo, setGeneratedInfo] = useState(null);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const filePreview = useFilePreview();
  const [historyModal, setHistoryModal] = useState({ show: false, candidate: null, rows: [], loading: false });

  // Approval history exists only once the offer has been submitted (anything past GENERATED).
  const hasApprovalHistory = (offer) => !!offer && offer.status !== "GENERATED";

  const openApprovalHistory = async (candidate, offer) => {
    setHistoryModal({ show: true, candidate, rows: [], loading: true });
    try {
      const res = await recruiterApiService.getOfferApprovalHistory(offer.id);
      setHistoryModal({ show: true, candidate, rows: res.data.data || [], loading: false });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load approval history");
      setHistoryModal({ show: true, candidate, rows: [], loading: false });
    }
  };

  const closeApprovalHistory = () => setHistoryModal({ show: false, candidate: null, rows: [], loading: false });

  // Client uses a single Formal offer letter — auto-pick it (no template dropdown).
  const pickDefaultTemplateId = (list) => {
    if (!list || list.length === 0) return "";
    const formal = list.find((t) => /formal/i.test(t.name || ""));
    return (formal || list[0]).id;
  };

  useEffect(() => {
    masterApiService.getOfferTemplates().then((res) => {
      const list = res.data.data || [];
      setTemplateId(pickDefaultTemplateId(list));
    });
  }, []);

  const load = async (silent) => {
    if (!silent) setLoading(true);
    try {
      const res = await recruiterApiService.searchCandidates({
        positionId, statuses: ["MOVED_TO_OFFER"], page, size, searchText, offerStatus: statusFilter || undefined,
      });
      const content = res.data.data.content || [];
      setCandidates(content);
      setTotalPages(res.data.data.totalPages || 0);

      const offerResults = await Promise.all(
        content.map((c) => recruiterApiService.getOfferByCandidate(c.id).then((r) => [c.id, r.data.data]).catch(() => [c.id, null]))
      );
      const offerMap = {};
      offerResults.forEach(([id, offer]) => { offerMap[id] = offer; });
      setOffers(offerMap);
    } catch (e) {
      toast.error("Failed to load offer pool");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isActive) return;
    load();
    setSelected([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionId, page, size, statusFilter]);

  // Clear the selection and filter fields when navigating away to another tab - since this
  // tab now stays mounted (to avoid a reload flicker on revisit), they would otherwise persist.
  // On the other hand, silently re-fetch (no loading flash) when revisiting - a candidate may
  // have just been moved in here from another tab (e.g. Compensation Section) while we were away.
  const prevIsActiveRef = useRef(isActive);
  useEffect(() => {
    if (!isActive) {
      setSelected([]);
      setAcceptBeforeDate("");
      setJoiningDate("");
      setErrors({});
      setSearchText("");
      setStatusFilter("");
    } else if (!prevIsActiveRef.current) {
      load(true);
    }
    prevIsActiveRef.current = isActive;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  // Only reload on a genuine searchText change, not on mount (compares actual values rather
  // than a "have I run before" flag, so it stays correct under StrictMode's double-invoke too).
  const prevSearchTextRef = useRef(searchText);
  useEffect(() => {
    if (prevSearchTextRef.current === searchText) return;
    prevSearchTextRef.current = searchText;
    const timeout = setTimeout(() => {
      setPage(0);
      load();
    }, 400);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const isAcceptedForOnboarding = (offer) =>
    !!offer && offer.status === "ACCEPTED" && !offer.sentToOnboarding && !offer.hrmsOnboardingId;

  /** Eligible for Generate / regenerate (ACCEPTED stays locked for that path). */
  const canSelectForGenerate = (c) => {
    const offer = offers[c.id];
    return !offer || !LOCKED_OFFER_STATUSES.includes(offer.status);
  };

  /** Checkbox: generate-eligible rows, plus ACCEPTED not yet sent to HRMS onboarding. */
  const canSelect = (c) => canSelectForGenerate(c) || isAcceptedForOnboarding(offers[c.id]);

  const clearFilters = () => {
    setSearchText("");
    setStatusFilter("");
    setPage(0);
  };

  const toggleSelect = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // SCL_36: template-only preview with placeholders when no candidate is selected.
  const handlePreview = async () => {
    if (!templateId) {
      toast.error("Offer template is not available");
      return;
    }
    try {
      const res = await recruiterApiService.previewOffer({
        candidateId: selected[0] || null,
        templateId,
        acceptBeforeDate: acceptBeforeDate || null,
        joiningDate: joiningDate || null,
      });
      setPreviewHtml(res.data.data);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to preview offer");
    }
  };

  const validateGenerate = () => {
    const next = {};
    if (!templateId) next.templateId = "Offer template is not available";
    if (!acceptBeforeDate) {
      next.acceptBeforeDate = "Accept Before Date is required";
    } else if (acceptBeforeDate <= new Date().toISOString().split("T")[0]) {
      next.acceptBeforeDate = "Accept Before Date must be a future date";
    }
    if (!joiningDate) {
      next.joiningDate = "Joining Date is required";
    } else if (acceptBeforeDate && joiningDate <= acceptBeforeDate) {
      next.joiningDate = "Joining Date must be after the Accept Before Date";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleGenerate = async () => {
    if (!validateGenerate()) return;
    const generateIds = selected.filter((id) => {
      const offer = offers[id];
      return !offer || !LOCKED_OFFER_STATUSES.includes(offer.status);
    });
    if (generateIds.length === 0) {
      toast.error("Select candidate(s) eligible for offer generation");
      return;
    }
    setGenerating(true);
    try {
      const count = generateIds.length;
      await recruiterApiService.generateOffers({ candidateIds: generateIds, templateId, acceptBeforeDate, joiningDate });
      setGeneratedInfo(count);
      setSelected([]);
      setAcceptBeforeDate("");
      setJoiningDate("");
      setErrors({});
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to generate offers");
    } finally {
      setGenerating(false);
    }
  };

  const handleSendToOnboarding = async () => {
    const ids = selected.filter((id) => isAcceptedForOnboarding(offers[id]));
    if (ids.length === 0) {
      toast.error("Select offer-accepted candidate(s) to send to onboarding");
      return;
    }
    if (!sessionStorage.getItem("hrms_access_token")) {
      toast.error("HRMS session is required. Re-enter Recruitment from HRMS and try again.");
      return;
    }
    setSendingOnboarding(true);
    try {
      const res = await recruiterApiService.sendOffersToOnboarding(ids);
      const sent = res.data?.data ?? ids.length;
      toast.success(sent === 1 ? "Candidate sent to onboarding successfully" : `${sent} candidates sent to onboarding successfully`);
      setSelected([]);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to send to onboarding");
    } finally {
      setSendingOnboarding(false);
    }
  };

  // SCL_40: offers must go through L1/L2 approval before being emailed to the candidate.
  const handleSubmitForApproval = async () => {
    const ids = selected.filter((id) => offers[id]?.status === "GENERATED");
    if (ids.length === 0) {
      toast.error("Select candidate(s) with a generated (draft) offer to submit for approval");
      return;
    }
    setSubmitting(true);
    try {
      await recruiterApiService.submitOffersForApproval(ids);
      toast.success("Offer(s) submitted for approval successfully");
      setSelected([]);
      load();
      window.dispatchEvent(new CustomEvent("rms:notifications-refresh"));
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to submit for approval");
    } finally {
      setSubmitting(false);
    }
  };

  const hasGeneratedSelected = selected.some((id) => offers[id]?.status === "GENERATED");
  const acceptedSelectedIds = selected.filter((id) => isAcceptedForOnboarding(offers[id]));
  const hasAcceptedSelected = acceptedSelectedIds.length > 0;
  const generateEligibleCount = selected.filter((id) => {
    const offer = offers[id];
    return !offer || !LOCKED_OFFER_STATUSES.includes(offer.status);
  }).length;

  return (
    <div>
      <div className="row mb-3">
        <div className="col-md-2">
          <label className="form-label small">Accept Before Date</label>
          <DateInput value={acceptBeforeDate} min={tomorrowStr()} onChange={(v) => { setAcceptBeforeDate(v); setErrors((prev) => (prev.acceptBeforeDate ? { ...prev, acceptBeforeDate: undefined } : prev)); }} />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.acceptBeforeDate || ""}</div>
        </div>
        <div className="col-md-2">
          <label className="form-label small">Joining Date</label>
          <DateInput
            value={joiningDate}
            min={acceptBeforeDate ? dayAfter(acceptBeforeDate) : tomorrowStr()}
            onChange={(v) => { setJoiningDate(v); setErrors((prev) => (prev.joiningDate ? { ...prev, joiningDate: undefined } : prev)); }}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.joiningDate || ""}</div>
        </div>
        <div className="col-md-8 d-flex flex-wrap align-items-start gap-2" style={{ marginTop: "1.85rem" }}>
          <button className="btn btn-primary" disabled={generating || generateEligibleCount === 0} onClick={handleGenerate}>
            {generating ? "Generating..." : `Generate${generateEligibleCount > 0 ? ` (${generateEligibleCount})` : ""}`}
          </button>
          <button className="btn btn-primary" disabled={submitting || !hasGeneratedSelected} onClick={handleSubmitForApproval}>
            {submitting ? "Submitting..." : "Submit for Approval"}
          </button>
        </div>
        <div className="col-12 mt-1">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            style={{ padding: "2px 10px", fontSize: "0.8125rem" }}
            onClick={handlePreview}
          >
            <i className="bi bi-eye me-1" /> Preview{selected.length === 0 ? " template" : ""}
          </button>
          {errors.templateId && (
            <div className="text-danger fs-13 mt-1">{errors.templateId}</div>
          )}
        </div>
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div className="d-flex align-items-center flex-wrap gap-2">
          <span className="text-muted fs-14">Filter by:</span>
          <button className="btn btn-link fs-14 text-danger p-0 text-decoration-none" onClick={clearFilters}>Clear all</button>
          <SearchableSelect
            size="sm"
            style={{ width: 210 }}
            value={statusFilter}
            onChange={(v) => { setStatusFilter(v); setPage(0); }}
            placeholder="All Statuses"
            searchPlaceholder="Search statuses..."
            ariaLabel="Status filter"
            options={[{ value: "", label: "All Statuses" }, ...OFFER_FILTER_OPTIONS]}
          />
          <div className="search-boxpost">
            <i className="bi bi-search" />
            <input className="form-control form-control-sm" placeholder="Search candidates..." value={searchText} onChange={(e) => setSearchText(e.target.value)} />
          </div>
          {selected.length > 0 && (
            <span className="badge rounded-pill text-bg-light border text-app-primary fs-13">{selected.length} Candidates Selected</span>
          )}
        </div>
        {hasAcceptedSelected && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={sendingOnboarding}
            onClick={handleSendToOnboarding}
          >
            {sendingOnboarding
              ? "Sending..."
              : `Send to Onboarding${acceptedSelectedIds.length > 0 ? ` (${acceptedSelectedIds.length})` : ""}`}
          </button>
        )}
      </div>

      {loading ? <div>Loading...</div> : (
        <table className="table table-hover align-middle">
          <thead>
            <tr className="text-muted fs-13">
              <th></th>
              <th>Candidate</th>
              <th>Email</th>
              <th>Agreed CTC</th>
              <th>Accept Before</th>
              <th>Joining Date</th>
              <th>Status</th>
              <th>Offer Letter</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => {
              const offer = offers[c.id];
              return (
                <tr key={c.id}>
                  <td>
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={selected.includes(c.id)}
                      disabled={!canSelect(c)}
                      onChange={() => toggleSelect(c.id)}
                    />
                  </td>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <span>{c.name}</span>
                      {hasApprovalHistory(offer) && (
                        <button
                          type="button"
                          className="btn btn-link p-0 lh-1 history-icon-btn"
                          title="Approval History"
                          onClick={() => openApprovalHistory(c, offer)}
                        >
                          <i className="bi bi-clock-history" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td>{c.email}</td>
                  <td>{c.agreedCtc ?? c.salary ?? "-"}</td>
                  <td>{formatDate(offer?.acceptBeforeDate)}</td>
                  <td>{formatDate(offer?.joiningDate)}</td>
                  <td>{offer ? <span className={`status-pill ${OFFER_STATUS_PILL[offer.status] || "status-pill-secondary"}`}>{getOfferStatusLabel(offer.status)}</span> : "-"}</td>
                  <td>
                    {offer?.offerFileUrl && (
                      <button
                        type="button"
                        className="icon-btn-circle"
                        onClick={() => filePreview.openFile(offer.offerFileUrl, "Offer Letter Preview")}
                      >
                        <i className="bi bi-file-earmark-pdf" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {candidates.length === 0 && (
              <tr><td colSpan={8} className="text-center text-muted py-4">No candidates in the offer pool.</td></tr>
            )}
          </tbody>
        </table>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} size={size} onSizeChange={(s) => { setSize(s); setPage(0); }} />

      <PdfViewerModal
        show={filePreview.show}
        onHide={filePreview.close}
        fileUrl={filePreview.fileUrl}
        fileExtension={filePreview.fileExtension}
        loading={filePreview.loading}
        title={filePreview.title}
      />

      {previewHtml !== null && (
        <div className="modal show d-block" style={{ background: "rgba(0, 0, 0, 0.45)" }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">Offer Letter Preview</h5>
                <button className="btn-close" onClick={() => setPreviewHtml(null)} />
              </div>
              <div className="modal-body">
                <iframe title="Offer Preview" srcDoc={previewHtml} style={{ width: "100%", height: "60vh", border: "1px solid var(--card-border)" }} />
              </div>
              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => setPreviewHtml(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {generatedInfo !== null && (
        <div className="modal show d-block" style={{ background: "rgba(0, 0, 0, 0.45)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="bi bi-check-circle-fill text-app-primary me-2" />
                  {generatedInfo} Offer{generatedInfo === 1 ? "" : "s"} Generated
                </h5>
                <button className="btn-close" onClick={() => setGeneratedInfo(null)} />
              </div>
              <div className="modal-body">
                <p className="mb-0 small">
                  The offer letter{generatedInfo === 1 ? " has" : "s have"} been generated and saved as a draft.
                  Please select the candidate{generatedInfo === 1 ? "" : "s"} again and click <strong>Submit for Approval</strong> to
                  send {generatedInfo === 1 ? "it" : "them"} for approval.
                </p>
              </div>
              <div className="modal-footer">
                <button className="btn btn-primary" onClick={() => setGeneratedInfo(null)}>Got it</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {historyModal.show && (
        <div className="modal show d-block" style={{ background: "rgba(0, 0, 0, 0.45)" }} onClick={closeApprovalHistory}>
          <div className="modal-dialog modal-dialog-centered modal-lg" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title mb-0">Approval History</h5>
                  <div className="text-muted fs-13">
                    Track approvals and decisions
                    {historyModal.candidate ? ` — ${historyModal.candidate.name}` : ""}
                  </div>
                </div>
                <button type="button" className="btn-close" onClick={closeApprovalHistory} />
              </div>
              <div className="modal-body">
                {historyModal.loading ? (
                  <div className="text-muted">Loading...</div>
                ) : historyModal.rows.length === 0 ? (
                  <div className="text-muted text-center py-4">No approval history yet for this offer.</div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-bordered align-middle mb-0 approval-history-table">
                      <thead>
                        <tr>
                          <th>Approver</th>
                          <th>Approval Date</th>
                          <th>Status</th>
                          <th>Comments</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historyModal.rows.map((row) => (
                          <tr key={row.id}>
                            <td>{row.approverName || "-"}</td>
                            <td>{formatApprovalDateTime(row.approvalDate)}</td>
                            <td>{(row.status || "").replace(/_/g, " ")}</td>
                            <td>{row.comments?.trim() ? row.comments : "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeApprovalHistory}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OfferPoolTab;
