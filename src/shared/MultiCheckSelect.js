import React, { useEffect, useRef, useState } from "react";

/**
 * Compact multi-select via checkbox dropdown (no extra dependency).
 * value: string[] of option ids; options: { id, name }[].
 */
const MultiCheckSelect = ({
  options = [],
  value = [],
  onChange,
  placeholder = "Select",
  disabled = false,
  emptyHint = "No options",
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const selected = Array.isArray(value) ? value.map(String) : [];

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const toggle = (id) => {
    const sid = String(id);
    const next = selected.includes(sid)
      ? selected.filter((x) => x !== sid)
      : [...selected, sid];
    onChange(next);
  };

  const label = (() => {
    if (!selected.length) return placeholder;
    const names = options
      .filter((o) => selected.includes(String(o.id)))
      .map((o) => o.name);
    if (!names.length) return `${selected.length} selected`;
    if (names.length <= 2) return names.join(", ");
    return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
  })();

  return (
    <div className="position-relative" ref={wrapRef}>
      <button
        type="button"
        className="form-select text-start"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
      >
        <span className={selected.length ? "" : "text-muted"}>{label}</span>
      </button>
      {open && !disabled && (
        <div
          className="border bg-white shadow-sm rounded mt-1 p-2"
          style={{ position: "absolute", zIndex: 20, left: 0, right: 0, maxHeight: 220, overflowY: "auto" }}
        >
          {options.length === 0 ? (
            <div className="text-muted fs-13 px-1 py-1">{emptyHint}</div>
          ) : (
            options.map((o) => {
              const sid = String(o.id);
              const checked = selected.includes(sid);
              return (
                <label key={sid} className="d-flex align-items-center gap-2 px-1 py-1 mb-0" style={{ cursor: "pointer" }}>
                  <input type="checkbox" className="form-check-input m-0" checked={checked} onChange={() => toggle(sid)} />
                  <span className="fs-13">{o.name}</span>
                </label>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default MultiCheckSelect;
