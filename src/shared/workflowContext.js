/**
 * One-shot return context for list → detail → back flows (schedule, add position, etc.).
 *
 * Only survives an intentional leave/return. Cleared on consume, sidebar clicks, and
 * after applying route state — so refresh and manual left-nav remounts start fresh.
 */
const PREFIX = "rms.return.";

export function stashReturnContext(key, value) {
  try {
    if (!value || typeof value !== "object") {
      sessionStorage.removeItem(PREFIX + key);
      return;
    }
    sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* private mode / quota — ignore */
  }
}

/** Read and delete. Returns null if missing/invalid. */
export function takeReturnContext(key) {
  try {
    const storageKey = PREFIX + key;
    const raw = sessionStorage.getItem(storageKey);
    sessionStorage.removeItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/** Drop any pending return contexts (sidebar / manual leave). */
export function clearAllReturnContexts() {
  try {
    const toRemove = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(PREFIX)) toRemove.push(k);
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
    // Drop legacy continuous-save keys from the first continuity pass.
    sessionStorage.removeItem("rms.workflow.candidate-workflow");
    sessionStorage.removeItem("rms.workflow.job-postings");
  } catch {
    /* ignore */
  }
}
