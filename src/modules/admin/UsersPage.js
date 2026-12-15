import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import masterApiService from "../../core/masterApiService";
import authApiService from "../../core/authApiService";
import ConfirmModal from "../../shared/ConfirmModal";
import Pagination from "../../shared/Pagination";
import SearchableSelect from "../../shared/SearchableSelect";
import { deptLinkedToLocation } from "../../shared/deptLocationLink";
import { formatPrivilegeSummary } from "../../shared/formatPrivilegeSummary";
import { setUser } from "../../store/userSlice";

const isCorporateName = (name) =>
  !!name && String(name).toUpperCase().includes("CORPORATE");

const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  privManageUsers: false,
  privManageMasters: false,
  privManageRequisitions: false,
  privManageCandidates: false,
  privManagePanels: false,
  privInterviewer: false,
  privCompetencyRequired: false,
  scopeLocationId: "",
  scopeLocationName: "",
  scopeDepartmentId: "",
  scopeDepartmentName: "",
  scopePositionTitleId: "",
  scopePositionTitleName: "",
  approverAccess: "NONE",
};

const formatRoleLabel = (user) => {
  const role = formatPrivilegeSummary(user?.role || "User");
  const workLoc = user?.locationName ? ` @ ${user.locationName}` : "";
  if (user?.approverAccess === "L1") {
    const loc = user?.approverLocationName || user?.locationName;
    return `${role} · L1 Approver${loc ? ` @ ${loc}` : ""}`;
  }
  if (user?.approverAccess === "L2") {
    const loc = user?.approverLocationName || user?.locationName;
    return `${role} · L2 Approver${loc ? ` @ ${loc}` : ""}`;
  }
  if (user?.approverAccess === "L3") {
    return `${role} · L3 Approver (plant)`;
  }
  return `${role}${workLoc}`;
};

/** Plant_13: all approver slots are multi — no forced replacement. */
const needsUniqueReplacement = () => false;

const UsersPage = () => {
  const dispatch = useDispatch();
  const currentUser = useSelector((s) => s.user);
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [viewOnly, setViewOnly] = useState(false);
  const submittingRef = useRef(false);
  const skipDirectorySearchRef = useRef(false);
  const [confirmState, setConfirmState] = useState({ show: false, message: "", onConfirm: null });
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryHits, setDirectoryHits] = useState([]);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [searchingDir, setSearchingDir] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [locations, setLocations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [positionTitles, setPositionTitles] = useState([]);
  const [replaceState, setReplaceState] = useState({
    show: false,
    level: "",
    excludeId: null,
    pendingAction: null,
    selectedId: "",
    candidates: [],
    loadingCandidates: false,
  });

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const setPriv = (field, checked) => {
    setForm((prev) => {
      const next = { ...prev, [field]: checked };
      if (field === "privInterviewer" && !checked) next.privCompetencyRequired = false;
      if (field === "privManageRequisitions" && !checked) {
        next.scopeLocationId = "";
        next.scopeLocationName = "";
        next.scopeDepartmentId = "";
        next.scopeDepartmentName = "";
        next.scopePositionTitleId = "";
        next.scopePositionTitleName = "";
      }
      // Plant subject: lock manage-requisitions location scope to work location.
      if (field === "privManageRequisitions" && checked && !subjectCorporate && subjectWorkLocation) {
        next.scopeLocationId = subjectWorkLocation.id || "";
        next.scopeLocationName = subjectWorkLocation.name || "";
      }
      return next;
    });
  };

  const askConfirm = (message, action) => setConfirmState({ show: true, message, onConfirm: action });
  const closeConfirm = () => setConfirmState({ show: false, message: "", onConfirm: null });

  const closeReplace = () =>
    setReplaceState({
      show: false,
      level: "",
      excludeId: null,
      pendingAction: null,
      selectedId: "",
      candidates: [],
      loadingCandidates: false,
    });

  const askReplacement = async (level, excludeId, pendingAction) => {
    setReplaceState({
      show: true,
      level,
      excludeId,
      pendingAction,
      selectedId: "",
      candidates: [],
      loadingCandidates: true,
    });
    try {
      const res = await masterApiService.getUsers("", 0, 500);
      const all = res.data?.data?.content || [];
      const candidates = all.filter(
        (u) => u.id !== excludeId && (!u.approverAccess || u.approverAccess === "NONE")
      );
      setReplaceState((prev) => ({ ...prev, candidates, loadingCandidates: false }));
    } catch (e) {
      setReplaceState((prev) => ({ ...prev, loadingCandidates: false }));
      toast.error(e.response?.data?.message || "Failed to load replacement users");
    }
  };

  const loadInFlightRef = useRef(false);
  const loadUsers = async (search, pageArg, sizeArg, locationIdArg) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    setLoading(true);
    try {
      const res = await masterApiService.getUsers(
        search,
        pageArg ?? page,
        sizeArg ?? size,
        locationIdArg !== undefined ? locationIdArg : (locationFilter || undefined)
      );
      const data = res.data.data || {};
      setUsers(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to load users");
    } finally {
      setLoading(false);
      loadInFlightRef.current = false;
    }
  };

  useEffect(() => {
    loadUsers(searchText, page, size, locationFilter || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, size, locationFilter]);

  const prevSearchTextRef = useRef(searchText);
  useEffect(() => {
    if (prevSearchTextRef.current === searchText) return;
    prevSearchTextRef.current = searchText;
    const timeout = setTimeout(() => {
      setPage(0);
      loadUsers(searchText, 0, size, locationFilter || undefined);
    }, 400);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  useEffect(() => {
    masterApiService.getLocations("").then((res) => {
      setLocations(res?.data?.data || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!showModal) return;
    Promise.all([
      masterApiService.getLocations("").catch(() => null),
      masterApiService.getDepartments("").catch(() => null),
      masterApiService.getPositionTitles("", 0, 500).catch(() => null),
      masterApiService.getUsers("", 0, 500).catch(() => null),
    ]).then(([locRes, deptRes, titleRes, usersRes]) => {
      setLocations(locRes?.data?.data || []);
      setDepartments(deptRes?.data?.data || []);
      setPositionTitles(titleRes?.data?.data?.content || titleRes?.data?.data || []);
      const all = usersRes?.data?.data?.content || [];
      setManageUsersAdminCount(all.filter((u) => u.privManageUsers).length || 1);
    });
  }, [showModal]);

  const subjectCorporate = editing
    ? Boolean(editing.corporateAccess)
    : isCorporateName(selectedEmployee?.locationName);
  const workPlantLabel = editing ? editing.locationName : selectedEmployee?.locationName;

  const subjectWorkLocation = useMemo(() => {
    if (editing?.locationId) {
      return locations.find((l) => l.id === editing.locationId)
        || { id: editing.locationId, name: editing.locationName, hrmsId: editing.locationHrmsId };
    }
    if (!selectedEmployee) return null;
    const byHrms = selectedEmployee.locationHrmsId
      ? locations.find((l) => l.hrmsId && l.hrmsId === selectedEmployee.locationHrmsId)
      : null;
    if (byHrms) return byHrms;
    if (selectedEmployee.locationName) {
      return locations.find((l) => l.name === selectedEmployee.locationName) || null;
    }
    return null;
  }, [editing, selectedEmployee, locations]);

  /** Manage-requisitions scopes: filter depts by chosen scope location (or all if location Any). */
  const scopeFilteredDepartments = form.scopeLocationId
    ? departments.filter((d) => {
        const loc = locations.find((l) => l.id === form.scopeLocationId);
        return deptLinkedToLocation(d, loc);
      })
    : departments;

  const scopeFilteredLocations = form.scopeDepartmentId
    ? locations.filter((l) => {
        const dept = departments.find((d) => d.id === form.scopeDepartmentId);
        return deptLinkedToLocation(dept, l);
      })
    : locations;

  const scopedPositionTitles = form.scopeDepartmentId
    ? positionTitles.filter((t) => !t.departmentId || t.departmentId === form.scopeDepartmentId)
    : positionTitles;

  // Keep privilege fields coherent when the subject / work location changes.
  useEffect(() => {
    if (!showModal || viewOnly) return;
    setForm((prev) => {
      let next = { ...prev };
      let changed = false;
      if (!subjectCorporate) {
        if (next.privManageUsers || next.privManageMasters) {
          next.privManageUsers = false;
          next.privManageMasters = false;
          changed = true;
        }
        if (next.approverAccess === "L3") {
          next.approverAccess = "NONE";
          changed = true;
        }
      }
      if (next.privManageRequisitions && !subjectCorporate && subjectWorkLocation) {
        if (next.scopeLocationId !== (subjectWorkLocation.id || "")) {
          next.scopeLocationId = subjectWorkLocation.id || "";
          next.scopeLocationName = subjectWorkLocation.name || "";
          changed = true;
        }
      }
      if (
        next.privManageRequisitions
        && next.scopeLocationId
        && next.scopeDepartmentId
        && departments.length
        && locations.length
      ) {
        const loc = locations.find((l) => l.id === next.scopeLocationId);
        const dept = departments.find((d) => d.id === next.scopeDepartmentId);
        if (!deptLinkedToLocation(dept, loc)) {
          next.scopeDepartmentId = "";
          next.scopeDepartmentName = "";
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [
    showModal,
    viewOnly,
    subjectCorporate,
    subjectWorkLocation,
    departments,
    locations,
    selectedEmployee,
    editing,
  ]);

  const [manageUsersAdminCount, setManageUsersAdminCount] = useState(1);
  const editingIsLastManageUsers =
    !!editing?.privManageUsers
    && !form.privManageUsers
    && manageUsersAdminCount <= 1;

  const openAdd = () => {
    setViewOnly(false);
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setDirectoryQuery("");
    setDirectoryHits([]);
    setDirectoryOpen(false);
    setSelectedEmployee(null);
    setShowModal(true);
  };

  useEffect(() => {
    if (!showModal || editing || viewOnly) return undefined;
    if (skipDirectorySearchRef.current) {
      skipDirectorySearchRef.current = false;
      setDirectoryHits([]);
      setDirectoryOpen(false);
      return undefined;
    }
    const query = directoryQuery.trim();
    if (query.length < 3) {
      setDirectoryHits([]);
      setDirectoryOpen(false);
      return undefined;
    }
    const hrmsToken = sessionStorage.getItem("hrms_access_token");
    if (!hrmsToken) {
      setDirectoryHits([]);
      setDirectoryOpen(false);
      return undefined;
    }
    let cancelled = false;
    const timeout = setTimeout(async () => {
      setSearchingDir(true);
      try {
        const res = await authApiService.searchHrmsEmployees(query, hrmsToken);
        if (cancelled) return;
        const items = res.data?.data?.items || [];
        setDirectoryHits(items);
        setDirectoryOpen(true);
      } catch (e) {
        if (!cancelled) {
          setDirectoryHits([]);
          toast.error(e.response?.data?.message || "Employee search failed");
        }
      } finally {
        if (!cancelled) setSearchingDir(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [directoryQuery, showModal, editing, viewOnly]);

  const userToForm = (user) => ({
    ...EMPTY_FORM,
    name: user.name || "",
    email: user.email || "",
    privManageUsers: !!user.privManageUsers,
    privManageMasters: !!user.privManageMasters,
    privManageRequisitions: !!user.privManageRequisitions,
    privManageCandidates: !!user.privManageCandidates,
    privManagePanels: !!user.privManagePanels,
    privInterviewer: !!user.privInterviewer,
    privCompetencyRequired: !!user.privCompetencyRequired,
    scopeLocationId: user.scopeLocationId || "",
    scopeLocationName: user.scopeLocationName || "",
    scopeDepartmentId: user.scopeDepartmentId || "",
    scopeDepartmentName: user.scopeDepartmentName || "",
    scopePositionTitleId: user.scopePositionTitleId || "",
    scopePositionTitleName: user.scopePositionTitleName || "",
    approverAccess: user.approverAccess || "NONE",
  });

  const openEdit = (user) => {
    setViewOnly(false);
    setEditing(user);
    setForm(userToForm(user));
    setErrors({});
    setShowModal(true);
  };

  const openView = (user) => {
    openEdit(user);
    setViewOnly(true);
  };

  const validate = () => {
    const next = {};
    if (!editing && !selectedEmployee) next.name = "Select an employee from HRMS";
    if (editing && !form.name.trim()) next.name = "Full Name is required";

    const anyPriv =
      form.privManageUsers ||
      form.privManageMasters ||
      form.privManageRequisitions ||
      form.privManageCandidates ||
      form.privManagePanels ||
      form.privInterviewer ||
      form.approverAccess !== "NONE";
    if (!anyPriv) next.privileges = "Select at least one privilege";

    if ((form.privManageUsers || form.privManageMasters) && !subjectCorporate) {
      next.admin = "Admin privileges are Corporate-only";
    }
    if (editingIsLastManageUsers) {
      next.admin = "At least one user with Manage users privilege must remain.";
    }
    if (form.approverAccess === "L3" && !subjectCorporate) {
      next.approverAccess = "L3 Approver must be a Corporate user";
    }
    if (form.approverAccess === "L1" || form.approverAccess === "L2") {
      const plant = editing
        ? editing.locationName || editing.locationId
        : selectedEmployee?.locationName || selectedEmployee?.locationHrmsId;
      if (!plant) next.approverAccess = "Selected employee has no work location";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const buildPayload = (replacementUserId) => {
    const payload = {
      name: editing ? form.name.trim() : selectedEmployee.name,
      email: editing ? form.email : selectedEmployee.email,
      privManageUsers: !!form.privManageUsers,
      privManageMasters: !!form.privManageMasters,
      privManageRequisitions: !!form.privManageRequisitions,
      privManageCandidates: !!form.privManageCandidates,
      privManagePanels: !!form.privManagePanels,
      privInterviewer: !!form.privInterviewer,
      privCompetencyRequired: !!form.privCompetencyRequired && !!form.privInterviewer,
      approverAccess: form.approverAccess || "NONE",
    };
    if (form.privManageRequisitions) {
      payload.scopeLocationId = form.scopeLocationId || null;
      payload.scopeLocationName = form.scopeLocationName || null;
      payload.scopeDepartmentId = form.scopeDepartmentId || null;
      payload.scopeDepartmentName = form.scopeDepartmentName || null;
      payload.scopePositionTitleId = form.scopePositionTitleId || null;
      payload.scopePositionTitleName = form.scopePositionTitleName || null;
    }
    if (replacementUserId) payload.replacementUserId = replacementUserId;
    if (!editing) {
      payload.employeeId = selectedEmployee.employeeId;
      payload.locationHrmsId = selectedEmployee.locationHrmsId || undefined;
      payload.locationName = selectedEmployee.locationName || undefined;
    }
    return payload;
  };

  const saveWithPayload = async (replacementUserId) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    try {
      if (editing) {
        const res = await masterApiService.updateUser(editing.id, buildPayload(replacementUserId));
        // Self-edit: refresh session privileges so sidebar/gates match immediately.
        if (currentUser?.id && editing.id === currentUser.id) {
          try {
            const me = await authApiService.getCurrentUser();
            const data = me.data?.data;
            if (data) {
              dispatch(setUser({
                id: data.id,
                name: data.name,
                email: data.email,
                role: data.role,
                employeeId: data.employeeId,
                locationId: data.locationId,
                locationHrmsId: data.locationHrmsId,
                locationName: data.locationName,
                corporateAccess: data.corporateAccess,
                privileges: data.privileges || {},
                accessDetails: data.accessDetails || {},
              }));
            }
          } catch {
            toast.info("Privileges saved. Re-open Recruitment from HRMS if menus look stale.");
          }
        }
        toast.success("User updated successfully");
      } else {
        const res = await masterApiService.addUser(buildPayload(null));
        const created = res.data?.data;
        toast.success(
          created?.employeeId
            ? `User added successfully. Employee Code: ${created.employeeId}`
            : "User added successfully"
        );
      }
      setShowModal(false);
      closeReplace();
      loadUsers(searchText, page, size);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to save user");
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!validate()) return;
    const previous = editing?.approverAccess || "NONE";
    const next = form.approverAccess || "NONE";

    if (editing && previous !== "NONE" && next !== "NONE" && previous !== next) {
      toast.error("Clear Approver access to None first, then assign the other level.");
      return;
    }

    await saveWithPayload(null);
  };

  const handleDelete = (user) => {
    if (needsUniqueReplacement(user)) {
      askReplacement(user.approverAccess, user.id, async (replacementId) => {
        try {
          await masterApiService.deleteUser(user.id, replacementId);
          toast.success("User deleted successfully");
          closeReplace();
          loadUsers(searchText, page, size);
        } catch (e) {
          toast.error(e.response?.data?.message || "Failed to delete user");
        }
      });
      return;
    }

    askConfirm(`Are you sure you want to delete the user "${user.name}"?`, async () => {
      closeConfirm();
      try {
        await masterApiService.deleteUser(user.id);
        toast.success("User deleted successfully");
        loadUsers(searchText, page, size);
      } catch (e) {
        toast.error(e.response?.data?.message || "Failed to delete user");
      }
    });
  };

  const confirmReplacement = async () => {
    if (!replaceState.selectedId) {
      toast.error("Select a replacement Approver.");
      return;
    }
    const action = replaceState.pendingAction;
    if (action) await action(replaceState.selectedId);
  };

  const renderPrivilegeSections = (disabled = false) => (
    <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
      {errors.privileges && <div className="text-danger fs-13 mb-2">{errors.privileges}</div>}
      {errors.admin && <div className="text-danger fs-13 mb-2">{errors.admin}</div>}

      <div className="mb-3 p-3 border rounded">
        <div className="fw-semibold mb-2">Admin</div>
        {!subjectCorporate && (
          <div className="text-muted fs-13 mb-2">Corporate employees only — disabled for plant staff.</div>
        )}
        <label className="d-flex align-items-center gap-2 mb-1">
          <input
            type="checkbox"
            checked={!!form.privManageUsers}
            disabled={
              !subjectCorporate
              || (!!editing?.privManageUsers && manageUsersAdminCount <= 1 && !!form.privManageUsers)
            }
            onChange={(e) => {
              if (!e.target.checked && editing?.privManageUsers && manageUsersAdminCount <= 1) {
                toast.error("At least one user with Manage users privilege must remain.");
                return;
              }
              setPriv("privManageUsers", e.target.checked);
            }}
          />
          Manage users
        </label>
        {!!editing?.privManageUsers && manageUsersAdminCount <= 1 && (
          <div className="text-muted fs-13 mb-1">Cannot remove Manage users from the last admin.</div>
        )}
        <label className="d-flex align-items-center gap-2">
          <input
            type="checkbox"
            checked={!!form.privManageMasters}
            disabled={!subjectCorporate}
            onChange={(e) => setPriv("privManageMasters", e.target.checked)}
          />
          Manage master data
        </label>
      </div>

      <div className="mb-3 p-3 border rounded">
        <div className="fw-semibold mb-2">Recruitment</div>
        <label className="d-flex align-items-center gap-2 mb-1">
          <input
            type="checkbox"
            checked={!!form.privManageRequisitions}
            onChange={(e) => setPriv("privManageRequisitions", e.target.checked)}
          />
          Manage requisitions
        </label>
        {form.privManageRequisitions && (
          <div className="ps-4 mb-2">
            <label className="form-label mb-1">Location scope</label>
            <select
              className="form-select form-select-sm mb-2"
              value={form.scopeLocationId || ""}
              disabled={!subjectCorporate && !!subjectWorkLocation}
              onChange={(e) => {
                const id = e.target.value;
                const loc = locations.find((l) => l.id === id);
                setForm((prev) => {
                  const next = {
                    ...prev,
                    scopeLocationId: id,
                    scopeLocationName: loc?.name || "",
                  };
                  if (id && next.scopeDepartmentId) {
                    const dept = departments.find((d) => d.id === next.scopeDepartmentId);
                    if (!deptLinkedToLocation(dept, loc)) {
                      next.scopeDepartmentId = "";
                      next.scopeDepartmentName = "";
                    }
                  }
                  return next;
                });
              }}
            >
              {subjectCorporate && <option value="">Any / Not Fixed</option>}
              {(subjectCorporate ? scopeFilteredLocations : locations.filter((l) => subjectWorkLocation && l.id === subjectWorkLocation.id)).map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
            {!subjectCorporate && subjectWorkLocation && (
              <div className="text-muted fs-13 mb-2">Plant users are scoped to their work location.</div>
            )}
            <label className="form-label mb-1">Department scope</label>
            <select
              className="form-select form-select-sm mb-2"
              value={form.scopeDepartmentId || ""}
              onChange={(e) => {
                const id = e.target.value;
                const d = departments.find((x) => x.id === id);
                setForm((prev) => {
                  const next = {
                    ...prev,
                    scopeDepartmentId: id,
                    scopeDepartmentName: d?.name || "",
                  };
                  if (id && next.scopeLocationId && subjectCorporate) {
                    const loc = locations.find((l) => l.id === next.scopeLocationId);
                    if (!deptLinkedToLocation(d, loc)) {
                      next.scopeLocationId = "";
                      next.scopeLocationName = "";
                    }
                  }
                  return next;
                });
              }}
            >
              <option value="">Any / Not Fixed</option>
              {scopeFilteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <label className="form-label mb-1">Designation scope</label>
            <select
              className="form-select form-select-sm"
              value={form.scopePositionTitleId || ""}
              onChange={(e) => {
                const id = e.target.value;
                const t = positionTitles.find((x) => x.id === id);
                setForm((prev) => ({
                  ...prev,
                  scopePositionTitleId: id,
                  scopePositionTitleName: t?.name || "",
                }));
              }}
            >
              <option value="">Any / Not Fixed</option>
              {scopedPositionTitles.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        )}
        <label className="d-flex align-items-center gap-2 mb-1">
          <input
            type="checkbox"
            checked={!!form.privManageCandidates}
            onChange={(e) => setPriv("privManageCandidates", e.target.checked)}
          />
          Candidate management
        </label>
        <label className="d-flex align-items-center gap-2">
          <input
            type="checkbox"
            checked={!!form.privManagePanels}
            onChange={(e) => setPriv("privManagePanels", e.target.checked)}
          />
          Panel management
        </label>
      </div>

      <div className="mb-3 p-3 border rounded">
        <div className="fw-semibold mb-2">Interviews</div>
        <label className="d-flex align-items-center gap-2 mb-1">
          <input
            type="checkbox"
            checked={!!form.privInterviewer}
            onChange={(e) => setPriv("privInterviewer", e.target.checked)}
          />
          Interviewer
        </label>
        <label className="d-flex align-items-center gap-2">
          <input
            type="checkbox"
            checked={!!form.privCompetencyRequired}
            disabled={!form.privInterviewer}
            onChange={(e) => setPriv("privCompetencyRequired", e.target.checked)}
          />
          Must fill competency assessment
        </label>
      </div>

      <div className="mb-2 p-3 border rounded">
        <div className="fw-semibold mb-2">Approvals</div>
        <div className="text-muted fs-13 mb-2">
          Multiple L1/L2 allowed per location (any one may approve). L3 is Corporate-only and covers plant requisitions and offers. Both requisitions and offers use the same L1/L2/L3 people.
        </div>
        {["NONE", "L1", "L2", "L3"].map((lvl) => (
          <label key={lvl} className="d-flex align-items-center gap-2 mb-1">
            <input
              type="radio"
              name="approverAccess"
              checked={(form.approverAccess || "NONE") === lvl}
              onChange={() => {
                setForm((prev) => ({ ...prev, approverAccess: lvl }));
                setErrors((prev) => ({ ...prev, approverAccess: undefined }));
              }}
            />
            {lvl === "NONE" ? "None" : `${lvl} Approver`}
          </label>
        ))}
        {errors.approverAccess && (
          <div className="text-danger fs-13 mt-1">{errors.approverAccess}</div>
        )}
        {(form.approverAccess === "L1" || form.approverAccess === "L2") && workPlantLabel && (
          <div className="text-muted fs-13 mt-2">
            {form.approverAccess} for <strong>{workPlantLabel}</strong> (employee work location). Multiple allowed.
          </div>
        )}
        {form.approverAccess === "L3" && (
          <div className="text-muted fs-13 mt-2">
            Handles plant-created requisitions and plant-location offers after L2.
          </div>
        )}
      </div>
    </fieldset>
  );

  return (
    <div className="app-card">
      <div className="list-card-header">
        <div className="list-card-title-wrap">
          <i className="bi bi-person-badge-fill" />
          <span className="list-card-title">User records</span>
          <span className="list-card-count">({totalElements} record{totalElements === 1 ? "" : "s"})</span>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <SearchableSelect
            size="sm"
            style={{ width: 220 }}
            value={locationFilter}
            onChange={(v) => { setLocationFilter(v); setPage(0); }}
            placeholder="All locations"
            searchPlaceholder="Search locations..."
            ariaLabel="Location filter"
            options={[
              { value: "", label: "All locations" },
              ...locations.map((l) => ({
                value: l.id,
                label: l.code ? `${l.name} (${l.code})` : l.name,
              })),
            ]}
          />
          <div className="search-boxpost" style={{ width: 280 }}>
            <i className="bi bi-search" />
            <input
              className="form-control form-control-sm"
              placeholder="Search users..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
          <button className="btn btn-primary" onClick={openAdd}>
            <i className="bi bi-plus-lg" /> Add
          </button>
        </div>
      </div>

      {loading ? (
        <div>Loading...</div>
      ) : (
        <table className="table table-hover align-middle">
          <thead>
            <tr className="text-muted fs-13">
              <th>#</th>
              <th>Employee Code</th>
              <th>Name</th>
              <th>Privileges</th>
              <th>Email</th>
              <th style={{ width: 160 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user, idx) => (
              <tr key={user.id}>
                <td>{page * size + idx + 1}</td>
                <td><code>{user.employeeId || "-"}</code></td>
                <td>{user.name}</td>
                <td>
                  <span className="status-pill status-pill-secondary privilege-summary">{formatRoleLabel(user)}</span>
                </td>
                <td>{user.email}</td>
                <td>
                  <button className="icon-btn-circle me-2" title="View" onClick={() => openView(user)}>
                    <i className="bi bi-eye" />
                  </button>
                  <button className="icon-btn-circle me-2" title="Edit" onClick={() => openEdit(user)}>
                    <i className="bi bi-pencil" />
                  </button>
                  <button
                    className="icon-btn-circle danger"
                    title={
                      user.privManageUsers && users.filter((u) => u.privManageUsers).length <= 1
                        ? "Cannot delete the last Manage users admin"
                        : "Delete"
                    }
                    disabled={user.privManageUsers && users.filter((u) => u.privManageUsers).length <= 1}
                    onClick={() => handleDelete(user)}
                  >
                    <i className="bi bi-trash" />
                  </button>
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted py-4">No users found</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} size={size} onSizeChange={(s) => { setSize(s); setPage(0); }} />

      {showModal && (
        <div className="modal show d-block" style={{ background: "rgba(0, 0, 0, 0.45)" }}>
          <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">{viewOnly ? "View" : editing ? "Edit" : "Add"} User</h5>
                <button className="btn-close" onClick={() => setShowModal(false)} />
              </div>
              <div className="modal-body">
                {!editing && !viewOnly ? (
                  <div>
                    <label className="form-label">Find employee <span className="text-danger">*</span></label>
                    <input
                      className="form-control"
                      placeholder="Name, employee id, or email (3+ characters)"
                      value={directoryQuery}
                      onChange={(e) => {
                        setDirectoryQuery(e.target.value);
                        setSelectedEmployee(null);
                      }}
                    />
                    {directoryQuery.trim().length >= 3 && !sessionStorage.getItem("hrms_access_token") && (
                      <div className="text-danger fs-13 mt-1">Open RMS from the HRMS Recruitment link before searching employees.</div>
                    )}
                    {searchingDir && <div className="text-muted fs-13 mt-1">Searching…</div>}
                    {directoryOpen && (
                      <div style={{ maxHeight: 240, overflowY: "auto", border: "1px solid #e5e7eb", borderRadius: 8, marginTop: 8 }}>
                        {directoryHits.length === 0 && !selectedEmployee && (
                          <div className="text-muted px-3 py-2">No employees found</div>
                        )}
                        {directoryHits.map((hit) => {
                          const name = hit.fullName || hit.full_name || [hit.firstName, hit.lastName].filter(Boolean).join(" ");
                          const employeeId = hit.empCode || hit.emp_code || "";
                          const email = hit.email || "";
                          const designation = hit.designation || hit.designation_name || "";
                          return (
                            <button
                              type="button"
                              key={hit.id || `${employeeId}-${email}`}
                              onClick={() => {
                                skipDirectorySearchRef.current = true;
                                const locationName = hit.businessUnitName || hit.business_unit_name || "";
                                const corp = isCorporateName(locationName);
                                setSelectedEmployee({
                                  name,
                                  employeeId,
                                  email,
                                  designation,
                                  locationHrmsId: hit.businessUnitId || hit.business_unit_id || "",
                                  locationName,
                                });
                                setForm((prev) => {
                                  const next = { ...prev };
                                  if (!corp) {
                                    next.privManageUsers = false;
                                    next.privManageMasters = false;
                                    if (next.approverAccess === "L3") {
                                      next.approverAccess = "NONE";
                                    }
                                  }
                                  return next;
                                });
                                setDirectoryHits([]);
                                setDirectoryOpen(false);
                                setDirectoryQuery(name);
                                setErrors((prev) => ({ ...prev, name: undefined, admin: undefined }));
                              }}
                              style={{
                                display: "block",
                                width: "100%",
                                textAlign: "left",
                                border: 0,
                                borderBottom: "1px solid #eef0f3",
                                background: "#fff",
                                padding: "10px 12px",
                              }}
                            >
                              <div>{name || "—"}</div>
                              <div style={{ color: "#6b7280", fontSize: 13 }}>
                                {[employeeId, email, designation].filter(Boolean).join(" · ")}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {selectedEmployee && (
                      <div className="mt-2" style={{ color: "#6b7280", fontSize: 13 }}>
                        {selectedEmployee.employeeId} · {selectedEmployee.email}
                        {selectedEmployee.locationName ? ` · ${selectedEmployee.locationName}` : ""}
                      </div>
                    )}
                    <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.name || ""}</div>
                    <div className="mt-3">{renderPrivilegeSections()}</div>
                  </div>
                ) : (
                  <fieldset disabled={viewOnly} style={{ border: 0, padding: 0, margin: 0 }}>
                    <div className="mb-3">
                      <label className="form-label">Full Name <span className="text-danger">*</span></label>
                      <input
                        className={`form-control ${errors.name ? "is-invalid" : ""}`}
                        value={form.name}
                        onChange={(e) => setField("name", e.target.value)}
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label">Email</label>
                      <input className="form-control" type="email" value={form.email} disabled />
                    </div>
                    {editing?.employeeId && (
                      <div className="mb-3">
                        <label className="form-label">Employee Code</label>
                        <input className="form-control" value={editing.employeeId} disabled />
                      </div>
                    )}
                    {editing?.locationName && (
                      <div className="mb-3 text-muted fs-13">Work location: {editing.locationName}</div>
                    )}
                    {renderPrivilegeSections(viewOnly)}
                  </fieldset>
                )}
              </div>
              <div className="modal-footer">
                {viewOnly ? (
                  <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Close</button>
                ) : (
                  <>
                    <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                    <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
                      {saving ? "Saving..." : editing ? "Update" : "Save"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        show={confirmState.show}
        message={confirmState.message}
        onConfirm={confirmState.onConfirm}
        onCancel={closeConfirm}
      />

      {replaceState.show && (
        <div className="modal show d-block" style={{ background: "rgba(10, 35, 18, 0.72)", zIndex: 2000 }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content shadow-lg border border-2" style={{ borderColor: "#dc3545" }}>
              <div className="modal-header">
                <h5 className="modal-title">Assign replacement {replaceState.level} Approver</h5>
                <button className="btn-close" onClick={closeReplace} />
              </div>
              <div className="modal-body">
                <p className="mb-3">
                  This unique Approver slot must be transferred. Choose another active user who is not already an Approver.
                </p>
                {replaceState.loadingCandidates ? (
                  <div className="text-muted">Loading eligible users…</div>
                ) : replaceState.candidates.length === 0 ? (
                  <div className="text-danger">
                    No other eligible users are available. Add another user first, then try again.
                  </div>
                ) : (
                  <div>
                    <label className="form-label">Replacement user <span className="text-danger">*</span></label>
                    <select
                      className="form-select"
                      value={replaceState.selectedId}
                      onChange={(e) =>
                        setReplaceState((prev) => ({ ...prev, selectedId: e.target.value }))
                      }
                    >
                      <option value="">Select user</option>
                      {replaceState.candidates.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role}) — {u.email}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={closeReplace}>Cancel</button>
                <button
                  className="btn btn-danger"
                  disabled={!replaceState.selectedId || saving}
                  onClick={confirmReplacement}
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersPage;
