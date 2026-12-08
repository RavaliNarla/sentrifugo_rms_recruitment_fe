/**
 * HRMS department ↔ business-unit (location) link.
 * Same rule as Job / Position create: all departments when no location is chosen;
 * once a location is chosen, only departments linked to that BU stay selectable.
 */
export const deptLinkedToLocation = (dept, loc) => {
  if (!dept || !loc) return true;
  const locHrms = loc.hrmsId != null ? String(loc.hrmsId).trim() : "";
  if (!locHrms) return true;
  const raw = dept.businessUnitHrmsIds;
  const buIds = Array.isArray(raw)
    ? raw
    : typeof raw === "string" && raw.trim()
      ? raw.split(",").map((s) => s.trim()).filter(Boolean)
      : [];
  if (!buIds.length) return false;
  return buIds.map(String).includes(locHrms);
};
