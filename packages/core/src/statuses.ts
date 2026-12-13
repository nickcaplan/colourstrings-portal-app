// The register has exactly five values. Anything else is retired.
export type Status = "present" | "late" | "absent" | "cancelled" | "not_applicable";

// counts_as_attended: Present, Late. needs_note: Absent. informational: Cancelled and N/A are left out of every count
// (lessons, attended, absent, attendance %), so they never count against a pupil.
export type Meaning = "counts_as_attended" | "needs_note" | "informational";

export interface StatusInfo { id: Status; label: string; chip: string; meaning: Meaning }

export const STATUSES: StatusInfo[] = [
  { id: "present", label: "Present", chip: "Present", meaning: "counts_as_attended" },
  { id: "late", label: "Late", chip: "Late", meaning: "counts_as_attended" },
  { id: "absent", label: "Absent", chip: "Absent", meaning: "needs_note" },
  { id: "cancelled", label: "Cancelled", chip: "Cancelled", meaning: "informational" },
  { id: "not_applicable", label: "N/A", chip: "NA", meaning: "informational" },
];

/** Old values from the current admin site, mapped to the five. Rearranged and Deputy map to N/A. Any other unknown text maps to null: left unmarked and listed in the import report, never guessed. */
export const LEGACY_STATUS: Record<string, Status | null> = {
  "": null, Present: "present", "Present Online": "present", Late: "late", Excused: "absent", Absent: "absent",
  Rearranged: "not_applicable", Deputy: "not_applicable", Cancelled: "cancelled", "N/A": "not_applicable",
};

export const statusInfo = (id: Status): StatusInfo =>
  STATUSES.find((s) => s.id === id) ?? STATUSES[0];
