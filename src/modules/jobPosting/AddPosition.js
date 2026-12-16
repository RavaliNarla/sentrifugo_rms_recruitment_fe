import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import recruiterApiService from "../../core/recruiterApiService";
import masterApiService from "../../core/masterApiService";
import DateInput from "../../shared/DateInput";
import ConfirmModal from "../../shared/ConfirmModal";
import PdfViewerModal from "../../shared/PdfViewerModal";
import { useFilePreview } from "../../shared/useFilePreview";
import { deptLinkedToLocation } from "../../shared/deptLocationLink";
import MultiCheckSelect from "../../shared/MultiCheckSelect";

const emptyEducationRow = () => ({
  educationQualificationId: "",
  specializationIds: [],
  certificationIds: [],
});
const emptyQualificationGroup = () => ({
  educations: [emptyEducationRow()],
});

const EMPTY_FORM = {
  departmentId: "",
  locationId: "",
  positionTitleId: "",
  jobDescription: "",
  qualificationGroups: [emptyQualificationGroup()],
  minExperienceYears: "",
  maxExperienceYears: "",
  minCtc: "",
  maxCtc: "",
  medicalFitnessRequired: true,
  employmentType: "",
  hiringType: "",
  contractualPeriod: "",
  vacancies: "",
  approvedById: "",
  approvedByOtherText: "",
  approvedOn: "",
};

const todayStr = () => new Date().toISOString().split("T")[0];

/** Empty or 1–2 digit years only (Plant_07 follow-up). */
const sanitizeExperienceDigits = (raw) => String(raw ?? "").replace(/\D/g, "").slice(0, 2);

/** Normalize API position into editable qualification groups (certs per education row). */
const groupsFromPosition = (pos) => {
  if (pos?.qualificationGroups?.length) {
    return pos.qualificationGroups.map((g) => ({
      educations: (g.educations?.length ? g.educations : [emptyEducationRow()]).map((e) => ({
        educationQualificationId: e.educationQualificationId || "",
        specializationIds: (e.specializationIds || []).map(String),
        certificationIds: (e.certificationIds || []).map(String),
      })),
    }));
  }
  return [emptyQualificationGroup()];
};

const DOC_EXTENSIONS = [".png", ".jpg", ".jpeg", ".docx", ".pdf"];

const getFileExtension = (fileName) => {
  const idx = fileName.lastIndexOf(".");
  return idx === -1 ? "" : fileName.slice(idx).toLowerCase();
};

const AddPosition = () => {
  const navigate = useNavigate();
  const { requisitionId } = useParams();
  const location = useLocation();
  const currentUser = useSelector((s) => s.user);
  const plantLocationLocked = Boolean(currentUser?.locationId) && !currentUser?.corporateAccess;
  const editingPosition = location.state?.position;
  const viewOnly = location.state?.viewOnly === true;
  const returnTo = location.state?.returnTo || "/job-postings";
  const listRestore = location.state?.listRestore;
  const filePreview = useFilePreview();

  const goReturn = () => {
    if (returnTo === "/job-postings" && listRestore) {
      navigate(returnTo, { state: { restore: listRestore } });
      return;
    }
    navigate(returnTo);
  };

  const [requisition, setRequisition] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [locations, setLocations] = useState([]);
  const [positionTitles, setPositionTitles] = useState([]);
  const [educationQualifications, setEducationQualifications] = useState([]);
  const [specsByEducation, setSpecsByEducation] = useState({});
  const [certifications, setCertifications] = useState([]);
  const [approvedByRoles, setApprovedByRoles] = useState([]);
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    locationId: plantLocationLocked ? (currentUser.locationId || "") : "",
    qualificationGroups: editingPosition
      ? groupsFromPosition(editingPosition)
      : [emptyQualificationGroup()],
  }));
  const [approvalDoc, setApprovalDoc] = useState(null);
  const [approvalDocUrl, setApprovalDocUrl] = useState(editingPosition?.approvalDocUrl || null);
  const [clearApprovalDoc, setClearApprovalDoc] = useState(false);
  const [jdDoc, setJdDoc] = useState(null);
  const [jdDocUrl, setJdDocUrl] = useState(editingPosition?.jdDocUrl || null);
  const [clearJdDoc, setClearJdDoc] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autofillPrompt, setAutofillPrompt] = useState(null);
  const [errors, setErrors] = useState({});
  const submittingRef = useRef(false);
  const fieldRefs = useRef({});
  const approvalDocInputRef = useRef(null);
  const jdDocInputRef = useRef(null);

  const departmentLocked = Boolean(requisition?.departmentId);
  // Corporate may mix position plants even when the requisition header has a location.
  const locationLocked =
    plantLocationLocked || (Boolean(requisition?.locationId) && !currentUser?.corporateAccess);

  const filteredDepartments = form.locationId
    ? departments.filter((d) => {
        const loc = locations.find((l) => l.id === form.locationId);
        return deptLinkedToLocation(d, loc);
      })
    : departments;

  const filteredLocations = form.departmentId
    ? locations.filter((l) => {
        const dept = departments.find((d) => d.id === form.departmentId);
        return deptLinkedToLocation(dept, l);
      })
    : locations;

  const setField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "locationId" && value && next.departmentId && !departmentLocked) {
        const loc = locations.find((l) => l.id === value);
        const dept = departments.find((d) => d.id === next.departmentId);
        if (!deptLinkedToLocation(dept, loc)) next.departmentId = "";
      }
      return next;
    });
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  useEffect(() => {
    // Load masters independently so one failure (e.g. certifications) does not blank all dropdowns.
    const load = (label, promise, setter) =>
      promise
        .then((res) => setter(res.data.data || []))
        .catch(() => toast.error(`Failed to load ${label}`));

    load("departments", masterApiService.getDepartments(), setDepartments);
    load("locations", masterApiService.getLocations(), setLocations);
    load("education qualifications", masterApiService.getEducationQualifications(), setEducationQualifications);
    load("approved-by roles", masterApiService.getApprovedByRoles(), setApprovedByRoles);
    load("certifications", masterApiService.getCertifications(), setCertifications);

    recruiterApiService.getRequisition(requisitionId)
      .then((res) => {
        const req = res.data.data;
        setRequisition(req);
        if (!editingPosition) {
          setForm((prev) => ({
            ...prev,
            departmentId: req.departmentId || prev.departmentId,
            locationId: plantLocationLocked
              ? (currentUser.locationId || prev.locationId)
              : (req.locationId || prev.locationId),
          }));
          if (req.departmentId) {
            loadPositionTitles(req.departmentId);
          }
        }
      })
      .catch(() => toast.error("Failed to load requisition details"));

    if (editingPosition) {
      setForm({
        departmentId: editingPosition.departmentId,
        locationId: editingPosition.locationId,
        positionTitleId: editingPosition.positionTitleId,
        jobDescription: editingPosition.jobDescription || editingPosition.rolesResponsibilities || "",
        qualificationGroups: groupsFromPosition(editingPosition),
        minExperienceYears: (editingPosition.minExperienceYears ?? editingPosition.experienceYears) != null
          ? sanitizeExperienceDigits(String(editingPosition.minExperienceYears ?? editingPosition.experienceYears))
          : "",
        maxExperienceYears: editingPosition.maxExperienceYears != null
          ? sanitizeExperienceDigits(String(editingPosition.maxExperienceYears))
          : "",
        minCtc: editingPosition.minCtc != null ? String(editingPosition.minCtc) : "",
        maxCtc: editingPosition.maxCtc != null ? String(editingPosition.maxCtc) : "",
        medicalFitnessRequired: editingPosition.medicalFitnessRequired === true,
        employmentType: editingPosition.employmentType || "",
        hiringType: editingPosition.hiringType || "",
        contractualPeriod: editingPosition.contractualPeriod || "",
        vacancies: editingPosition.vacancies != null ? String(editingPosition.vacancies) : "",
        approvedById: editingPosition.approvedById || "",
        approvedByOtherText: editingPosition.approvedByOtherText || "",
        approvedOn: editingPosition.approvedOn || "",
      });
      if (editingPosition.departmentId) {
        loadPositionTitles(editingPosition.departmentId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Prefetch specializations for every education id currently referenced in groups.
  useEffect(() => {
    const ids = new Set();
    (form.qualificationGroups || []).forEach((g) => {
      (g.educations || []).forEach((e) => {
        if (e.educationQualificationId) ids.add(String(e.educationQualificationId));
      });
    });
    ids.forEach((eduId) => {
      if (specsByEducation[eduId]) return;
      masterApiService.getSpecializationsByEducation(eduId)
        .then((res) => setSpecsByEducation((prev) => (
          prev[eduId] ? prev : { ...prev, [eduId]: res.data.data || [] }
        )))
        .catch(() => toast.error("Failed to load specializations"));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.qualificationGroups]);

  const loadPositionTitles = (departmentId) => {
    if (!departmentId) {
      setPositionTitles([]);
      return;
    }
    masterApiService.getPositionTitlesByDepartment(departmentId)
      .then((res) => setPositionTitles(res.data.data || []))
      .catch(() => toast.error("Failed to load position titles"));
  };

  const handleDepartmentChange = (departmentId) => {
    setForm((prev) => {
      const next = { ...prev, departmentId, positionTitleId: "" };
      if (departmentId && next.locationId && !locationLocked) {
        const dept = departments.find((d) => d.id === departmentId);
        const loc = locations.find((l) => l.id === next.locationId);
        if (!deptLinkedToLocation(dept, loc)) next.locationId = "";
      }
      return next;
    });
    loadPositionTitles(departmentId);
  };

  // Ask before applying Position Master defaults (R&R / min–max experience / JD doc).
  const handlePositionTitleChange = (positionTitleId) => {
    setForm((prev) => ({ ...prev, positionTitleId }));
    const master = positionTitles.find((p) => p.id === positionTitleId);
    const hasJobDesc = master?.jobDescription && String(master.jobDescription).trim();
    const hasMinExp = master?.minimumExperienceYears != null;
    const hasMaxExp = master?.maximumExperienceYears != null;
    const hasJdDoc = Boolean(master?.jdDocUrl);
    if (master && (hasJobDesc || hasMinExp || hasMaxExp || hasJdDoc)) {
      setAutofillPrompt(master);
    } else {
      setAutofillPrompt(null);
    }
  };

  const applyAutofill = () => {
    setForm((prev) => ({
      ...prev,
      // Master stores this as jobDescription; Add Position UI label is Roles & Responsibilities (SCL_16).
      // Replace only when master has a value — otherwise keep what the user already entered.
      jobDescription: (autofillPrompt.jobDescription && String(autofillPrompt.jobDescription).trim())
        ? autofillPrompt.jobDescription
        : prev.jobDescription,
      minExperienceYears: autofillPrompt.minimumExperienceYears != null
        ? sanitizeExperienceDigits(String(autofillPrompt.minimumExperienceYears))
        : prev.minExperienceYears,
      maxExperienceYears: autofillPrompt.maximumExperienceYears != null
        ? sanitizeExperienceDigits(String(autofillPrompt.maximumExperienceYears))
        : prev.maxExperienceYears,
    }));
    // JD: replace only when master has a document; otherwise leave the form's current JD alone.
    if (autofillPrompt.jdDocUrl) {
      setJdDoc(null);
      setJdDocUrl(autofillPrompt.jdDocUrl);
      setClearJdDoc(false);
      if (jdDocInputRef.current) jdDocInputRef.current.value = "";
    }
    setAutofillPrompt(null);
  };

  const selectedApprovedByRole = approvedByRoles.find((a) => a.id === form.approvedById);
  const isApprovedByOthers = selectedApprovedByRole?.name?.toLowerCase() === "others";

  const handleDocChange = (e, { setFile, setUrl, setClear, errorKey, label }) => {
    const file = e.target.files[0];
    setErrors((prev) => (prev[errorKey] ? { ...prev, [errorKey]: undefined } : prev));
    if (file && !DOC_EXTENSIONS.includes(getFileExtension(file.name))) {
      setErrors((prev) => ({ ...prev, [errorKey]: `${label} must be a PNG, JPEG, DOCX or PDF file` }));
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(file || null);
    if (file) {
      setClear(false);
      setUrl(null);
    }
  };

  const clearDoc = ({ inputRef, setFile, setUrl, setClear }) => {
    setFile(null);
    setUrl(null);
    setClear(true);
    if (inputRef.current) inputRef.current.value = "";
  };

  const updateGroups = (updater) => {
    setForm((prev) => ({ ...prev, qualificationGroups: updater(prev.qualificationGroups || []) }));
    setErrors((prev) => (prev.qualificationGroups ? { ...prev, qualificationGroups: undefined } : prev));
  };

  const validate = () => {
    const next = {};
    if (!form.departmentId) next.departmentId = "Department is required";
    if (!form.positionTitleId) next.positionTitleId = "Position Title is required";
    if (!form.locationId) next.locationId = "Location is required";
    const hasRoles = Boolean(form.jobDescription.trim());
    const hasJd = Boolean(jdDoc || (jdDocUrl && !clearJdDoc));
    if (!hasRoles && !hasJd) {
      next.jobDescription = "Provide Roles & Responsibilities and/or a JD document";
      next.jdDoc = "Provide Roles & Responsibilities and/or a JD document";
    }
    const hasEducation = (form.qualificationGroups || []).some((g) =>
      (g.educations || []).some((e) => e.educationQualificationId)
    );
    if (!hasEducation) next.qualificationGroups = "Add at least one Education Requirement";
    if (!form.employmentType) next.employmentType = "Employment Type is required";
    if (!form.hiringType) next.hiringType = "Hiring type is required";
    if (form.employmentType === "CONTRACT" && !form.contractualPeriod.trim()) {
      next.contractualPeriod = "Contractual Period is required for Contract employment";
    }
    if (!form.vacancies || Number(form.vacancies) < 1) {
      next.vacancies = "Number of Positions to be Hired is required";
    }
    // Min + max experience both mandatory; digits-only 0–99; max >= min.
    if (form.minExperienceYears === "") {
      next.minExperienceYears = "Minimum experience is required";
    } else if (!/^\d{1,2}$/.test(form.minExperienceYears)) {
      next.minExperienceYears = "Enter 1–2 digits";
    }
    if (form.maxExperienceYears === "") {
      next.maxExperienceYears = "Maximum experience is required";
    } else if (!/^\d{1,2}$/.test(form.maxExperienceYears)) {
      next.maxExperienceYears = "Enter 1–2 digits";
    }
    if (!next.minExperienceYears && !next.maxExperienceYears
        && Number(form.maxExperienceYears) < Number(form.minExperienceYears)) {
      next.maxExperienceYears = "Maximum experience cannot be less than minimum";
    }
    if (form.minCtc !== "" && Number(form.minCtc) < 0) next.minCtc = "Minimum CTC cannot be negative";
    if (form.maxCtc !== "" && Number(form.maxCtc) < 0) next.maxCtc = "Maximum CTC cannot be negative";
    if (form.minCtc !== "" && form.maxCtc !== "" && Number(form.maxCtc) < Number(form.minCtc)) {
      next.maxCtc = "Maximum CTC cannot be less than minimum CTC";
    }
    // Indent / approval fields optional (Plant_03) — validate only when filled.
    if (isApprovedByOthers && !form.approvedByOtherText.trim()) {
      next.approvedByOtherText = "Please enter the approver's name for 'Others'";
    }
    if (form.approvedOn && form.approvedOn > todayStr()) {
      next.approvedOn = "Approved On cannot be a future date";
    }
    if (!form.medicalFitnessRequired) next.medicalFitnessRequired = "Medical Fitness Required must be checked";
    setErrors(next);

    // Scroll to the first invalid field, in the same top-to-bottom order they appear on the page.
    const fieldOrder = [
      "departmentId", "positionTitleId", "locationId", "jobDescription", "jdDoc",
      "qualificationGroups", "minExperienceYears", "maxExperienceYears", "minCtc", "maxCtc",
      "employmentType", "hiringType", "contractualPeriod", "vacancies", "medicalFitnessRequired",
      "approvedById", "approvedOn", "approvedByOtherText", "approvalDoc",
    ];
    const firstErrorField = fieldOrder.find((f) => next[f]);
    if (firstErrorField) {
      fieldRefs.current[firstErrorField]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (viewOnly) return;
    if (submittingRef.current) return;
    if (!validate()) return;

    submittingRef.current = true;
    setSaving(true);
    try {
      const positionPayload = {
        requisitionId,
        departmentId: form.departmentId,
        locationId: form.locationId,
        positionTitleId: form.positionTitleId,
        jobDescription: form.jobDescription,
        rolesResponsibilities: form.jobDescription || null,
        qualificationGroups: (form.qualificationGroups || [])
          .map((g) => ({
            educations: (g.educations || [])
              .filter((e) => e.educationQualificationId)
              .map((e) => ({
                educationQualificationId: e.educationQualificationId,
                specializationIds: (e.specializationIds || []).filter(Boolean),
                certificationIds: (e.certificationIds || []).filter(Boolean),
              })),
          }))
          .filter((g) => g.educations.length > 0),
        minExperienceYears: form.minExperienceYears === "" ? null : Number(form.minExperienceYears),
        maxExperienceYears: form.maxExperienceYears === "" ? null : Number(form.maxExperienceYears),
        minCtc: form.minCtc === "" ? null : Number(form.minCtc),
        maxCtc: form.maxCtc === "" ? null : Number(form.maxCtc),
        medicalFitnessRequired: form.medicalFitnessRequired,
        employmentType: form.employmentType,
        hiringType: form.hiringType,
        contractualPeriod: form.employmentType === "CONTRACT" ? (form.contractualPeriod || null) : null,
        vacancies: Number(form.vacancies),
        approvedById: form.approvedById || null,
        approvedByOtherText: isApprovedByOthers ? form.approvedByOtherText : null,
        approvedOn: form.approvedOn || null,
        // Reuse master JD path when no new upload; clear flags remove stored docs.
        jdDocUrl: !jdDoc && !clearJdDoc ? (jdDocUrl || null) : null,
        clearJdDoc: clearJdDoc && !jdDoc,
        clearApprovalDoc: clearApprovalDoc && !approvalDoc,
      };

      const formData = new FormData();
      formData.append("position", JSON.stringify(positionPayload));
      if (approvalDoc) {
        formData.append("approvalDoc", approvalDoc);
      }
      if (jdDoc) {
        formData.append("jdDoc", jdDoc);
      }

      if (editingPosition) {
        await recruiterApiService.updatePosition(editingPosition.id, formData);
        toast.success("Position updated successfully");
      } else {
        await recruiterApiService.createPosition(formData);
        toast.success("Position added successfully");
      }
      goReturn();
    } catch (e) {
      toast.error(e.response?.data?.message || "Failed to save position");
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="app-card">
      <div className="list-card-title-wrap mb-1">
        <i className={`bi ${viewOnly ? "bi-eye-fill" : "bi-briefcase-fill"}`} />
        <span className="list-card-title" style={{ fontSize: "1.1rem" }}>
          {viewOnly ? "View Position" : editingPosition ? "Edit Position" : "Add New Position"}
        </span>
      </div>
      <div className="page-subtitle mb-2">
        {viewOnly ? "Position details for this requisition." : "Fill in the role details below."}
      </div>
      {requisition && (
        <div className="mb-3">
          <span className="badge bg-light text-dark border me-2">{requisition.requisitionCode}</span>
          <span className="text-muted">{requisition.title}</span>
        </div>
      )}
      <hr className="mb-4" style={{ borderColor: "var(--card-border)" }} />

      <fieldset disabled={viewOnly} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="row">
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.departmentId = el)}>
          <label className="form-label">Department <span className="text-danger">*</span></label>
          <select
            className={`form-select ${errors.departmentId ? "is-invalid" : ""}`}
            value={form.departmentId}
            disabled={departmentLocked}
            onChange={(e) => { handleDepartmentChange(e.target.value); setErrors((prev) => (prev.departmentId ? { ...prev, departmentId: undefined } : prev)); }}
          >
            <option value="">Select</option>
            {filteredDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}{d.code ? ` (${d.code})` : ""}</option>)}
          </select>
          {departmentLocked && (
            <small className="text-muted">Fixed by this requisition.</small>
          )}
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.departmentId || ""}</div>
        </div>
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.positionTitleId = el)}>
          <label className="form-label">Position Title <span className="text-danger">*</span></label>
          <select
            className={`form-select ${errors.positionTitleId ? "is-invalid" : ""}`}
            value={form.positionTitleId}
            onChange={(e) => { handlePositionTitleChange(e.target.value); setErrors((prev) => (prev.positionTitleId ? { ...prev, positionTitleId: undefined } : prev)); }}
            disabled={!form.departmentId}
          >
            <option value="">{form.departmentId ? "Select" : "Select a Department first"}</option>
            {positionTitles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.positionTitleId || ""}</div>
        </div>
      </div>

      <div className="mb-3" ref={(el) => (fieldRefs.current.locationId = el)}>
        <label className="form-label">Location <span className="text-danger">*</span></label>
        <select
          className={`form-select ${errors.locationId ? "is-invalid" : ""}`}
          value={form.locationId}
          disabled={locationLocked}
          onChange={(e) => setField("locationId", e.target.value)}
        >
          <option value="">Select</option>
          {filteredLocations.map((l) => <option key={l.id} value={l.id}>{l.name}{l.code ? ` (${l.code})` : ""}</option>)}
        </select>
        {locationLocked && Boolean(requisition?.locationId) && !plantLocationLocked && (
          <small className="text-muted">Fixed by this requisition.</small>
        )}
        {plantLocationLocked && (
          <small className="text-muted">Fixed to your work location ({currentUser.locationName || "plant"}).</small>
        )}
        {!locationLocked && currentUser?.corporateAccess && (
          <small className="text-muted">Corporate can choose any plant for this position.</small>
        )}
        {!locationLocked && form.departmentId && !currentUser?.corporateAccess && (
          <small className="text-muted">Locations filtered by this department&apos;s HRMS business units.</small>
        )}
        <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.locationId || ""}</div>
      </div>
      </fieldset>

      {/* Outside the disabled fieldset so View JD stays clickable when locked; still inside the grey card. */}
      <div
        className="mb-3 border rounded p-3"
        style={{ background: "var(--bs-gray-100, #f8f9fa)" }}
        ref={(el) => {
          fieldRefs.current.jobDescription = el;
          fieldRefs.current.jdDoc = el;
        }}
      >
        <div className="d-flex align-items-start justify-content-between flex-wrap gap-2 mb-3">
          <div>
            <label className="form-label mb-1">Roles &amp; responsibilities / JD</label>
            <div className="text-muted fs-13">
              Provide Roles &amp; Responsibilities and/or a JD document (at least one required).
            </div>
          </div>
        </div>

        <div className="mb-3">
          <label className="form-label">Roles &amp; Responsibilities</label>
          <textarea
            className={`form-control ${errors.jobDescription ? "is-invalid" : ""}`}
            rows={4}
            value={form.jobDescription}
            onChange={(e) => setField("jobDescription", e.target.value)}
            disabled={viewOnly}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.jobDescription || ""}</div>
        </div>

        <div>
          <label className="form-label d-block">Job Description (JD) document</label>
          {!viewOnly && (
            <div className="d-flex flex-wrap align-items-center gap-2">
              <input
                ref={jdDocInputRef}
                type="file"
                className={`form-control ${errors.jdDoc ? "is-invalid" : ""}`}
                style={{ maxWidth: 420, background: "#fff" }}
                accept=".pdf,.docx,.png,.jpg,.jpeg"
                onChange={(e) => handleDocChange(e, {
                  setFile: setJdDoc,
                  setUrl: setJdDocUrl,
                  setClear: setClearJdDoc,
                  errorKey: "jdDoc",
                  label: "Job Description document",
                })}
              />
              {(jdDoc || jdDocUrl) && (
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => clearDoc({
                    inputRef: jdDocInputRef,
                    setFile: setJdDoc,
                    setUrl: setJdDocUrl,
                    setClear: setClearJdDoc,
                  })}
                >
                  Clear
                </button>
              )}
            </div>
          )}
          {!viewOnly && (
            <>
              <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.jdDoc || ""}</div>
              <small className="text-muted d-block">PDF, DOCX, PNG or JPEG.</small>
            </>
          )}
          {jdDoc && !jdDocUrl && (
            <small className="text-muted d-block mt-1">New file selected: {jdDoc.name}</small>
          )}
          {jdDocUrl && (
            <button
              type="button"
              className="btn btn-link p-0 mt-1"
              onClick={() => filePreview.openFile(jdDocUrl, "Job Description")}
            >
              <i className="bi bi-file-earmark-text me-1" /> View {viewOnly ? "" : "currently "}uploaded JD
            </button>
          )}
        </div>
      </div>
      <fieldset disabled={viewOnly} style={{ border: 0, padding: 0, margin: 0 }}>

      <div className="mb-3" ref={(el) => (fieldRefs.current.qualificationGroups = el)}>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
          <label className="form-label mb-0">
            Education &amp; certifications <span className="text-danger">*</span>
          </label>
          <small className="text-muted">Candidate must match any one group below.</small>
        </div>
        {(form.qualificationGroups || []).map((group, gi) => (
          <div key={gi} className="border rounded p-3 mb-3" style={{ background: "var(--bs-gray-100, #f8f9fa)" }}>
            <div className="d-flex align-items-center justify-content-between mb-2">
              <strong className="fs-13 text-uppercase" style={{ letterSpacing: "0.04em", color: "var(--primary, #1b5e3b)" }}>
                Group {gi + 1}
              </strong>
              {!viewOnly && (form.qualificationGroups || []).length > 1 && (
                <button
                  type="button"
                  className="btn btn-link btn-sm text-danger p-0"
                  title="Remove group"
                  onClick={() => updateGroups((groups) => groups.filter((_, i) => i !== gi))}
                >
                  <i className="bi bi-trash" /> Remove group
                </button>
              )}
            </div>

            {(group.educations || []).map((edu, ei) => {
              const eduId = edu.educationQualificationId || "";
              const specOptions = specsByEducation[eduId] || [];
              return (
                <div key={ei} className="border rounded p-2 mb-2" style={{ background: "#fff" }}>
                  <div className="row g-2 align-items-end">
                    <div className="col-md-4">
                      <label className="form-label fs-13">Education</label>
                      <select
                        className="form-select form-select-sm"
                        value={eduId}
                        disabled={viewOnly}
                        onChange={(e) => {
                          const v = e.target.value;
                          updateGroups((groups) => groups.map((g, i) => {
                            if (i !== gi) return g;
                            const educations = g.educations.map((row, j) => (
                              j === ei
                                ? { educationQualificationId: v, specializationIds: [], certificationIds: row.certificationIds || [] }
                                : row
                            ));
                            return { ...g, educations };
                          }));
                        }}
                      >
                        <option value="">Select education</option>
                        {educationQualifications.map((eq) => (
                          <option key={eq.id} value={eq.id}>{eq.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fs-13">Specializations</label>
                      <MultiCheckSelect
                        options={specOptions}
                        value={edu.specializationIds || []}
                        disabled={viewOnly || !eduId}
                        placeholder={eduId ? "Select specializations" : "Select education first"}
                        emptyHint="No specializations for this education"
                        onChange={(ids) => updateGroups((groups) => groups.map((g, i) => {
                          if (i !== gi) return g;
                          const educations = g.educations.map((row, j) => (
                            j === ei ? { ...row, specializationIds: ids } : row
                          ));
                          return { ...g, educations };
                        }))}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fs-13">Certification(s)</label>
                      <MultiCheckSelect
                        options={certifications}
                        value={edu.certificationIds || []}
                        disabled={viewOnly}
                        placeholder="Select certifications"
                        emptyHint="No certifications in master"
                        onChange={(ids) => updateGroups((groups) => groups.map((g, i) => {
                          if (i !== gi) return g;
                          const educations = g.educations.map((row, j) => (
                            j === ei ? { ...row, certificationIds: ids } : row
                          ));
                          return { ...g, educations };
                        }))}
                      />
                    </div>
                    <div className="col-md-1">
                      {!viewOnly && (group.educations || []).length > 1 && (
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm w-100"
                          title="Remove education row"
                          onClick={() => updateGroups((groups) => groups.map((g, i) => {
                            if (i !== gi) return g;
                            return { ...g, educations: g.educations.filter((_, j) => j !== ei) };
                          }))}
                        >
                          <i className="bi bi-x-lg" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {!viewOnly && (
              <button
                type="button"
                className="btn btn-outline-primary btn-sm mb-2"
                onClick={() => updateGroups((groups) => groups.map((g, i) => (
                  i === gi
                    ? { ...g, educations: [...(g.educations || []), emptyEducationRow()] }
                    : g
                )))}
              >
                <i className="bi bi-plus-lg me-1" /> Add education
              </button>
            )}

            {gi < (form.qualificationGroups || []).length - 1 && (
              <div className="text-center text-muted fw-semibold mt-3 mb-0" style={{ letterSpacing: "0.08em" }}>
                — OR —
              </div>
            )}
          </div>
        ))}

        {!viewOnly && (
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => updateGroups((groups) => [...groups, emptyQualificationGroup()])}
          >
            <i className="bi bi-plus-lg me-1" /> Add group
          </button>
        )}
        <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.qualificationGroups || ""}</div>
      </div>

      <div className="row">
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.minExperienceYears = el)}>
          <label className="form-label">Minimum Experience (years) <span className="text-danger">*</span></label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            className={`form-control ${errors.minExperienceYears ? "is-invalid" : ""}`}
            placeholder="e.g. 2"
            value={form.minExperienceYears}
            onChange={(e) => setField("minExperienceYears", sanitizeExperienceDigits(e.target.value))}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.minExperienceYears || ""}</div>
        </div>
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.maxExperienceYears = el)}>
          <label className="form-label">Maximum Experience (years) <span className="text-danger">*</span></label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            className={`form-control ${errors.maxExperienceYears ? "is-invalid" : ""}`}
            placeholder="e.g. 5"
            value={form.maxExperienceYears}
            onChange={(e) => setField("maxExperienceYears", sanitizeExperienceDigits(e.target.value))}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.maxExperienceYears || ""}</div>
        </div>
      </div>

      <div className="row">
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.minCtc = el)}>
          <label className="form-label">Minimum CTC (INR)</label>
          <input
            type="number"
            min={0}
            step="1"
            className={`form-control ${errors.minCtc ? "is-invalid" : ""}`}
            placeholder="e.g. 500000"
            value={form.minCtc}
            onChange={(e) => setField("minCtc", e.target.value)}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.minCtc || ""}</div>
        </div>
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.maxCtc = el)}>
          <label className="form-label">Maximum CTC (INR)</label>
          <input
            type="number"
            min={0}
            step="1"
            className={`form-control ${errors.maxCtc ? "is-invalid" : ""}`}
            placeholder="e.g. 800000"
            value={form.maxCtc}
            onChange={(e) => setField("maxCtc", e.target.value)}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.maxCtc || ""}</div>
        </div>
      </div>

      <div className="row align-items-end">
        <div className="col-md-4 mb-3" ref={(el) => (fieldRefs.current.hiringType = el)}>
          <label className="form-label">Hiring type <span className="text-danger">*</span></label>
          <select
            className={`form-select ${errors.hiringType ? "is-invalid" : ""}`}
            value={form.hiringType}
            onChange={(e) => setField("hiringType", e.target.value)}
          >
            <option value="">Select</option>
            <option value="NEW_POSITION">New position</option>
            <option value="REPLACEMENT">Replacement</option>
          </select>
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.hiringType || ""}</div>
        </div>
        <div className="col-md-4 mb-3" ref={(el) => (fieldRefs.current.employmentType = el)}>
          <label className="form-label">Employment Type <span className="text-danger">*</span></label>
          <select
            className={`form-select ${errors.employmentType ? "is-invalid" : ""}`}
            value={form.employmentType}
            onChange={(e) => {
              const employmentType = e.target.value;
              setForm((prev) => ({
                ...prev,
                employmentType,
                contractualPeriod: employmentType === "CONTRACT" ? prev.contractualPeriod : "",
              }));
              setErrors((prev) => (prev.employmentType ? { ...prev, employmentType: undefined } : prev));
            }}
          >
            <option value="">Select</option>
            <option value="REGULAR">Regular</option>
            <option value="CONTRACT">Contract</option>
          </select>
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.employmentType || ""}</div>
        </div>
        {form.employmentType === "CONTRACT" && (
          <div className="col-md-4 mb-3" ref={(el) => (fieldRefs.current.contractualPeriod = el)}>
            <label className="form-label">Contractual Period <span className="text-danger">*</span></label>
            <input
              className={`form-control ${errors.contractualPeriod ? "is-invalid" : ""}`}
              placeholder="6 months"
              value={form.contractualPeriod}
              onChange={(e) => setField("contractualPeriod", e.target.value)}
            />
            <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.contractualPeriod || ""}</div>
          </div>
        )}
        <div className="col-md-4 mb-3" ref={(el) => (fieldRefs.current.vacancies = el)}>
          <label className="form-label">Number of Positions to be Hired <span className="text-danger">*</span></label>
          <input
            type="number"
            min={1}
            className={`form-control ${errors.vacancies ? "is-invalid" : ""}`}
            placeholder="Enter number"
            value={form.vacancies}
            onChange={(e) => setField("vacancies", e.target.value)}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.vacancies || ""}</div>
        </div>
      </div>

      <div className="mb-3" ref={(el) => (fieldRefs.current.medicalFitnessRequired = el)}>
        <div className="form-check">
          <input
            type="checkbox"
            className={`form-check-input ${errors.medicalFitnessRequired ? "is-invalid" : ""}`}
            id="medicalFitnessRequired"
            checked={form.medicalFitnessRequired}
            onChange={(e) => {
              const checked = e.target.checked;
              setForm((prev) => ({ ...prev, medicalFitnessRequired: checked }));
              setErrors((prev) => ({ ...prev, medicalFitnessRequired: checked ? undefined : "Medical Fitness Required must be checked" }));
            }}
          />
          {/* Bootstrap turns a label red next to an .is-invalid checkbox; keep it normal - only the message is red. */}
          <label className="form-check-label" htmlFor="medicalFitnessRequired" style={{ fontSize: "0.875rem", color: "var(--bs-body-color)" }}>
            Medical Fitness Required <span className="text-danger">*</span>
          </label>
        </div>
        <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.medicalFitnessRequired || ""}</div>
      </div>

      <hr className="my-3" />
      <h6>Indent Approval</h6>
      <div className="row">
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.approvedById = el)}>
          <label className="form-label">Approved By</label>
          <select className={`form-select ${errors.approvedById ? "is-invalid" : ""}`} value={form.approvedById} onChange={(e) => setField("approvedById", e.target.value)}>
            <option value="">Select</option>
            {approvedByRoles.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.approvedById || ""}</div>
        </div>
        <div className="col-md-6 mb-3" ref={(el) => (fieldRefs.current.approvedOn = el)}>
          <label className="form-label">Approved On</label>
          <div className="d-flex align-items-center gap-2">
            <div className="flex-grow-1">
              <DateInput value={form.approvedOn} max={todayStr()} disabled={viewOnly} onChange={(v) => setField("approvedOn", v)} />
            </div>
            {!viewOnly && form.approvedOn && (
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setField("approvedOn", "")}>
                Clear
              </button>
            )}
          </div>
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.approvedOn || ""}</div>
        </div>
      </div>
      {isApprovedByOthers && (
        <div className="mb-3" ref={(el) => (fieldRefs.current.approvedByOtherText = el)}>
          <label className="form-label">Approver&apos;s Name <span className="text-danger">*</span></label>
          <input
            className={`form-control ${errors.approvedByOtherText ? "is-invalid" : ""}`}
            placeholder="Enter approver's name"
            value={form.approvedByOtherText}
            onChange={(e) => setField("approvedByOtherText", e.target.value)}
          />
          <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.approvedByOtherText || ""}</div>
        </div>
      )}
      </fieldset>

      <div className="mb-3" ref={(el) => (fieldRefs.current.approvalDoc = el)}>
        <label className="form-label d-block">Upload Approval Email/Document</label>
        {!viewOnly && (
          <>
            <div className="d-flex flex-wrap align-items-center gap-2">
              <input
                ref={approvalDocInputRef}
                type="file"
                className={`form-control ${errors.approvalDoc ? "is-invalid" : ""}`}
                style={{ maxWidth: 420 }}
                accept=".pdf,.docx,.png,.jpg,.jpeg"
                onChange={(e) => handleDocChange(e, {
                  setFile: setApprovalDoc,
                  setUrl: setApprovalDocUrl,
                  setClear: setClearApprovalDoc,
                  errorKey: "approvalDoc",
                  label: "Approval document",
                })}
              />
              {(approvalDoc || approvalDocUrl) && (
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() => clearDoc({
                    inputRef: approvalDocInputRef,
                    setFile: setApprovalDoc,
                    setUrl: setApprovalDocUrl,
                    setClear: setClearApprovalDoc,
                  })}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="text-danger fs-13 mt-1" style={{ minHeight: "18px" }}>{errors.approvalDoc || ""}</div>
            <small className="text-muted d-block">Scanned copy, email attachment, or screenshot of management approval.</small>
          </>
        )}
        {approvalDocUrl && (
          <button
            type="button"
            className="btn btn-link p-0 mt-1"
            onClick={() => filePreview.openFile(approvalDocUrl, "Approval Document")}
          >
            <i className="bi bi-file-earmark-text me-1" /> View {viewOnly ? "" : "currently "}uploaded document
          </button>
        )}
        {approvalDoc && !approvalDocUrl && (
          <small className="text-muted d-block mt-1">New file selected: {approvalDoc.name}</small>
        )}
      </div>

      <div className="d-flex justify-content-end gap-2 mt-3">
        <button className="btn btn-outline-secondary" onClick={goReturn}>
          {viewOnly ? "Back" : "Cancel"}
        </button>
        {!viewOnly && (
          <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
            {saving ? (editingPosition ? "Updating..." : "Saving...") : editingPosition ? "Update Position" : "Save Position"}
          </button>
        )}
      </div>

      {autofillPrompt && (
        <ConfirmModal
          title="Apply Position Master Defaults?"
          message="This position title has default Roles & Responsibilities / Experience / JD document set up in the Position Master. Apply them here? Only fields that have master values (including min/max experience and JD) will replace your current entries."
          confirmLabel="Use Defaults"
          cancelLabel="Keep My Entries"
          onConfirm={applyAutofill}
          onCancel={() => setAutofillPrompt(null)}
        />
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

export default AddPosition;
