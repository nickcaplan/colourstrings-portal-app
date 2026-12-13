// Configurable product choices. Each is a flag so the answer is a one-line change.
export const config = {
  // Teachers register each pupil in turn, each tap saves that one mark,
  // nothing is assumed, and "Register done" is refused until every lesson is marked. No flag needed.
  // DECISION PENDING: who besides the office sees the missing-register dashboard.
  dashboardRoles: ["office"] as const,
  // Placeholder lesson date for the demo data.
  demoDate: "2026-12-12",
};
