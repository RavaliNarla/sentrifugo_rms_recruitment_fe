/**
 * Lightweight session continuity for list → detail → back flows.
 * Additive only: callers keep using route state; this survives remounts / sidebar clicks.
 */
const prefix = "rms.workflow.";

export function loadWorkflowContext(key) {
  try {
    const raw = sessionStorage.getItem(prefix + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function saveWorkflowContext(key, value) {
  try {
    if (!value || typeof value !== "object") {
      sessionStorage.removeItem(prefix + key);
      return;
    }
    sessionStorage.setItem(prefix + key, JSON.stringify(value));
  } catch {
    /* private mode / quota — ignore */
  }
}
