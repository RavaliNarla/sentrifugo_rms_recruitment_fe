import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import recruiterApiService from "../../core/recruiterApiService";
import SearchableSelect from "../../shared/SearchableSelect";
import { stashReturnContext, takeReturnContext } from "../../shared/workflowContext";
import CandidatePoolTab from "./components/CandidatePoolTab";
import InterviewPoolTab from "./components/InterviewPoolTab";
import ScreeningPoolTab from "./components/ScreeningPoolTab";
import CompensationPoolTab from "./components/CompensationPoolTab";
import OfferPoolTab from "./components/OfferPoolTab";

const CW_CONTEXT_KEY = "candidate-workflow";

const TAB_ICONS = {
  CANDIDATE_POOL: "bi-people",
  INTERVIEW_POOL: "bi-person-video3",
  SCREENING_POOL: "bi-folder2-open",
  COMPENSATION_POOL: "bi-cash-coin",
  OFFER_POOL: "bi-check2-circle",
};

const CandidateWorkflow = () => {
  const privileges = useSelector((state) => state.user.privileges) || {};
  const corporateAccess = useSelector((state) => state.user.corporateAccess);
  const userLocationId = useSelector((state) => state.user.locationId);
  const userLocationName = useSelector((state) => state.user.locationName);
  const isPlantUser = !corporateAccess;

  const tabs = [
    { key: "CANDIDATE_POOL", label: "Candidate Pool", privilege: "CandidatePool" },
    { key: "INTERVIEW_POOL", label: "Interview Pool", privilege: "InterviewPool" },
    { key: "SCREENING_POOL", label: "Screening Pool", privilege: "InterviewPool" },
    { key: "COMPENSATION_POOL", label: "Compensation Management", privilege: "CompensationPool" },
    { key: "OFFER_POOL", label: "Offer Pool", privilege: "OfferPool" },
  ].filter((t) => privileges[t.privilege]);

  const navigate = useNavigate();
  const location = useLocation();
  // One-shot restore from schedule/submit return only (route state or stash). Not refresh / sidebar.
  const restoreRef = useRef(null);
  const hadRouteRestoreRef = useRef(false);
  if (restoreRef.current == null) {
    const fromNav = location.state?.restore;
    if (fromNav && typeof fromNav === "object") {
      hadRouteRestoreRef.current = true;
      restoreRef.current = fromNav;
      takeReturnContext(CW_CONTEXT_KEY); // drop matching stash if present
    } else {
      restoreRef.current = takeReturnContext(CW_CONTEXT_KEY) || {};
    }
  }
  const restore = restoreRef.current;
  const pendingPositionIdRef = useRef(restore.positionId || "");

  const [activeTab, setActiveTab] = useState(
    tabs.some((t) => t.key === restore.activeTab) ? restore.activeTab : tabs[0]?.key
  );
  const [requisitions, setRequisitions] = useState([]);
  const [positionsByReqId, setPositionsByReqId] = useState({});
  const [reqsReady, setReqsReady] = useState(false);
  const [locationFilter, setLocationFilter] = useState(() => {
    if (isPlantUser && userLocationId) return userLocationId;
    return restore.locationFilter || "";
  });
  const [requisitionId, setRequisitionId] = useState(restore.requisitionId || "");
  const [positionId, setPositionId] = useState("");
  // Once a tab has been switched to, keep it mounted (just hidden) so revisiting it doesn't
  // unmount/remount/refetch and flash a "Loading..." state again.
  const [visitedTabs, setVisitedTabs] = useState(() => new Set(activeTab ? [activeTab] : []));

  useEffect(() => {
    if (activeTab) setVisitedTabs((prev) => (prev.has(activeTab) ? prev : new Set(prev).add(activeTab)));
  }, [activeTab]);

  useEffect(() => {
    if (isPlantUser && userLocationId) {
      setLocationFilter(userLocationId);
    }
  }, [isPlantUser, userLocationId]);

  // Strip restore from history so F5 on this list starts fresh.
  useEffect(() => {
    if (!hadRouteRestoreRef.current) return;
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    recruiterApiService.getApprovedRequisitions()
      .then(async (res) => {
        const reqs = res.data.data || [];
        if (cancelled) return;
        setRequisitions(reqs);
        const entries = await Promise.all(reqs.map(async (r) => {
          try {
            const pr = await recruiterApiService.getActivePositionsByRequisition(r.id);
            return [r.id, pr.data.data || []];
          } catch {
            return [r.id, []];
          }
        }));
        if (cancelled) return;
        setPositionsByReqId(Object.fromEntries(entries));
        setReqsReady(true);
      })
      .catch(() => {
        toast.error("Failed to load requisitions");
        setReqsReady(true);
      });
    return () => { cancelled = true; };
  }, []);

  const locationOptions = useMemo(() => {
    const byId = new Map();
    Object.values(positionsByReqId).forEach((list) => {
      (list || []).forEach((p) => {
        if (!p?.locationId) return;
        if (!byId.has(p.locationId)) {
          byId.set(p.locationId, p.locationName || p.locationId);
        }
      });
    });
    return [...byId.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => String(a.label).localeCompare(String(b.label)));
  }, [positionsByReqId]);

  const filteredRequisitions = useMemo(() => {
    if (!locationFilter) return requisitions;
    return requisitions.filter((r) =>
      (positionsByReqId[r.id] || []).some((p) => p.locationId === locationFilter)
    );
  }, [requisitions, positionsByReqId, locationFilter]);

  const positions = useMemo(() => {
    if (!requisitionId) return [];
    const list = positionsByReqId[requisitionId] || [];
    if (!locationFilter) return list;
    return list.filter((p) => p.locationId === locationFilter);
  }, [positionsByReqId, requisitionId, locationFilter]);

  // Drop stale selection when location / req filter changes — only after masters are loaded
  // (otherwise restore from Schedule Interviews is cleared while requisitions are still []).
  useEffect(() => {
    if (!reqsReady) return;
    if (requisitionId && !filteredRequisitions.some((r) => r.id === requisitionId)) {
      setRequisitionId("");
      setPositionId("");
      pendingPositionIdRef.current = "";
    }
  }, [filteredRequisitions, requisitionId, reqsReady]);

  useEffect(() => {
    if (!requisitionId) {
      setPositionId("");
      return;
    }
    const pending = pendingPositionIdRef.current;
    if (pending && positions.some((p) => p.id === pending)) {
      pendingPositionIdRef.current = "";
      setPositionId(pending);
      return;
    }
    if (!reqsReady) return;
    if (positionId && !positions.some((p) => p.id === positionId)) {
      setPositionId("");
    }
  }, [requisitionId, positions, positionId, reqsReady]);

  /**
   * candidates: [{ id, name }] - in reschedule mode each also carries its current
   * { panelId, panelName, interviewDate, startTime, endTime, durationMinutes, roundName }.
   */
  const openSchedulePage = (candidates, round = 1, mode = "schedule") => {
    const returnTo = {
      locationFilter,
      requisitionId,
      positionId,
      activeTab,
    };
    stashReturnContext(CW_CONTEXT_KEY, returnTo);
    navigate("/candidate-workflow/schedule-interview", {
      state: { candidates, round, mode, returnTo },
    });
  };

  return (
    <div>
      <div className="app-card mb-3">
        <div className="row">
          <div className="col-md-4 mb-2">
            <label className="form-label fs-14 text-muted">Location</label>
            {isPlantUser ? (
              <input
                className="form-control"
                value={userLocationName || locationOptions.find((o) => o.value === locationFilter)?.label || "Your plant"}
                disabled
                readOnly
                aria-label="Location"
              />
            ) : (
              <SearchableSelect
                value={locationFilter}
                onChange={setLocationFilter}
                placeholder="All Locations"
                searchPlaceholder="Search locations..."
                ariaLabel="Location"
                options={[
                  { value: "", label: "All Locations" },
                  ...locationOptions,
                ]}
              />
            )}
          </div>
          <div className="col-md-4 mb-2">
            <label className="form-label fs-14 text-muted">Requisition</label>
            <SearchableSelect
              value={requisitionId}
              onChange={setRequisitionId}
              placeholder="Select Requisition"
              searchPlaceholder="Search requisitions..."
              ariaLabel="Requisition"
              options={[
                { value: "", label: "Select Requisition" },
                ...filteredRequisitions.map((r) => ({ value: r.id, label: `${r.requisitionCode} - ${r.title}` })),
              ]}
            />
          </div>
          <div className="col-md-4 mb-2">
            <label className="form-label fs-14 text-muted">Position</label>
            <SearchableSelect
              value={positionId}
              onChange={setPositionId}
              disabled={!requisitionId}
              placeholder="Select Position"
              searchPlaceholder="Search positions..."
              ariaLabel="Position"
              options={[
                { value: "", label: "Select Position" },
                ...positions.map((p) => ({ value: p.id, label: `${p.positionTitleName} - ${p.locationName}` })),
              ]}
            />
          </div>
        </div>
      </div>

      <div className="app-card">
        <div className="pool-tabs mb-3">
          {tabs.map((t) => (
            <button
              key={t.key}
              className={`pool-tab-btn ${activeTab === t.key ? "active" : ""}`}
              onClick={() => setActiveTab(t.key)}
            >
              <i className={`bi ${TAB_ICONS[t.key]}`} />
              {t.label}
            </button>
          ))}
        </div>

        {!positionId ? (
          <div className="text-center text-muted py-5">Select a requisition and position to continue.</div>
        ) : (
          <>
            {visitedTabs.has("CANDIDATE_POOL") && (
              <div style={{ display: activeTab === "CANDIDATE_POOL" ? "block" : "none" }}>
                <CandidatePoolTab requisitionId={requisitionId} positionId={positionId} isActive={activeTab === "CANDIDATE_POOL"} onScheduleInterviews={openSchedulePage} />
              </div>
            )}
            {visitedTabs.has("INTERVIEW_POOL") && (
              <div style={{ display: activeTab === "INTERVIEW_POOL" ? "block" : "none" }}>
                <InterviewPoolTab positionId={positionId} isActive={activeTab === "INTERVIEW_POOL"} onScheduleInterviews={openSchedulePage} />
              </div>
            )}
            {visitedTabs.has("SCREENING_POOL") && (
              <div style={{ display: activeTab === "SCREENING_POOL" ? "block" : "none" }}>
                <ScreeningPoolTab positionId={positionId} isActive={activeTab === "SCREENING_POOL"} />
              </div>
            )}
            {visitedTabs.has("COMPENSATION_POOL") && (
              <div style={{ display: activeTab === "COMPENSATION_POOL" ? "block" : "none" }}>
                <CompensationPoolTab positionId={positionId} isActive={activeTab === "COMPENSATION_POOL"} />
              </div>
            )}
            {visitedTabs.has("OFFER_POOL") && (
              <div style={{ display: activeTab === "OFFER_POOL" ? "block" : "none" }}>
                <OfferPoolTab positionId={positionId} isActive={activeTab === "OFFER_POOL"} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CandidateWorkflow;
