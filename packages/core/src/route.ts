import { parsePersonSegments, personSegments, type PersonRef } from "./personNavigation";

/** Per-tab URLs. Pure helpers so the paths can be tested. The apps hold the state and call these on load, on back/forward and after each render. */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const OFFICE_TABS = ["home", "registers", "rooms", "onboarding", "people", "activity", "notes", "finance"] as const;
export type OfficeTab = (typeof OFFICE_TABS)[number];
export type TeacherView = "home" | "day" | "timetable" | "notes" | "messages";
export type ParentTab = "home" | "timetable" | "register" | "reports" | "messages" | "invoices";

/** Path segments after the app base ("/staff/" on the test site, "/" on its own host). */
export function routeSegs(base: string, pathname: string): string[] {
  const b = base.endsWith("/") ? base : base + "/";
  const rest = pathname.startsWith(b) ? pathname.slice(b.length) : pathname.replace(/^\/+/, "");
  return rest.split("/").filter(Boolean);
}
export const joinPath = (base: string, segs: string[]): string => (base.endsWith("/") ? base : base + "/") + segs.join("/");

export interface StaffRoute { tView: TeacherView; oTab: OfficeTab; date: string; profile: boolean; person: PersonRef | null }
export function parseStaffRoute(role: "teacher" | "office", segs: string[]): StaffRoute {
  const r: StaffRoute = { tView: "home", oTab: "home", date: "", profile: false, person: null };
  const [a, b] = segs;
  if (a === "profile") { r.profile = true; return r; }
  const person = parsePersonSegments(segs);
  if (person) { r.person = person; return r; }
  if (role === "office") { if (a === "invites") { r.oTab = "onboarding"; return r; } if ((OFFICE_TABS as readonly string[]).includes(a ?? "")) r.oTab = a as OfficeTab; return r; }
  if (a === "register") { r.tView = "day"; if (b && ISO_DATE.test(b)) r.date = b; }
  else if (a === "timetable") r.tView = "timetable";
  else if (a === "notes") r.tView = "notes";
  else if (a === "messages") r.tView = "messages";
  return r;
}
export function staffSegs(role: "teacher" | "office", s: { tView: TeacherView; oTab: OfficeTab; date: string; profile: boolean; person?: PersonRef | null }): string[] {
  if (s.person) return personSegments(s.person);
  if (s.profile) return ["profile"];
  if (role === "office") return s.oTab === "home" ? [] : [s.oTab];
  if (s.tView === "day") return s.date && ISO_DATE.test(s.date) ? ["register", s.date] : ["register"];
  return s.tView === "home" ? [] : [s.tView];
}

export function parseParentRoute(segs: string[]): { tab: ParentTab; profile: boolean; teacherId: string; invoiceId?: string; person?: PersonRef } {
  const a = segs[0];
  if (a === "invoices") return { tab: "invoices", profile: false, teacherId: "", ...(segs[1] ? {invoiceId: /^[A-Z0-9-]+$/.test(segs[1]) ? segs[1] : "invalid"} : {}) };
  if (a === "profile") return { tab: "home", profile: true, teacherId: "" };
  const person = parsePersonSegments(segs);
  if (person) return person.kind === "teacher" ? {tab:"home",profile:false,teacherId:person.id} : {tab:"home",profile:false,teacherId:"",person};
  return { tab: a === "timetable" || a === "register" || a === "reports" || a === "messages" ? a : "home", profile: false, teacherId: "" };
}
export const parentSegs = (s: { tab: ParentTab; profile: boolean; teacherId?: string; invoiceId?: string; person?: PersonRef | null }): string[] => (s.person ? personSegments(s.person) : s.teacherId ? ["teachers", encodeURIComponent(s.teacherId)] : s.profile ? ["profile"] : s.tab === "home" ? [] : s.tab === "invoices" && s.invoiceId ? [s.tab, encodeURIComponent(s.invoiceId)] : [s.tab]);
