import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "react-bootstrap";
import { toast } from "react-toastify";
import recruiterApiService from "../../../core/recruiterApiService";
import "./ScreeningPool.css";

const GROUPS = [
  ["EMPLOYMENT", "Employment", "bi-briefcase"],
  ["PREVIOUS", "Previous companies", "bi-buildings"],
  ["EDUCATION", "Education", "bi-mortarboard"],
];

const STATUS_META = {
  DOCUMENT_INVITATION_SENT: ["Invitation sent", "status-pill-info"],
  DOCUMENTS_SUBMITTED: ["Documents submitted", "status-pill-warning"],
  DOCUMENTS_REJECTED: ["Documents rejected", "status-pill-danger"],
  DOCUMENTS_APPROVED: ["Documents approved", "status-pill-success"],
};

const extOf = (name) => {
  const m = /\.([a-z0-9]+)$/i.exec(name || "");
  return m ? m[1].toLowerCase() : "";
};
const kindOf = (name) => {
  const e = extOf(name);
  if (e === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(e)) return "image";
  return "other";
};
const fileIcon = (name) => {
  const k = kindOf(name);
  if (k === "pdf") return "bi-file-earmark-pdf";
  if (k === "image") return "bi-file-earmark-image";
  return "bi-file-earmark-word";
};
const fmtDate = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? String(v)
    : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
};
const initials = (name) => {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

/**
 * One modal for reviewing a candidate's screening documents: list on the left, viewer on the right
 * with previous / next, and the review decision in the footer. No nested modals.
 */
const ScreeningDocumentsModal = ({ row, onClose, onChanged, onRestartRequested }) => {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState(0);
  const [blobUrl, setBlobUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [expiredPrompt, setExpiredPrompt] = useState(false);
  const [photoBlobUrl, setPhotoBlobUrl] = useState(null);
  const cache = useRef(new Map());

  const candidateId = row?.candidateId;
  const candidatePhotoPath = row?.photoUrl;

  useEffect(() => {
    if (!candidatePhotoPath) {
      setPhotoBlobUrl(null);
      return undefined;
    }
    let cancelled = false;
    let url = null;
    recruiterApiService.fetchFileBlobUrl(candidatePhotoPath)
      .then((u) => {
        url = u;
        if (!cancelled) setPhotoBlobUrl(u);
        else URL.revokeObjectURL(u);
      })
      .catch(() => { if (!cancelled) setPhotoBlobUrl(null); });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [candidatePhotoPath]);

  useEffect(() => {
    if (!candidateId) return undefined;
    let cancelled = false;
    setLoading(true);
    setIndex(0);
    setExpiredPrompt(false);
    recruiterApiService.getScreeningDocuments(candidateId)
      .then((res) => { if (!cancelled) setDocs(res.data?.data || []); })
      .catch((e) => {
        if (!cancelled) {
          setDocs([]);
          toast.error(e.response?.data?.message || "Failed to load documents");
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    const store = cache.current;
    return () => {
      cancelled = true;
      store.forEach((url) => URL.revokeObjectURL(url));
      store.clear();
    };
  }, [candidateId]);

  const ordered = useMemo(() => {
    const byGroup = (g) => docs.filter((d) => (d.group || "EMPLOYMENT") === g);
    return GROUPS.flatMap(([g]) => byGroup(g));
  }, [docs]);

  const current = ordered[index];

  useEffect(() => {
    if (!current) {
      setBlobUrl(null);
      return undefined;
    }
    let cancelled = false;
    setPreviewError(null);
    const cached = cache.current.get(current.id);
    if (cached) {
      setBlobUrl(cached);
      return undefined;
    }
    setPreviewLoading(true);
    setBlobUrl(null);
    recruiterApiService.fetchFileBlobUrl(current.blobUrl)
      .then((url) => {
        cache.current.set(current.id, url);
        if (!cancelled) setBlobUrl(url);
      })
      .catch(() => { if (!cancelled) setPreviewError("Couldn't load this file. It may have been removed."); })
      .finally(() => { if (!cancelled) setPreviewLoading(false); });
    return () => { cancelled = true; };
  }, [current]);

  const step = useCallback((d) => {
    setIndex((i) => Math.min(Math.max(i + d, 0), Math.max(ordered.length - 1, 0)));
  }, [ordered.length]);

  useEffect(() => {
    if (!row) return undefined;
    const onKey = (e) => {
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [row, step]);

  if (!row) return null;

  const status = row.status;
  const moved = !!row.movedFurther;
  const reviewable = !moved && ["DOCUMENTS_SUBMITTED", "DOCUMENTS_APPROVED", "DOCUMENTS_REJECTED"].includes(status);
  const decided = status === "DOCUMENTS_APPROVED" || status === "DOCUMENTS_REJECTED";
  const [statusLabel, statusClass] = STATUS_META[status] || [String(status || "").replace(/_/g, " "), "status-pill-secondary"];

  const act = async (kind) => {
    setBusy(kind);
    try {
      if (kind === "approve") await recruiterApiService.approveScreeningDocuments(candidateId);
      if (kind === "reject") await recruiterApiService.rejectScreeningDocuments(candidateId);
      if (kind === "reopen") await recruiterApiService.reopenScreening(candidateId);
      const msg = { approve: "Documents approved", reject: "Documents rejected", reopen: "Reopened — the candidate can update documents again" }[kind];
      toast.success(msg);
      onChanged?.();
      onClose();
    } catch (e) {
      toast.error(e.response?.data?.message || "Action failed");
    } finally {
      setBusy(null);
    }
  };

  const handleReopen = () => {
    if (row.linkExpired) {
      setExpiredPrompt(true);
      return;
    }
    act("reopen");
  };

  const linkInfo = () => {
    if (moved) return "Candidate has moved to Compensation — review is closed.";
    if (decided && row.linkExpired) return `Candidate link expired on ${fmtDate(row.linkExpiresAt)}.`;
    if (decided && row.linkExpiresAt) return `Candidate can view (read-only) until ${fmtDate(row.linkExpiresAt)}.`;
    if (status === "DOCUMENT_INVITATION_SENT") return "Waiting for the candidate to submit documents.";
    if (row.submittedAt) return `Submitted ${fmtDate(row.submittedAt)}.`;
    return "";
  };

  const renderStage = () => {
    if (!current) return null;
    if (previewLoading) return <div className="sp-stage-msg"><div className="spinner-border text-success" role="status" /></div>;
    if (previewError) {
      return (
        <div className="sp-stage-msg">
          <i className="bi bi-exclamation-circle fs-2 text-danger" />
          <div className="mt-2">{previewError}</div>
        </div>
      );
    }
    if (!blobUrl) return null;
    const k = kindOf(current.originalFilename || current.blobUrl);
    if (k === "pdf") return <iframe src={`${blobUrl}#toolbar=1&view=FitH`} title={current.label} className="sp-stage-frame" />;
    if (k === "image") return <img src={blobUrl} alt={current.label} className="sp-stage-img" />;
    return (
      <div className="sp-stage-msg">
        <div className="sp-stage-tile"><i className={`bi ${fileIcon(current.originalFilename)}`} /></div>
        <div className="fw-semibold mt-3">Preview isn't available for .{extOf(current.originalFilename) || "this"} files</div>
        <div className="text-muted fs-13 mt-1 mb-3">Download the file to open it in Word or another app.</div>
        <a className="btn btn-blue-dark" href={blobUrl} download={current.originalFilename || "document"}>
          <i className="bi bi-download me-1" /> Download
        </a>
      </div>
    );
  };

  let running = -1;

  return (
    <Modal show onHide={onClose} centered size="xl" dialogClassName="sp-docs-dialog" contentClassName="sp-docs-content">
      <div className="sp-docs-head">
        <div className="sp-avatar">
          {photoBlobUrl ? (
            <img src={photoBlobUrl} alt={row.candidateName} className="sp-avatar-img" onError={() => setPhotoBlobUrl(null)} />
          ) : initials(row.candidateName)}
        </div>
        <div className="flex-grow-1 min-w-0">
          <div className="sp-docs-name">{row.candidateName}</div>
          <div className="sp-docs-sub">{row.email}</div>
        </div>
        <span className={`status-pill ${statusClass}`}>{statusLabel}</span>
        <button type="button" className="btn-close ms-2" aria-label="Close" onClick={onClose} />
      </div>

      <div className="sp-docs-body">
        {loading ? (
          <div className="sp-stage-msg w-100"><div className="spinner-border text-success" role="status" /></div>
        ) : ordered.length === 0 ? (
          <div className="sp-empty w-100">
            <div className="sp-stage-tile"><i className="bi bi-folder2-open" /></div>
            <div className="fw-semibold mt-3">No documents yet</div>
            <div className="text-muted fs-13">
              {status === "DOCUMENT_INVITATION_SENT"
                ? "The candidate hasn't submitted documents yet."
                : "No files are attached to this screening."}
            </div>
          </div>
        ) : (
          <>
            <aside className="sp-docs-list">
              {GROUPS.map(([g, title, icon]) => {
                const items = ordered.filter((d) => (d.group || "EMPLOYMENT") === g);
                if (!items.length) return null;
                return (
                  <div key={g} className="sp-docs-group">
                    <div className="sp-docs-group-title"><i className={`bi ${icon}`} /> {title}<span>{items.length}</span></div>
                    {items.map((d) => {
                      running += 1;
                      const i = running;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          className={`sp-docs-item ${i === index ? "active" : ""}`}
                          onClick={() => setIndex(i)}
                        >
                          <i className={`bi ${fileIcon(d.originalFilename)}`} />
                          <span className="min-w-0">
                            <span className="sp-docs-item-label">{d.label}</span>
                            <span className="sp-docs-item-file">{d.originalFilename}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </aside>
            <section className="sp-viewer">
              <div className="sp-viewer-head">
                <div className="min-w-0 flex-grow-1">
                  <div className="fw-semibold text-truncate">{current?.label}</div>
                  <div className="text-muted fs-12 text-truncate">
                    {current?.originalFilename} · {index + 1} of {ordered.length}
                    {current?.uploadedAt ? ` · ${fmtDate(current.uploadedAt)}` : ""}
                  </div>
                </div>
                {blobUrl && (
                  <>
                    <a className="sp-icon-btn" href={blobUrl} target="_blank" rel="noreferrer" title="Open in new tab">
                      <i className="bi bi-box-arrow-up-right" />
                    </a>
                    <a className="sp-icon-btn" href={blobUrl} download={current?.originalFilename || "document"} title="Download">
                      <i className="bi bi-download" />
                    </a>
                  </>
                )}
              </div>
              <div className="sp-stage">
                <button type="button" className="sp-nav prev" onClick={() => step(-1)} disabled={index === 0} aria-label="Previous document">
                  <i className="bi bi-chevron-left" />
                </button>
                {renderStage()}
                <button type="button" className="sp-nav next" onClick={() => step(1)} disabled={index >= ordered.length - 1} aria-label="Next document">
                  <i className="bi bi-chevron-right" />
                </button>
              </div>
            </section>
          </>
        )}
      </div>

      {expiredPrompt && (
        <div className="sp-expired">
          <i className="bi bi-clock-history" />
          <div className="flex-grow-1">
            <div className="fw-semibold">The candidate's link has expired</div>
            <div className="fs-13">Reopening isn't possible. Restart screening to send a fresh invite — the current documents will be discarded.</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setExpiredPrompt(false)}>Not now</button>
          <button type="button" className="btn btn-sm btn-blue-dark" onClick={() => onRestartRequested?.(row)}>
            Restart screening
          </button>
        </div>
      )}

      <div className="sp-docs-foot">
        <div className="sp-docs-info"><i className="bi bi-info-circle" /> {linkInfo()}</div>
        <div className="d-flex gap-2 flex-wrap justify-content-end">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Close</button>
          {reviewable && decided && (
            <button type="button" className="btn btn-outline-primary" disabled={!!busy} onClick={handleReopen} title="Send back to Documents Submitted so the candidate can edit again">
              <i className="bi bi-unlock me-1" />{busy === "reopen" ? "Reopening..." : "Reopen for candidate"}
            </button>
          )}
          {reviewable && (
            <button
              type="button"
              className={`btn ${status === "DOCUMENTS_REJECTED" ? "btn-danger" : "btn-outline-danger"}`}
              disabled={!!busy || status === "DOCUMENTS_REJECTED"}
              onClick={() => act("reject")}
            >
              {status === "DOCUMENTS_REJECTED" ? <><i className="bi bi-check2 me-1" />Rejected</> : busy === "reject" ? "Rejecting..." : "Reject"}
            </button>
          )}
          {reviewable && (
            <button
              type="button"
              className="btn btn-blue-dark"
              disabled={!!busy || status === "DOCUMENTS_APPROVED" || ordered.length === 0}
              onClick={() => act("approve")}
            >
              {status === "DOCUMENTS_APPROVED" ? <><i className="bi bi-check2 me-1" />Approved</> : busy === "approve" ? "Approving..." : "Approve"}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ScreeningDocumentsModal;
