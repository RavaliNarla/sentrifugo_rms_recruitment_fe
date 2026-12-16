import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import recruiterApiService from "../../core/recruiterApiService";
import masterApiService from "../../core/masterApiService";
import Pagination from "../../shared/Pagination";
import { formatDate } from "../../shared/dateFormat";
import DateInput from "../../shared/DateInput";
import { formatTime12 } from "../../shared/TimeInput";

const plusDaysStr = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Default range includes past rounds (history) plus upcoming. */
const defaultFromStr = () => plusDaysStr(-90);

const formatTime = (t) => formatTime12(t) || "-";

/** Compact mode cue beside Time — same icons as Interview Pool; tooltip = mode name. Defaults Online. */
const ModeIcon = ({ mode }) => {
  const m = String(mode || "ONLINE").toUpperCase();
  if (m === "OFFLINE") {
    return (
      <i
        className="bi bi-geo-alt text-muted ms-1"
        title="Offline"
        aria-label="Offline"
        style={{ cursor: "default" }}
      />
    );
  }
  if (m === "ANY") {
    return (
      <i
        className="bi bi-arrow-repeat text-muted ms-1"
        title="Any"
        aria-label="Any"
        style={{ cursor: "default", WebkitTextStroke: "0.20px currentColor", paintOrder: "stroke fill" }}
      />
    );
  }
  if (m === "ONLINE") {
    return (
      <i
        className="bi bi-camera-video text-muted ms-1"
        title="Online"
        aria-label="Online"
        style={{ cursor: "default" }}
      />
    );
  }
  return null;
};

/**
 * Read-only look-ahead: what interviews a panel (or an interviewer) has in a date range.
 * Complements Candidate Management, which is candidate-centric.
 */
const InterviewSchedulesTab = () => {
  const [view, setView] = useState("PANEL");
  const [panels, setPanels] = useState([]);
  const [interviewers, setInterviewers] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [fromDate, setFromDate] = useState(defaultFromStr);
  const [toDate, setToDate] = useState(() => plusDaysStr(14));
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    recruiterApiService.getPanels()
      .then((res) => setPanels(res.data.data || []))
      .catch(() => toast.error("Failed to load panels"));
    masterApiService.getPanelMembers()
      .then((res) => setInterviewers(res.data.data || []))
      .catch(() => toast.error("Failed to load interviewers"));
  }, []);

  useEffect(() => {
    setSelectedId("");
    setRows([]);
    setPage(0);
    setTotalElements(0);
  }, [view]);

  const load = async () => {
    if (!selectedId) {
      setRows([]);
      setTotalPages(0);
      setTotalElements(0);
      return;
    }
    if (!fromDate || !toDate) {
      toast.error("Select From and To dates");
      return;
    }
    if (toDate < fromDate) {
      toast.error("To date cannot be before From date");
      return;
    }
    setLoading(true);
    try {
      const res = await recruiterApiService.getInterviewSchedules({
        view,
        id: selectedId,
        from: fromDate,
        to: toDate,
        page,
        size,
      });
      const data = res.data.data || {};
      setRows(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to load interview schedules");
      setRows([]);
      setTotalPages(0);
      setTotalElements(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, fromDate, toDate, page, size, view]);

  return (
    <div className="app-card">
      <div className="mb-3">
        <div className="d-flex align-items-center flex-wrap gap-1">
          <div className="fw-bold">Interview Schedules</div>
          {selectedId ? (
            <span className="list-card-count">
              ({totalElements} record{totalElements === 1 ? "" : "s"})
            </span>
          ) : null}
        </div>
        <div className="text-muted small">
          Live and past rounds for a panel or interviewer (history kept when a candidate moves to a later round / different panel).
        </div>
      </div>

      <div className="row g-3 align-items-end mb-3">
        <div className="col-md-3">
          <label className="form-label small">View by</label>
          <select className="form-select" value={view} onChange={(e) => setView(e.target.value)}>
            <option value="PANEL">By Panel</option>
            <option value="INTERVIEWER">By Interviewer</option>
          </select>
        </div>
        <div className="col-md-3">
          <label className="form-label small">{view === "PANEL" ? "Panel" : "Interviewer"}</label>
          <select className="form-select" value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setPage(0); }}>
            <option value="">{view === "PANEL" ? "Select panel" : "Select interviewer"}</option>
            {view === "PANEL"
              ? panels.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)
              : interviewers.map((u) => (
                <option key={u.id} value={u.id}>{u.name}{u.role ? ` (${u.role})` : ""}</option>
              ))}
          </select>
        </div>
        <div className="col-md-2">
          <label className="form-label small">From</label>
          <DateInput value={fromDate} max={toDate || undefined} onChange={(v) => { setFromDate(v); setPage(0); }} />
        </div>
        <div className="col-md-2">
          <label className="form-label small">To</label>
          <DateInput value={toDate} min={fromDate || undefined} onChange={(v) => { setToDate(v); setPage(0); }} />
        </div>
      </div>

      {loading ? (
        <div className="text-muted py-4">Loading...</div>
      ) : !selectedId ? (
        <div className="text-muted text-center py-4">Choose a {view === "PANEL" ? "panel" : "interviewer"} to see schedules.</div>
      ) : (
        <>
          <div className="table-responsive">
            <table className="table table-hover align-middle">
              <thead>
                <tr className="text-muted fs-13">
                  <th>Date</th>
                  <th>Time</th>
                  <th>Round</th>
                  <th>Candidate</th>
                  <th>Position</th>
                  <th>Location</th>
                  <th>Panel</th>
                  <th>Members</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.interviewDate)}</td>
                    <td className="text-nowrap">
                      {formatTime(r.startTime)} – {formatTime(r.endTime)}
                      <ModeIcon mode={r.interviewMode} />
                    </td>
                    <td>
                      {r.roundName
                        ? `${r.round != null ? r.round : 1} (${r.roundName})`
                        : (r.round != null ? r.round : 1)}
                    </td>
                    <td>
                      <div>{r.candidateName || "-"}</div>
                      <div className="text-muted small">{r.candidateEmail || ""}</div>
                    </td>
                    <td>{r.positionTitleName || "-"}</td>
                    <td>{r.locationName || "-"}</td>
                    <td>{r.panelName || "-"}</td>
                    <td className="small">{(r.panelMemberNames || []).join(", ") || "-"}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center text-muted py-4">No interviews in this date range.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onChange={setPage}
            size={size}
            onSizeChange={(s) => { setSize(s); setPage(0); }}
          />
        </>
      )}
    </div>
  );
};

export default InterviewSchedulesTab;
