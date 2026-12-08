/**
 * Display privilege section summary (topbar pill, Users table, profile fallback).
 * Grammar: "Admin, Recruiter and Interviewer" — lowercase "and", no comma before it.
 */
export const formatPrivilegeSummary = (role = "") => {
  if (!role) return "";
  let text = String(role).replace(/_/g, " ").trim();
  // Normalize legacy / title-cased joins: ", And " / ", and " → " and "
  text = text.replace(/\s*,\s*and\s+/gi, " and ");
  // Title-case words except the conjunction "and"
  return text
    .split(/\s+/)
    .map((word) => {
      if (word.toLowerCase() === "and") return "and";
      if (!word) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
};
