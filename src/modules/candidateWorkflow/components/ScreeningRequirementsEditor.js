import React from "react";
import "./ScreeningPool.css";

export const defaultScreeningRequirements = () => ({
  employment: {
    offerAppointmentLetter: true,
    payslipsLast3Months: true,
    form16OrAnnualIncome: true,
    experienceLetterIfRelieved: true,
    previousCompanyExperienceLetters: true,
  },
  education: {
    tenth: true,
    intermediate: true,
    diploma: false,
    graduation: true,
    postGraduation: false,
  },
});

const EMPLOYMENT_ITEMS = [
  ["offerAppointmentLetter", "Offer / Appointment letter"],
  ["payslipsLast3Months", "Recent 3 months payslips"],
  ["form16OrAnnualIncome", "Form 16 / Annual income certificate"],
  ["experienceLetterIfRelieved", "Experience letter (if relieved)", "Candidate can mark “still working here” instead"],
  ["previousCompanyExperienceLetters", "Previous companies — experience letters", "Optional for the candidate (0 or more)"],
];

const EDUCATION_ITEMS = [
  ["tenth", "10th certificate"],
  ["intermediate", "Intermediate", "Either Intermediate or Diploma"],
  ["diploma", "Diploma", "Either Intermediate or Diploma"],
  ["graduation", "Graduation"],
  ["postGraduation", "Post graduation"],
];

/** Intermediate and Diploma are alternatives — ticking one clears the other. */
const EXCLUSIVE = { intermediate: "diploma", diploma: "intermediate" };

export const hasAnyRequirement = (req) => {
  const values = [...Object.values(req?.employment || {}), ...Object.values(req?.education || {})];
  return values.some(Boolean);
};

const ScreeningRequirementsEditor = ({ value, onChange, disabled }) => {
  const base = defaultScreeningRequirements();
  const emp = { ...base.employment, ...(value?.employment || {}) };
  const edu = { ...base.education, ...(value?.education || {}) };

  const setEmp = (key, checked) => onChange({ employment: { ...emp, [key]: checked }, education: edu });
  const setEdu = (key, checked) => {
    const next = { ...edu, [key]: checked };
    if (checked && EXCLUSIVE[key]) next[EXCLUSIVE[key]] = false;
    onChange({ employment: emp, education: next });
  };

  const Item = ({ id, checked, label, hint, onToggle }) => (
    <label className={`sp-req-item ${checked ? "on" : ""} ${disabled ? "disabled" : ""}`} htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        className="form-check-input m-0"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onToggle(e.target.checked)}
      />
      <span>
        <span className="sp-req-label">{label}</span>
        {hint && <span className="sp-req-hint">{hint}</span>}
      </span>
    </label>
  );

  return (
    <div className="row g-3">
      <div className="col-md-6">
        <div className="sp-req-group">
          <div className="sp-req-head">
            <i className="bi bi-briefcase" /> Employment
          </div>
          {EMPLOYMENT_ITEMS.map(([key, label, hint]) => (
            <Item key={key} id={`req-emp-${key}`} checked={emp[key]} label={label} hint={hint} onToggle={(v) => setEmp(key, v)} />
          ))}
        </div>
      </div>
      <div className="col-md-6">
        <div className="sp-req-group">
          <div className="sp-req-head">
            <i className="bi bi-mortarboard" /> Education
          </div>
          {EDUCATION_ITEMS.map(([key, label, hint]) => (
            <Item key={key} id={`req-edu-${key}`} checked={edu[key]} label={label} hint={hint} onToggle={(v) => setEdu(key, v)} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default ScreeningRequirementsEditor;
