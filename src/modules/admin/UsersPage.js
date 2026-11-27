import React, { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import masterApiService from "../../core/masterApiService";
import authApiService from "../../core/authApiService";
import ConfirmModal from "../../shared/ConfirmModal";
import Pagination from "../../shared/Pagination";

const ROLES = ["Admin", "Recruiter", "Committee_Member"];
const APPROVER_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "L1", label: "L1 Approver" },
  { value: "L2", label: "L2 Approver" },
];
const EMPTY_FORM = {
  name: "",
  role: "",
  email: "",
  password: "",
  approverAccess: "NONE",
  approverLocationId: "",
};

const formatRoleLabel = (user) => {
  const role = user?.role || "";
  const loc = user?.approverLocationName ? ` @ ${user.approverLocationName}` : "";
  if (user?.approverAccess === "L1") return `${role} + L1 Approver${loc}`;
  if (user?.approverAccess === "L2") return `${role} + L2 Approver${loc}`;
  return role;
};

const UsersPage = () => {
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
  const [viewOnly, setViewOnly] = useState(false);
  const submittingRef = useRef(false);
  const skipDirectorySearchRef = useRef(false);
  const [confirmState, setConfirmState] = useState({ show: false, message: "", onConfirm: null });
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryHits, setDirectoryHits] = useState([]);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [searchingDir, setSearchingDir] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [replaceState, setReplaceState] = useState({
    show: false,
    level: "",
    excludeId: null,
    pendingAction: null,
    selectedId: "",
    candidates: [],
    loadingCandidates: false,
  });
  const [locations, setLocations] = useState([]);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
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
        (u) =>
          u.id !== excludeId &&
          u.approverAccess !== "L1" &&
          u.approverAccess !== "L2"
      );
      setReplaceState((prev) => ({
        ...prev,
        candidates,
        loadingCandidates: false,
      }));
    } catch (e) {
      setReplaceState((prev) => ({ ...prev, loadingCandidates: false }));
      toast.error(e.response?.data?.message || "Failed to load replacement users");
    }
  };

  const loadInFlightRef = useRef(false);
  const loadUsers = async (search, pageArg, sizeArg) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    setLoading(true);
    try {
      const res = await masterApiService.getUsers(search, pageArg ?? page, sizeArg ?? size);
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
    loadUsers(searchText, page, size);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, size]);

  useEffect(() => {
    masterApiService
      .getLocations("")
      .then((res) => {
        const data = res.data?.data;
        setLocations(Array.isArray(data) ? data : data?.content || []);
      })
      .catch(() => setLocations([]));
  }, []);

  const prevSearchTextRef = useRef(searchText);
  useEffect(() => {
    if (prevSearchTextRef.current === searchText) return;
    prevSearchTextRef.current = searchText;
    const timeout = setTimeout(() => {
      setPage(0);
      loadUsers(searchText, 0, size);
    }, 400);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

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

  const openEdit = (user) => {
    setViewOnly(false);
    setEditing(user);
    setForm({
      name: user.name,
      role: user.role,
      email: user.email,
      password: "",
      approverAccess: user.approverAccess || "NONE",
      approverLocationId: user.approverLocationId || "",
    });
    setErrors({});
    setShowModal(true);
  };

  const openView = (user) => {
    openEdit(user);
    setViewOnly(true);
  };

  const validate = () => {
    const next = {};
    if (!editing) {
      if (!selectedEmployee) next.name = "Select an employee from HRMS";
      if (!form.role) next.role = "Role is required";
    } else {
      if (!form.name.trim()) next.name = "Full Name is required";
      if (!form.role) next.role = "Role is required";
    }
    if ((form.approverAccess === "L1" || form.approverAccess === "L2") && !form.approverLocationId) {
      next.approverLocationId = "Select a location for this Approver slot";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const saveWithPayload = async (replacementUserId) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    try {
      if (editing) {
        const payload = {
          name: form.name,
          role: form.role,
          email: form.email,
          approverAccess: form.approverAccess || "NONE",
          approverLocationId:
            form.approverAccess === "L1" || form.approverAccess === "L2"
              ? form.approverLocationId || null
              : null,
        };
        if (replacementUserId) payload.replacementUserId = replacementUserId;
        await masterApiService.updateUser(editing.id, payload);
        toast.success("User updated successfully");
      } else {
        const res = await masterApiService.addUser({
          name: selectedEmployee.name,
          role: form.role,
          email: selectedEmployee.email,
          employeeId: selectedEmployee.employeeId,
          locationHrmsId: selectedEmployee.locationHrmsId || undefined,
          locationName: selectedEmployee.locationName || undefined,
          approverAccess: form.approverAccess || "NONE",
          approverLocationId:
            form.approverAccess === "L1" || form.approverAccess === "L2"
              ? form.approverLocationId || null
              : null,
        });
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

    if (editing && previous !== "NONE" && next === "NONE") {
      askReplacement(previous, editing.id, async (replacementId) => {
        await saveWithPayload(replacementId);
      });
      return;
    }

    await saveWithPayload(null);
  };

  const handleDelete = (user) => {
    const level = user.approverAccess;
    if (level === "L1" || level === "L2") {
      askReplacement(level, user.id, async (replacementId) => {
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

  const renderApproverSelect = (disabled = false) => (
    <div className="mb-1 mt-2">
      <label className="form-label">Approver access</label>
      <select
        className="form-select"
        value={form.approverAccess || "NONE"}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value;
          setForm((prev) => ({
            ...prev,
            approverAccess: next,
            approverLocationId: next === "NONE" ? "" : prev.approverLocationId,
          }));
          setErrors((prev) => ({
            ...prev,
            approverAccess: undefined,
            approverLocationId: next === "NONE" ? undefined : prev.approverLocationId,
          }));
        }}
      >
        {APPROVER_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {(form.approverAccess === "L1" || form.approverAccess === "L2") && (
        <div className="mt-2">
          <label className="form-label">Approver location <span className="text-danger">*</span></label>
          <select
            className={`form-select ${errors.approverLocationId ? "is-invalid" : ""}`}
            value={form.approverLocationId || ""}
            disabled={disabled}
            onChange={(e) => setField("approverLocationId", e.target.value)}
          >
            <option value="">Select location / business unit</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}{loc.code ? ` (${loc.code})` : ""}
              </option>
            ))}
          </select>
          {errors.approverLocationId && (
            <div className="invalid-feedback d-block">{errors.approverLocationId}</div>
          )}
        </div>
      )}
      <div className="text-muted fs-13 mt-1">
        One L1 and one L2 Approver per location. Corporate L1 also acts as L3 for plant requisitions.
      </div>
    </div>
  );

  return (
    <div className="app-card">
      <div className="list-card-header">
        <div className="list-card-title-wrap">
          <i className="bi bi-person-badge-fill" />
          <span className="list-card-title">User records</span>
          <span className="list-card-count">({totalElements} record{totalElements === 1 ? "" : "s"})</span>
        </div>
        <div className="d-flex align-items-center gap-2">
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
              <th>Role</th>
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
                  <span className="status-pill status-pill-secondary">{formatRoleLabel(user)}</span>
                </td>
                <td>{user.email}</td>
                <td>
                  <button className="icon-btn-circle me-2" title="View" onClick={() => openView(user)}>
                    <i className="bi bi-eye" />
                  </button>
                  <button className="icon-btn-circle me-2" title="Edit" onClick={() => openEdit(user)}>
                    <i className="bi bi-pencil" />
                  </button>
                  <button className="icon-btn-circle danger" title="Delete" onClick={() => handleDelete(user)}>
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
          <div className="modal-dialog modal-dialog-centered">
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
                      <div style={{ maxHeight: 320, overflowY: "auto", border: "1px solid #e5e7eb", borderRadius: 8, marginTop: 8 }}>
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
                                setSelectedEmployee({
                                  name,
                                  employeeId,
                                  email,
                                  designation,
                                  locationHrmsId: hit.businessUnitId || hit.business_unit_id || "",
                                  locationName: hit.businessUnitName || hit.business_unit_name || "",
                                });
                                setDirectoryHits([]);
                                setDirectoryOpen(false);
                                setDirectoryQuery(name);
                                setErrors((prev) => ({ ...prev, name: undefined }));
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
                        {selectedEmployee.designation ? ` · ${selectedEmployee.designation}` : ""}
                      </div>
                    )}
                    <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.name || ""}</div>
                    <div className="mb-1 mt-2">
                      <label className="form-label">Role <span className="text-danger">*</span></label>
                      <select
                        className={`form-select ${errors.role ? "is-invalid" : ""}`}
                        value={form.role}
                        onChange={(e) => setField("role", e.target.value)}
                      >
                        <option value="">Select Role</option>
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.role || ""}</div>
                    </div>
                    {renderApproverSelect()}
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
                  <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.name || ""}</div>
                </div>
                <div className="mb-3">
                  <label className="form-label">Role <span className="text-danger">*</span></label>
                  <select
                    className={`form-select ${errors.role ? "is-invalid" : ""}`}
                    value={form.role}
                    onChange={(e) => setField("role", e.target.value)}
                  >
                    <option value="">Select Role</option>
                    {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.role || ""}</div>
                </div>
                {renderApproverSelect(viewOnly)}
                <div className="mb-3">
                  <label className="form-label">Email <span className="text-danger">*</span></label>
                  <input
                    className={`form-control ${errors.email ? "is-invalid" : ""}`}
                    type="email"
                    value={form.email}
                    disabled={!!editing}
                    onChange={(e) => setField("email", e.target.value)}
                  />
                  <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.email || ""}</div>
                </div>
                {editing?.employeeId && (
                  <div className="mb-1">
                    <label className="form-label">Employee Code</label>
                    <input className="form-control" value={editing.employeeId} disabled />
                  </div>
                )}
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
                  This user is currently an {replaceState.level} Approver. Choose another active user to take
                  that Approver access before continuing.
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
