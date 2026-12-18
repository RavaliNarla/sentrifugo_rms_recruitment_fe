import React, { useEffect, useState } from "react";
import { Modal } from "react-bootstrap";
import { toast } from "react-toastify";
import recruiterApiService from "../../../core/recruiterApiService";
import ScreeningRequirementsEditor, {
  defaultScreeningRequirements,
  hasAnyRequirement,
} from "./ScreeningRequirementsEditor";
import ScreeningDocumentsModal from "./ScreeningDocumentsModal";
import "./ScreeningPool.css";

const STATUS_PILL = {
  DOCUMENT_INVITATION_SENT: "status-pill-info",
  DOCUMENTS_SUBMITTED: "status-pill-warning",
  DOCUMENTS_REJECTED: "status-pill-danger",
  DOCUMENTS_APPROVED: "status-pill-success",
  COMPENSATION_PENDING: "status-pill-secondary",
  COMPENSATION_SUBMITTED: "status-pill-secondary",
  MOVED_TO_OFFER: "status-pill-secondary",
};

const STATUS_LABELS = {
  DOCUMENT_INVITATION_SENT: "DOCUMENT INVITATION SENT",
  DOCUMENTS_SUBMITTED: "DOCUMENTS SUBMITTED",
  DOCUMENTS_REJECTED: "DOCUMENTS REJECTED",
  DOCUMENTS_APPROVED: "DOCUMENTS APPROVED",
};

const RESTARTABLE = ["DOCUMENT_INVITATION_SENT", "DOCUMENTS_SUBMITTED", "DOCUMENTS_APPROVED", "DOCUMENTS_REJECTED"];
const CANCELLABLE = ["DOCUMENT_INVITATION_SENT", "DOCUMENTS_SUBMITTED"];

const fmtDate = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? String(v)
    : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

const ScreeningPoolTab = ({ positionId, isActive }) => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [selected, setSelected] = useState([]);
  const [docsRow, setDocsRow] = useState(null);
  const [reqRow, setReqRow] = useState(null);
  const [reqDraft, setReqDraft] = useState(defaultScreeningRequirements());
  const [savingReq, setSavingReq] = useState(false);
  const [restartRow, setRestartRow] = useState(null);
  const [restartDraft, setRestartDraft] = useState(defaultScreeningRequirements());
  const [cancelRow, setCancelRow] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!positionId) return;
    setLoading(true);
    try {
      const res = await recruiterApiService.searchScreeningPool({ positionId, searchText });
      const data = res.data?.data || [];
      setRows(data);
      setSelected((prev) => prev.filter((id) => data.some((r) => r.candidateId === id && !r.movedFurther)));
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to load Screening Pool");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isActive) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionId, isActive]);

  useEffect(() => {
    if (!isActive) return undefined;
    const t = setTimeout(() => load(), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const selectedRows = rows.filter((r) => selected.includes(r.candidateId));
  const single = selectedRows.length === 1 ? selectedRows[0] : null;
  const canMove = selectedRows.length > 0 && selectedRows.every((r) => r.status === "DOCUMENTS_APPROVED" && !r.movedFurther);
  const canRestart = !!single && !single.movedFurther && RESTARTABLE.includes(single.status);
  const canCancel = !!single && !single.movedFurther && CANCELLABLE.includes(single.status);

  const canEditReq = (r) => !r.movedFurther && CANCELLABLE.includes(r.status);

  const openReq = (row) => {
    setReqRow(row);
    setReqDraft(row.requirements || defaultScreeningRequirements());
  };

  const saveReq = async () => {
    if (!reqRow) return;
    if (!hasAnyRequirement(reqDraft)) {
      toast.error("Select at least one document requirement.");
      return;
    }
    setSavingReq(true);
    try {
      await recruiterApiService.updateScreeningRequirements(reqRow.candidateId, reqDraft);
      toast.success("Requirements updated");
      setReqRow(null);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to update requirements");
    } finally {
      setSavingReq(false);
    }
  };

  const openRestart = (row) => {
    setDocsRow(null);
    setRestartRow(row);
    setRestartDraft(row.requirements || defaultScreeningRequirements());
  };

  const confirmRestart = async () => {
    if (!restartRow) return;
    if (!hasAnyRequirement(restartDraft)) {
      toast.error("Select at least one document requirement.");
      return;
    }
    setBusy(true);
    try {
      await recruiterApiService.restartScreening(restartRow.candidateId, restartDraft);
      toast.success("Screening restarted — a new invite was emailed");
      setRestartRow(null);
      setSelected([]);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Restart failed");
    } finally {
      setBusy(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelRow) return;
    setBusy(true);
    try {
      await recruiterApiService.cancelScreening(cancelRow.candidateId);
      toast.success("Screening cancelled — candidate is back in the Interview Pool");
      setCancelRow(null);
      setSelected([]);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Cancel failed");
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async () => {
    try {
      await recruiterApiService.moveToCompensation(selected);
      toast.success("Moved to Compensation Management");
      setSelected([]);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Move failed");
    }
  };

  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const linkNote = (r) => {
    if (r.movedFurther || !r.linkExpiresAt) return null;
    return r.linkExpired ? "Candidate link expired" : `Link open until ${fmtDate(r.linkExpiresAt)}`;
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div className="d-flex align-items-center flex-wrap gap-2">
          <div className="search-boxpost">
            <i className="bi bi-search" />
            <input
              className="form-control form-control-sm"
              placeholder="Search candidates..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
          {selected.length > 0 && (
            <span className="badge rounded-pill text-bg-light border text-app-primary fs-13">
              {selected.length} Selected
            </span>
          )}
        </div>
        <div className="d-flex gap-2 flex-wrap">
          {canCancel && (
            <button type="button" className="btn btn-outline-danger" onClick={() => setCancelRow(single)}>
              <i className="bi bi-x-circle me-1" />Cancel screening
            </button>
          )}
          {canRestart && (
            <button type="button" className="btn btn-outline-primary" onClick={() => openRestart(single)}>
              <i className="bi bi-arrow-repeat me-1" />Restart screening
            </button>
          )}
          {canMove && (
            <button type="button" className="btn btn-blue-dark" onClick={handleMove}>
              Move to Compensation Section ({selected.length})
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div>Loading...</div>
      ) : (
        <table className="table table-hover align-middle">
          <thead>
            <tr className="text-muted fs-13">
              <th />
              <th>Candidate</th>
              <th>Email</th>
              <th>Status</th>
              <th>Documents</th>
              <th>Requirements</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-muted py-4">No candidates in Screening Pool</td>
              </tr>
            ) : rows.map((r) => {
              const selectable = !r.movedFurther;
              const note = linkNote(r);
              return (
                <tr key={r.candidateId}>
                  <td>
                    {selectable && (
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={selected.includes(r.candidateId)}
                        onChange={() => toggle(r.candidateId)}
                      />
                    )}
                  </td>
                  <td>{r.candidateName}</td>
                  <td>{r.email}</td>
                  <td>
                    <span className={`status-pill ${STATUS_PILL[r.status] || "status-pill-secondary"}`}>
                      {STATUS_LABELS[r.status] || String(r.status || "").replace(/_/g, " ")}
                    </span>
                    {note && <div className="sp-link-note">{note}</div>}
                  </td>
                  <td>
                    <button type="button" className="btn btn-link p-0" title="Review documents" onClick={() => setDocsRow(r)}>
                      <i className="bi bi-file-earmark-text text-app-primary fs-5" />
                    </button>
                  </td>
                  <td>
                    {canEditReq(r) ? (
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => openReq(r)}>
                        Edit requirements
                      </button>
                    ) : (
                      <span className="text-muted fs-13">Locked</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {docsRow && (
        <ScreeningDocumentsModal
          row={docsRow}
          onClose={() => setDocsRow(null)}
          onChanged={load}
          onRestartRequested={openRestart}
        />
      )}

      <Modal show={!!reqRow} onHide={() => setReqRow(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="text-app-primary fs-5">Edit requirements — {reqRow?.candidateName}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="text-muted fs-13 mb-3">
            Unticking an item removes any file the candidate already submitted for it.
          </p>
          <ScreeningRequirementsEditor value={reqDraft} onChange={setReqDraft} />
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setReqRow(null)}>Cancel</button>
          <button type="button" className="btn btn-blue-dark" disabled={savingReq} onClick={saveReq}>
            {savingReq ? "Saving..." : "Save"}
          </button>
        </Modal.Footer>
      </Modal>

      <Modal show={!!restartRow} onHide={() => !busy && setRestartRow(null)} centered size="lg">
        <Modal.Header closeButton={!busy}>
          <Modal.Title className="text-app-primary fs-5">Restart screening — {restartRow?.candidateName}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="d-flex gap-3 align-items-start mb-3">
            <div className="sp-confirm-icon warn flex-shrink-0"><i className="bi bi-arrow-repeat" /></div>
            <div>
              <div className="fw-semibold">This starts the document collection again from scratch.</div>
              <ul className="sp-confirm-list">
                <li>All documents the candidate submitted are permanently discarded.</li>
                <li>The old link and Access Code stop working immediately.</li>
                <li>A new invitation email with a fresh Access Code is sent.</li>
                <li>Status returns to <b>Document Invitation Sent</b>.</li>
              </ul>
            </div>
          </div>
          <div className="fw-semibold mb-2 fs-14">Documents to request</div>
          <ScreeningRequirementsEditor value={restartDraft} onChange={setRestartDraft} disabled={busy} />
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => setRestartRow(null)}>Keep current</button>
          <button type="button" className="btn btn-blue-dark" disabled={busy} onClick={confirmRestart}>
            <i className="bi bi-send me-1" />{busy ? "Restarting..." : "Restart & send invite"}
          </button>
        </Modal.Footer>
      </Modal>

      <Modal show={!!cancelRow} onHide={() => !busy && setCancelRow(null)} centered>
        <Modal.Body className="p-4">
          <div className="sp-confirm-icon danger"><i className="bi bi-x-circle" /></div>
          <h5 className="mb-2">Cancel screening for {cancelRow?.candidateName}?</h5>
          <ul className="sp-confirm-list">
            <li>Any submitted documents are permanently discarded.</li>
            <li>The candidate's link and Access Code stop working.</li>
            <li>The candidate returns to the <b>Interview Pool</b> as <b>Qualified</b>, with interview rounds and scores unchanged.</li>
          </ul>
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => setCancelRow(null)}>Keep screening</button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={confirmCancel}>
            {busy ? "Cancelling..." : "Cancel screening"}
          </button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ScreeningPoolTab;
