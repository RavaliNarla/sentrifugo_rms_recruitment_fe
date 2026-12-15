import React, { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import masterApiService from "../../core/masterApiService";
import Pagination from "../../shared/Pagination";
import PdfViewerModal from "../../shared/PdfViewerModal";
import { useFilePreview } from "../../shared/useFilePreview";

const DOC_EXTENSIONS = [".png", ".jpg", ".jpeg", ".docx", ".pdf"];

const EMPTY_FORM = {
  name: "",
  departmentId: "",
  jobDescription: "",
  minimumExperienceYears: "",
  maximumExperienceYears: "",
};

/** Empty or 1–2 digit years (aligned with Add Position). */
const sanitizeExperienceDigits = (raw) => String(raw ?? "").replace(/\D/g, "").slice(0, 2);

const getFileExtension = (fileName) => {
  const idx = fileName.lastIndexOf(".");
  return idx === -1 ? "" : fileName.slice(idx).toLowerCase();
};

const PositionTitlesPage = () => {
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [jdDoc, setJdDoc] = useState(null);
  const [jdDocUrl, setJdDocUrl] = useState(null);
  const [clearJdDoc, setClearJdDoc] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [searchText, setSearchText] = useState("");
  const submittingRef = useRef(false);
  const jdDocInputRef = useRef(null);
  const filePreview = useFilePreview();

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const loadInFlightRef = useRef(false);
  const loadData = async (search, pageArg, sizeArg) => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    setLoading(true);
    try {
      const res = await masterApiService.getPositionTitles(search, pageArg ?? page, sizeArg ?? size);
      const data = res.data.data || {};
      setItems(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to load position titles");
    } finally {
      setLoading(false);
      loadInFlightRef.current = false;
    }
  };

  useEffect(() => {
    loadData(searchText, page, size);
    masterApiService.getDepartments()
      .then((d) => setDepartments(d.data.data || []))
      .catch(() => toast.error("Failed to load master data"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, size]);

  const prevSearchTextRef = useRef(searchText);
  useEffect(() => {
    if (prevSearchTextRef.current === searchText) return;
    prevSearchTextRef.current = searchText;
    const timeout = setTimeout(() => {
      setPage(0);
      loadData(searchText, 0, size);
    }, 400);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const openEdit = (item) => {
    setEditing(item);
    setViewOnly(false);
    setForm({
      name: item.name || "",
      departmentId: item.departmentId || "",
      jobDescription: item.jobDescription || "",
      minimumExperienceYears:
        item.minimumExperienceYears == null ? "" : sanitizeExperienceDigits(String(item.minimumExperienceYears)),
      maximumExperienceYears:
        item.maximumExperienceYears == null ? "" : sanitizeExperienceDigits(String(item.maximumExperienceYears)),
    });
    setJdDoc(null);
    setJdDocUrl(item.jdDocUrl || null);
    setClearJdDoc(false);
    if (jdDocInputRef.current) jdDocInputRef.current.value = "";
    setErrors({});
    setShowModal(true);
  };

  const openView = (item) => {
    openEdit(item);
    setViewOnly(true);
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = "Position Title is required";
    if (form.minimumExperienceYears !== "" && !/^\d{1,2}$/.test(form.minimumExperienceYears)) {
      next.minimumExperienceYears = "Enter 1–2 digits, or leave blank";
    }
    if (form.maximumExperienceYears !== "" && !/^\d{1,2}$/.test(form.maximumExperienceYears)) {
      next.maximumExperienceYears = "Enter 1–2 digits, or leave blank";
    }
    if (!next.minimumExperienceYears && !next.maximumExperienceYears
        && form.minimumExperienceYears !== "" && form.maximumExperienceYears !== ""
        && Number(form.maximumExperienceYears) < Number(form.minimumExperienceYears)) {
      next.maximumExperienceYears = "Maximum experience cannot be less than minimum";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleJdChange = (e) => {
    const file = e.target.files[0];
    setErrors((prev) => (prev.jdDoc ? { ...prev, jdDoc: undefined } : prev));
    if (file && !DOC_EXTENSIONS.includes(getFileExtension(file.name))) {
      setErrors((prev) => ({ ...prev, jdDoc: "JD document must be a PNG, JPEG, DOCX or PDF file" }));
      e.target.value = "";
      setJdDoc(null);
      return;
    }
    setJdDoc(file || null);
    if (file) {
      setClearJdDoc(false);
      setJdDocUrl(null);
    }
  };

  const clearJd = () => {
    setJdDoc(null);
    setJdDocUrl(null);
    setClearJdDoc(true);
    if (jdDocInputRef.current) jdDocInputRef.current.value = "";
  };

  const handleSave = async () => {
    if (submittingRef.current || !editing) return;
    if (!validate()) return;
    const payload = {
      name: form.name,
      departmentId: form.departmentId || null,
      jobDescription: form.jobDescription || null,
      minimumExperienceYears:
        form.minimumExperienceYears === "" ? null : Number(form.minimumExperienceYears),
      maximumExperienceYears:
        form.maximumExperienceYears === "" ? null : Number(form.maximumExperienceYears),
      clearJdDoc: clearJdDoc && !jdDoc,
    };
    const formData = new FormData();
    formData.append("title", JSON.stringify(payload));
    if (jdDoc) {
      formData.append("jdDoc", jdDoc);
    }
    submittingRef.current = true;
    setSaving(true);
    try {
      await masterApiService.updatePositionTitle(editing.id, formData);
      toast.success("Position title updated successfully");
      setShowModal(false);
      loadData(searchText, page, size);
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to save position title");
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="app-card">
      <div className="list-card-header">
        <div className="list-card-title-wrap">
          <i className="bi bi-collection-fill" />
          <span className="list-card-title">Position Title records</span>
          <span className="list-card-count">({totalElements} record{totalElements === 1 ? "" : "s"})</span>
        </div>
        <div className="d-flex align-items-center gap-2">
          <div className="search-boxpost" style={{ width: 280 }}>
            <i className="bi bi-search" />
            <input
              className="form-control form-control-sm"
              placeholder="Search position titles..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div>Loading...</div>
      ) : (
        <table className="table table-hover align-middle">
          <thead>
            <tr className="text-muted fs-13">
              <th>#</th>
              <th>Department</th>
              <th>Position Title</th>
              <th>Roles & Responsibilities</th>
              <th>JD</th>
              <th style={{ width: 140 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={item.id}>
                <td>{page * size + idx + 1}</td>
                <td>{item.departmentName || "—"}</td>
                <td>{item.name}</td>
                <td>
                  <div style={{ maxWidth: 320, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {item.jobDescription || "—"}
                  </div>
                </td>
                <td>
                  {item.jdDocUrl ? (
                    <button
                      type="button"
                      className="btn btn-link p-0"
                      title="View JD"
                      onClick={() => filePreview.openFile(item.jdDocUrl, "Job Description")}
                    >
                      <i className="bi bi-file-earmark-text" />
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <button className="icon-btn-circle me-2" title="View" onClick={() => openView(item)}>
                    <i className="bi bi-eye" />
                  </button>
                  <button className="icon-btn-circle me-2" title="Edit" onClick={() => openEdit(item)}>
                    <i className="bi bi-pencil" />
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted py-4">
                  No records found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} size={size} onSizeChange={(s) => { setSize(s); setPage(0); }} />

      {showModal && (
        <div className="modal show d-block" style={{ background: "rgba(0, 0, 0, 0.45)" }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  {viewOnly ? "View" : "Edit"} Position Title
                </h5>
                <button className="btn-close" onClick={() => setShowModal(false)} />
              </div>
              <fieldset disabled={viewOnly} style={{ border: 0, padding: 0, margin: 0 }}>
                <div className="modal-body">
                  <div className="row">
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Department</label>
                      <select
                        className={`form-select ${errors.departmentId ? "is-invalid" : ""}`}
                        value={form.departmentId}
                        onChange={(e) => setField("departmentId", e.target.value)}
                      >
                        <option value="">None</option>
                        {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                      <small className="text-muted">None = show under every department on Add Position.</small>
                      <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.departmentId || ""}</div>
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Position Title <span className="text-danger">*</span></label>
                      <input
                        className={`form-control ${errors.name ? "is-invalid" : ""}`}
                        value={form.name}
                        disabled
                        onChange={(e) => setField("name", e.target.value)}
                      />
                      <small className="text-muted">Name is synced from HRMS designations.</small>
                      <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.name || ""}</div>
                    </div>
                  </div>

                  <div className="row">
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Minimum Experience (years)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={2}
                        className={`form-control ${errors.minimumExperienceYears ? "is-invalid" : ""}`}
                        placeholder="e.g. 2"
                        value={form.minimumExperienceYears}
                        onChange={(e) => setField("minimumExperienceYears", sanitizeExperienceDigits(e.target.value))}
                      />
                      <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.minimumExperienceYears || ""}</div>
                    </div>
                    <div className="col-md-6 mb-3">
                      <label className="form-label">Maximum Experience (years)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={2}
                        className={`form-control ${errors.maximumExperienceYears ? "is-invalid" : ""}`}
                        placeholder="e.g. 5"
                        value={form.maximumExperienceYears}
                        onChange={(e) => setField("maximumExperienceYears", sanitizeExperienceDigits(e.target.value))}
                      />
                      <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.maximumExperienceYears || ""}</div>
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label">Roles &amp; Responsibilities</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      value={form.jobDescription}
                      onChange={(e) => setForm({ ...form, jobDescription: e.target.value })}
                    />
                    <small className="text-muted">Applied to Add Position when Use Defaults is chosen (only if filled here).</small>
                  </div>

                  <div className="mb-3">
                    <label className="form-label d-block">Job Description (JD) document</label>
                    {!viewOnly && (
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <input
                          ref={jdDocInputRef}
                          type="file"
                          className={`form-control ${errors.jdDoc ? "is-invalid" : ""}`}
                          style={{ maxWidth: 420 }}
                          accept=".pdf,.docx,.png,.jpg,.jpeg"
                          onChange={handleJdChange}
                        />
                        {(jdDoc || jdDocUrl) && (
                          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearJd}>
                            Clear
                          </button>
                        )}
                      </div>
                    )}
                    <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.jdDoc || ""}</div>
                    {!viewOnly && (
                      <small className="text-muted d-block">Used as default when Apply Defaults is chosen on Add Position.</small>
                    )}
                    {jdDocUrl && (
                      <span
                        role="button"
                        tabIndex={0}
                        className="btn btn-link p-0 mt-1"
                        style={{ cursor: "pointer" }}
                        onClick={() => filePreview.openFile(jdDocUrl, "Job Description")}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") filePreview.openFile(jdDocUrl, "Job Description"); }}
                      >
                        <i className="bi bi-file-earmark-text me-1" /> View {viewOnly ? "" : "currently "}uploaded JD
                      </span>
                    )}
                    {jdDoc && !jdDocUrl && (
                      <small className="text-muted d-block mt-1">New file selected: {jdDoc.name}</small>
                    )}
                  </div>
                </div>
              </fieldset>
              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  {viewOnly ? "Close" : "Cancel"}
                </button>
                {!viewOnly && (
                  <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
                    {saving ? "Saving..." : "Update"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <PdfViewerModal
        show={filePreview.show}
        onHide={filePreview.close}
        fileUrl={filePreview.fileUrl}
        fileExtension={filePreview.fileExtension}
        loading={filePreview.loading}
        title={filePreview.title}
      />
    </div>
  );
};

export default PositionTitlesPage;
