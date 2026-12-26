import type { TeacherContactRole } from './teacherContactsRoute';
import { stagingDirectEntry } from "./stagingDirectEntry";
import { stagingFiction, stagingDays, stagingMessageHistory, stagingFormerTeachers, stagingTeacherRecord } from "./stagingFiction";
import { SAMPLE_PARENT_INVOICES, GUEST_NOT_YET_DUE, type ParentInvoice } from "./parentInvoices";
// MOCK DATA ONLY (screens say nothing about this, so keep this note). Placeholder people, saved in this browser's localStorage. No real pupil data belongs here.
// Replaced by a Supabase-backed RegisterStore once a project exists (decision pending).
import { htmlToText, sanitizeEmailHtml } from "./richtext";
import { requireTourWritable, tourReadOnly } from "./tourState";
import { config } from "./config";
import { clock, longDate, fmtDate, dayWord, realToday, ordDateText, joinNames } from "./format";
import { statusInfo } from "./statuses";
import type { Status } from "./statuses";
import type {
  NoteItem, ParentNote, AbsenceReport, AddLessonInput, CancelScope, DateChip, EmailInput, EmailLogRow, OverviewFilter, NoteInput, Overview, OverviewRow, PortalView,
  RegisterStore, MsgItem, Thread, TeacherThread, ColleagueThread, MessageAudience, ComposeInput, MessageTarget, Role, HeldRole, StaffRoleRow, AuditEntry, AuditCat, OnboardRow, OnboardStatus, Session, SlotView, TeacherDay, TeacherTimetable, TeacherTimetableDate, Profile, Notice, TimetableView, RegisterView, RoomWeek, Invite, InviteInfo, InviteInput, ReportStage, OfficeReports, TeacherReports, ParentReport, OfficeReportRow,
} from "./types";
import { REPORT_STAGES, HELD_ROLES, HELD_ROLE_LABEL, HOD_DEPARTMENTS } from "./types";

// Optional deploy-time dataset (a script that sets window.__CMS_DEMO__). It is never part of this repo: see README "Demo data".
interface DemoOverride { /** Test site only: register marks from earlier weeks (fictional). */ marks?: State["marks"]; /** Test site only: messages already sent by teachers (fictional). */ emails?: State["emails"]; /** Test site only: reports published in earlier years (fictional), by pupil id. */ history?: { year: number; pupilId: string; label: string; teacher: string; text: string }[]; /** Test site only: end of year reports stage and a few written reports (fictional). */ reportStage?: ReportStage; reports?: { key: string; teacherId: string; text: string; at: string }[]; /** Test site only: last sign-in per email, and earlier invites (fictional). */ logins?: Record<string, string>; invites?: { id: string; role: "teacher" | "parent"; name: string; email: string; childIds?: string[]; children?: string[]; state: "pending" | "accepted" | "revoked" | "expired"; at: string; daysAgo: number }[]; /** Test site only: earlier office-log entries, fictional. */ audit?: AuditEntry[]; /** Test site only: rooms "teacherId|date" set as if the office had entered them. */ rooms?: Record<string, string>; teachers: Teacher[]; slots: Slot[]; accounts: { email: string; password: string; session: Session }[]; portal: { id: string; name: string; time: string; teacher: string; what: string }; /** Test site only: parent userId -> their children's pupil ids (multi-child families). */ families?: Record<string, string[]> }
import { legacyAccounts, legacySeed, legacyRoom, legacyGroup } from "./legacyFixture";
const CLEAN = import.meta.env.VITE_STAGING_FICTION === "1" || import.meta.env.MODE === "portal-guest";
const OVERRIDE: DemoOverride | null = CLEAN ? stagingFiction : (globalThis as { __CMS_DEMO__?: DemoOverride }).__CMS_DEMO__ ?? null;
const PORTAL_PUPIL = OVERRIDE?.portal.id ?? (CLEAN ? "p-fixture-0" : "p-demo-juno");
const PORTAL_NAME = OVERRIDE?.portal.name ?? (CLEAN ? "" : "Juno Valegrove");
const KEY = CLEAN ? "cms-portal-staging-fiction-v1" : OVERRIDE ? "cms-portal-demo-v4" : "cms-portal-demo-v1";

export const LOCAL_TEACHER_DEPARTMENTS = ["Piano", "Flute", "Violin/Viola", "Cello/Bass", "Guitar", "Kindergarten"] as const;
interface Teacher { id: string; name: string; room: string; display?: string; localDepartment?: string }
interface LocalPupil { id: string; name: string; teacherId: string }
interface Slot { id: string; teacherId: string; date: string; time: string; title: string; kind: "instrument" | "group"; pupilId?: string; group?: string; department?: string; instrument?: string }
export type TermLessonChange = { slotId: string; termId: string; from: string; weekday: number; start: string; end: string; instrument: string };
export const termWeekStart = (iso: string): string => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - (d.getUTCDay()+6)%7); return d.toISOString().slice(0,10); };
type PlannedOccurrence = { slot: Slot; date: string; time: string; instrument: string };
interface Mark { status: Status | null; at: string }
interface Note { id: string; slotId: string; pupilId: string; teacherId: string; text: string; shared: boolean; when: string; iso?: string; ts?: number; group?: string; title?: string; edited?: boolean }
interface ColleagueMessage { id: string; author: string; text: string; textHtml?: string; at: string; ts: number; read: boolean }
interface ColleagueConversation { id: string; sender: string; contactSender?: string; recipient: string; subject: string; messages: ColleagueMessage[] }
interface State {
  teachers: Teacher[];
  localPupils?: LocalPupil[];
  timetableChanges?: Record<string, PlannedOccurrence>;
  slots: Slot[];
  marks: Record<string, Mark>;
  colleagueConversations?: ColleagueConversation[];
  lastSaved: Record<string, string>;      // teacherId -> time
  rooms?: Record<string, string>;         // "teacherId|date" -> room set by the office
  notes: Note[];
  emails: (EmailLogRow & { /** Set when a parent started the thread. */ startedBy?: "teacher" | "parent"; localOnly?: boolean; registerScope?: "pupil" | "class"; familyId?: string; invoiceId?: string; slotId: string; teacherId?: string; ts?: number; /** Pupils whose parents got it. */ pupilIds?: string[]; /** Families that have opened it. */ readBy?: string[]; msgs?: MsgItem[] })[];
  absences: AbsenceReport[];
  cancelled: Record<string, { reason: string; at: string; email?: boolean; label?: string }>;   // "teacherId@date" (whole day), "...|L|<lesson id>", "...|C|<class>"
  audit: AuditEntry[];
  invites: (Invite & { createdMs: number })[];
  notices?: (Notice & { teacherId: string })[];
  profiles: Record<string, { phone?: string; hash?: string; prefs?: { absenceEmail: boolean; inApp: boolean } }>;   // phone and changed password, keyed by email
  logins?: Record<string, string>;
  families?: Record<string, string[]>;   // children linked to a staff member who is also a parent, keyed by user id
  roles?: Record<string, { held: HeldRole[]; hod: string }>;   // staff roles changed on the People page, keyed by user id
  reportStage?: ReportStage;
  reports?: { key: string; teacherId: string; text: string; at: string }[];
  reportReads?: string[];
  reportEmailed?: string[];   // report keys whose family email has already been queued, so republishing never queues a second one
  accounts: { email: string; hash: string; session: Session }[];   // accounts made by accepting an invite (password kept only as a digest)
}

// Demo logins. Passwords here are fake and exist only so the sign-in form behaves like the real one.
export const DEMO_ACCOUNTS: { email: string; password: string; session: Session }[] = OVERRIDE?.accounts ?? legacyAccounts;

const roomText = (r: { room: string; roomKind: string }) => (r.roomKind === "usual" ? `${r.room} (expected)` : r.room);
const ALT_NOTES = ["Worked on dynamics in the new piece.", "Left hand steady; slow practice on bars 5-8.", "Good listening on the rhythm game.", "Started the next book; read the first page well.", "Pedal introduced, short exercise to repeat.", "", "Played from memory for the first time."];
const HISTORY = CLEAN ? [] : [
  { date: "5th Dec", status: "present" as Status, note: "C major scale hands together; new piece bars 9-12." },
  { date: "28th Nov", status: "present" as Status, note: "Blue book reminder." },
  { date: "21st Nov", status: "absent" as Status, note: "" },
  { date: "14th Nov", status: "late" as Status, note: "Arrived 09:20; caught up well." },
  { date: "7th Nov", status: "present" as Status, note: "Sight reading exercise 4." },
  { date: "24th Oct", status: "present" as Status, note: "Half term practice plan agreed." },
];
// Fictional past marks for the demo child, so the register has a full autumn term. Today's mark comes from the live register.
const PAST: [string, Status, string][] = CLEAN ? [["2026-11-14", "present", "Practised the opening phrase."], ["2026-11-21", "late", "Worked on even notes."], ["2026-12-05", "present", "Played the first section from memory."]] : [
  ["2026-09-05", "present", "First lesson of term. Set up the practice routine."], ["2026-09-12", "present", ""], ["2026-09-19", "present", "Started the C major scale."],
  ["2026-09-26", "late", "Arrived 09:15; we started with scales."], ["2026-10-03", "cancelled", "No lessons this week."], ["2026-10-10", "present", "Good progress on sight reading."],
  ["2026-10-17", "absent", ""], ["2026-10-24", "present", "Half term practice plan agreed."], ["2026-10-31", "cancelled", "No lessons this week (half term)."],
  ["2026-11-07", "cancelled", "No lessons this week."], ["2026-11-14", "late", "Arrived 09:20; caught up well."], ["2026-11-21", "absent", ""],
  ["2026-11-28", "present", "Blue book reminder."], ["2026-12-05", "present", "C major scale hands together; new piece bars 9-12."],
];
const TERMS = CLEAN ? [
  { id:"fiction-autumn", label:"Autumn 2026", from:"2026-11-14", to:"2026-12-19" },
  { id:"fiction-spring", label:"Spring 2027", from:"2027-01-11", to:"2027-01-31" },
] : [
  { id: "aut26", label: "Autumn 2026", from: "2026-09-05", to: "2026-12-12" },
  { id: "spr27", label: "Spring 2027", from: "2027-01-09", to: "2027-03-20" },
  { id: "sum27", label: "Summer 2027", from: "2027-04-10", to: "2027-07-17" },
];
// Rooms are set by the office per teacher per date from the weekly room finder. Invented rooms, demo only.
// A date with no entry shows "Room TBC". A future week is never shown with a room.
const ROOM_SET: Record<string, string> = CLEAN ? {} : OVERRIDE ? OVERRIDE.rooms ?? {} : legacyRoom;
const SEED_SHARED = CLEAN ? [] : [
  { id: "seed-n2", when: "5th December", iso: "2026-12-05", teacher: "Dara Fallowmere", text: "Good work on the C major scale hands together. Practise bars 9-12 of the new piece slowly, separate hands." },
  { id: "seed-n1", when: "28th November", iso: "2026-11-28", teacher: "Dara Fallowmere", text: "First lesson back after half term. Remember to bring the blue book next week." },
];
/** Demo only: the portal child also sings in this class, so class notes reach the demo family. */
const DEMO_PORTAL_CLASS = CLEAN ? "Ensemble" : OVERRIDE ? "Kindergarten Group 1" : legacyGroup;
const monthName = (iso: string) => fmtDate(iso, { month: "long" });
const classLabel = (g: string) => g.replace(/ \(.*\)$/, "");
const FUTURE = CLEAN ? stagingDays.filter(d => d > config.demoDate).map(longDate) : ["Saturday 19th December", "Saturday 9th January", "Saturday 16th January"];
// Saturdays the teacher can step to in the demo: two past, today, three future (nothing on 26 Dec).
const DATES = CLEAN ? stagingDays : ["2026-11-07", "2026-11-28", "2026-12-05", "2026-12-12", "2026-12-19", "2027-01-09", "2027-01-16"];
const whenOf = (d: string): "past" | "today" | "future" => (d < config.demoDate ? "past" : d > config.demoDate ? "future" : "today");
// Departments use one example lead per group. Viola counts under Violin, Bass under Cello.
// Heads are shown by first name only. The demo holds no instrument per lesson, so individual lessons take the teacher's instrument from this
// table (sample Piano lead and sample Piano teacher). Real data: lesson_slots.instrument_id -> instruments (migration 0002) mapped to a department.
export const DEPARTMENTS: { name: string; head: string }[] = CLEAN ? [
  { name: "Piano", head: "Nell" }, { name: "Flute", head: "Idris" }, { name: "Violin/Viola", head: "Cleo" },
  { name: "Cello/Bass", head: "Mara" }, { name: "Guitar", head: "Finn" }, { name: "Kindergarten", head: "Aster" },
] : [
  { name: "Piano", head: "Dara" }, { name: "Flute", head: "Soren" }, { name: "Violin/Viola", head: "Niko" },
  { name: "Cello/Bass", head: "Talia" }, { name: "Guitar", head: "Evren" }, { name: "Kindergarten", head: "Mila" },
];
const TEACHER_INSTRUMENT: Record<string, string> = CLEAN ? { "t-maple": "Piano", "t-oak": "Flute", "t-elm": "Violin/Viola" } : { "t-demo-cedar": "Piano", "t-demo-chestnut": "Piano", "t-demo-beech": "Violin/Viola", "t-demo-elm": "Cello/Bass", "t-demo-hazel": "Guitar" };
const lessonName = (sl: Slot) => sl.kind === "group" ? (sl.group ?? "Group class").replace(/ \(shared with.*\)$/, "") : sl.instrument ?? sl.department ?? TEACHER_INSTRUMENT[sl.teacherId] ?? "Piano";
const deptOf = (sl: Slot) => sl.kind === "group" ? (/^kindergarten/i.test(sl.group ?? "") ? "Kindergarten" : "Group classes") : sl.department ?? TEACHER_INSTRUMENT[sl.teacherId] ?? "Instrument not set";
const daysAgo = (d: string) => Math.round((Date.parse(config.demoDate) - Date.parse(d)) / 86400000);
/** Teachers can edit registers for today and the last 4 weeks. Older is office only. */
const editableDate = (d: string) => whenOf(d) === "today" || (whenOf(d) === "past" && daysAgo(d) <= 28);
const shortDate = (iso: string) => fmtDate(iso, { month: "short" });

/** Category for the Activity filter. Order matters: the first match wins. */
export function auditCat(what: string): AuditCat {
  if (/^saved a (?:message|reply) for [\s\S]*\(saved on this device, not delivered\)$/.test(what)) return "Emails";
  if (/(replied to|started a message to|sent a message to) /.test(what) && /\(email queued\)$/.test(what)) return "Emails";
  if (/end of year report/i.test(what)) return "Reports";
  if (/invite/i.test(what)) return "Invites";
  if (/absen/i.test(what)) return "Absences";
  if (/cancelled/i.test(what)) return "Cancellations";
  if (/\bnote\b/i.test(what)) return "Notes";
  if (/changed roles|^added (?:pupil|teacher) /i.test(what)) return "Accounts";
  if (/set rooms/i.test(what)) return "Rooms";
  if (/extra lesson|^changed a recurring lesson/i.test(what)) return "Lessons";
  if (/saved an email/i.test(what)) return "Emails";
  if (/password|profile|notification|the email for/i.test(what)) return "Accounts";
  return "Registers";
}

function seed(): State {
  const d = config.demoDate;
  if (OVERRIDE) return { teachers: OVERRIDE!.teachers, slots: OVERRIDE!.slots, marks: { ...(OVERRIDE.marks ?? {}) }, lastSaved: {}, notes: [], emails: (OVERRIDE.emails ?? []).map((e) => ({ ...e, msgs: (e.msgs ?? []).map((m) => ({ ...m })), readBy: [...(e.readBy ?? [])] })), absences: [], cancelled: {}, audit: (OVERRIDE.audit ?? []).map((a) => ({ ...a })), invites: (OVERRIDE.invites ?? []).map((i) => ({ ...i, token: i.id, expires: "7 days", createdMs: Date.now() - i.daysAgo * 86400000 })), accounts: [], profiles: {}, logins: { ...(OVERRIDE.logins ?? {}) }, reportStage: OVERRIDE.reportStage, reports: (OVERRIDE.reports ?? []).map((r) => ({ ...r })) };
  return legacySeed(d);
}

async function digest(s: string): Promise<string> {
  try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cms-demo:" + s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
  catch { let h = 5381; for (const c of "cms-demo:" + s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return "x" + h; }
}
const INVITE_DAYS = 7;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class MockStore implements RegisterStore {
  private s: State;
  private listeners = new Set<() => void>();
  private chan: BroadcastChannel | null = null;

  constructor(private kind: "staff" | "parents", private sampleBilling = false, private key = KEY, private sampleMessages = false, private localPeople = false) {
    this.s = this.load();
    try {
      this.chan = new BroadcastChannel(this.key);
      this.chan.onmessage = () => { this.s = this.load(); this.emit(); };
    } catch { /* BroadcastChannel unavailable: other tab updates on reload */ }
    window.addEventListener("storage", (e) => { if (e.key === this.key) { this.s = this.load(); this.emit(); } });
  }

  private addSampleHistory(st: State): State {
    if (!this.sampleMessages) return st;
    const { emails, colleagues } = stagingMessageHistory();
    st.emails ??= [];
    st.colleagueConversations ??= [];
    for (const row of emails) if (!st.emails.some(e => e.id === row.id)) st.emails.push(row);
    for (const row of colleagues) if (!st.colleagueConversations.some(t => t.id === row.id)) st.colleagueConversations.push(row);
    return st;
  }

  private load(): State {
    try { const raw = localStorage.getItem(this.key); if (raw) { const st = JSON.parse(raw) as State; st.cancelled ??= {}; st.audit ??= []; st.invites ??= []; st.accounts ??= []; st.profiles ??= {}; st.notices ??= []; st.reports ??= []; st.absences = (st.absences ?? []).map((a) => ({ ...a, date: ordDateText(a.date) })); st.teachers = Array.isArray(st.teachers) ? st.teachers : []; for (const t of seed().teachers) if (!st.teachers.some((x) => x.id === t.id)) st.teachers.push(t); return this.addSampleHistory(st); } } catch { /* fall through */ }
    return this.addSampleHistory(seed());
  }
  private save(strict = false) {
    requireTourWritable();
    try { localStorage.setItem(this.key, JSON.stringify(this.s)); } catch { if (strict) throw new Error("This browser could not save the record."); }
    this.chan?.postMessage("changed");
    this.emit();
  }
  private emit() { this.listeners.forEach((f) => f()); }
  subscribe(cb: () => void) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  reset() { requireTourWritable(); localStorage.removeItem(this.key); this.s = this.addSampleHistory(seed()); this.save(); }

  // ---- auth (fake) ----
  private sessKey() { return `${this.key}-session-${this.kind}`; }
  /** Test site only: the people you could sign in as on this app, and a no-password switch. */
  demoAccounts() {
    const parent = this.kind === "parents";
    const all = [...DEMO_ACCOUNTS, ...this.s.accounts, ...this.localTeacherIdentities()];
    const seen = new Set<string>();
    return all.filter((a) => { const isP = a.session.role === "parent"; if (isP) return parent; if (!parent) return true; return this.isStaffParent(a.session.userId) && !seen.has(a.session.userId) && (seen.add(a.session.userId), true); }).map((a) => {
      const staff = a.session.role !== "parent"; const r = staff ? this.rolesOf(a.session.userId, a.session.role) : null; const hod = r && HOD_DEPARTMENTS.find((d) => d.key === r.hod)?.title;
      return { email: a.email, name: a.session.name, role: staff && parent ? "parent" : a.session.role, label: r ? r.held.map((x) => HELD_ROLE_LABEL[x]).join(", ") + (hod ? ` \u00b7 ${hod}` : "") : undefined };
    });
  }
  private famOf(userId: string): string[] | undefined { return this.s.families?.[userId] ?? OVERRIDE?.families?.[userId]; }
  private staffAcct(userId: string) { return [...DEMO_ACCOUNTS, ...this.s.accounts].find((a) => a.session.userId === userId && a.session.role !== "parent"); }
  /** A staff member who holds the Parent role and has at least one child linked. */
  private isStaffParent(userId: string): boolean { const a = this.staffAcct(userId); return !!a && this.rolesOf(userId, a.session.role).held.includes("parent") && !!this.famOf(userId)?.length; }
  /** The parent-site session for a staff member who is also a parent: same person, same email. */
  private parentSessionOf(a: { session: Session }): Session { const n = a.session.name; return { userId: a.session.userId, role: "parent", name: n, email: a.session.email, firstName: n.trim().split(/\s+/)[0] }; }
  demoSwitch(email: string) {
    requireTourWritable();
    const a = [...DEMO_ACCOUNTS, ...this.s.accounts, ...this.localTeacherIdentities()].find((x) => x.email === email && ((x.session.role === "parent") === (this.kind === "parents") || (this.kind === "parents" && this.isStaffParent(x.session.userId))));
    if (a) localStorage.setItem(this.sessKey(), JSON.stringify(this.kind === "parents" && a.session.role !== "parent" ? this.parentSessionOf(a) : a.session));
  }
  async signIn(email: string, password: string) {
    requireTourWritable();
    const em = email.trim().toLowerCase();
    let a: { session: Session } | undefined = DEMO_ACCOUNTS.find((x) => x.email === em && x.password === password);   // the test logins always keep their "demo" password
    if (!a) { const h = await digest(password); a = this.s.accounts.find((x) => x.email === em && x.hash === h) ?? DEMO_ACCOUNTS.find((x) => x.email === em && this.s.profiles[em]?.hash === h); }
    const wantsParent = this.kind === "parents";
    if (!a) return null;
    let sess: Session = a.session;
    if ((a.session.role === "parent") !== wantsParent) {
      if (!(wantsParent && this.isStaffParent(a.session.userId))) return null;   // one login: a staff member who is also a parent signs in here as a parent
      sess = this.parentSessionOf(a);
    }
    requireTourWritable();
    localStorage.setItem(this.sessKey(), JSON.stringify(sess));
    (this.s.logins ??= {})[sess.email] = `${shortDate(realToday())} ${clock()}`; this.save();
    return sess;
  }
  session(): Session | null {
    let x: Session | null = null;
    try { x = JSON.parse(localStorage.getItem(this.sessKey()) ?? "null"); } catch { return null; }
    const sa = x ? this.staffAcct(x.userId) : undefined;
    if (x && sa) { const r = this.rolesOf(x.userId, sa.session.role); x.held = r.held; x.hodTitle = HOD_DEPARTMENTS.find((d) => d.key === r.hod)?.title; }
    return x;
  }
  /** Roles a person holds. The standard example teacher is a teacher and a director and heads Piano; the office login is Office. */
  private rolesOf(userId: string, role: Role): { held: HeldRole[]; hod: string } {
    const saved = this.s.roles?.[userId]; if (saved) return saved;
    if (CLEAN && userId === "t-maple") return { held: ["teacher"], hod: "Piano" };
    if (!CLEAN && userId === "t-demo-cedar") return { held: ["teacher", "director"], hod: "Piano" };
    if (!CLEAN && userId === "t-demo-willow") return { held: ["teacher", "director", "office"], hod: "" };
    return { held: [role === "office" ? "office" : "teacher", ...(OVERRIDE?.families?.[userId]?.length ? ["parent" as const] : [])], hod: "" };
  }
  /** The views you can work in, from the roles you hold. */
  views(): Role[] {
    const s = this.session(); if (!s?.held) return [];
    const h = s.held, v: Role[] = [];
    if (h.includes("teacher") || h.includes("assistant")) v.push("teacher");
    if (h.includes("director") || h.includes("office")) v.push("office");
    if (h.includes("parent") && this.famOf(s.userId)?.length) v.push("parent");
    return v;
  }
  /** Changes the view. The parent view lives on the parents site and the others on the staff site, so a switch across them returns true and the page opens the other site. */
  switchView(v: Role): boolean {
    requireTourWritable();
    const s = this.session(); if (!s || !this.views().includes(v)) return false;
    const a = this.staffAcct(s.userId); if (!a) return false;
    const base = { userId: a.session.userId, name: a.session.name, email: a.session.email };
    if (v === "parent") { localStorage.setItem(`${this.key}-session-parents`, JSON.stringify(this.parentSessionOf(a))); return this.kind !== "parents"; }
    localStorage.setItem(`${this.key}-session-staff`, JSON.stringify({ ...base, role: v }));
    return this.kind !== "staff";
  }
  /** Office view: every staff member with their roles and Head of Department title. */
  async staffRoles(): Promise<StaffRoleRow[]> {
    this.need("office");
    const formerStaff = this.officeTeacherRecordsAllowed() ? stagingFormerTeachers.map(t => ({ session: {userId:t.id,role:'teacher' as const,name:t.name} })) : [];
    const people = [...DEMO_ACCOUNTS, ...this.s.accounts, ...this.localTeacherIdentities(), ...formerStaff].filter((a) => a.session.role !== "parent");
    const seen = new Set<string>();
    return people.filter((a) => (seen.has(a.session.userId) ? false : (seen.add(a.session.userId), true)))
      .map((a) => { const r = this.rolesOf(a.session.userId, a.session.role); return { id: a.session.userId, name: a.session.name, localDepartment: this.s.teachers.find(t => t.id === a.session.userId)?.localDepartment, held: [...r.held], hod: r.hod, children: [...(this.famOf(a.session.userId) ?? [])] }; });
  }
  /** Guest-only records. Local teachers can be viewed in the same browser, but never sign in. */
  private localTeacherIdentities() {
    return this.localPeople ? this.s.teachers.filter(t => t.localDepartment).map(t => {
      const email = `${t.id}@example.test`;
      return { email, session: { userId: t.id, role: "teacher" as const, name: t.name, email } };
    }) : [];
  }
  async localPeopleDirectory() {
    this.need("office");
    if (!this.localPeople) throw new Error("Adding records is not available here.");
    return {
      teachers: this.s.teachers.map(({id, name, localDepartment}) => ({id, name, localDepartment})).sort((a,b) => a.name.localeCompare(b.name)),
      pupils: (await this.invitePupils()).map(p => ({ ...p, teacher: this.s.teachers.find(t => t.id === this.s.localPupils?.find(x => x.id === p.id)?.teacherId)?.name ?? "" })),
    };
  }
  addLocalPerson(input: { kind: "teacher"; name: string; department: string; room: string } | { kind: "pupil"; name: string; teacherId: string }) {
    requireTourWritable();
    const me = this.need("office");
    if (!this.localPeople) throw new Error("Adding records is not available here.");
    const name = input.name.trim().replace(/\s+/g, " ");
    if (!/^[\p{L}\p{M} .’'-]{2,80}$/u.test(name) || !/\p{L}/u.test(name)) throw new Error("Enter a name using letters.");
    this.s = this.load();
    const before = structuredClone(this.s);
    const id = `local-${input.kind}-${crypto.randomUUID()}`;
    if (input.kind === "teacher") {
      const department = LOCAL_TEACHER_DEPARTMENTS.find(d => d === input.department);
      if (!department) throw new Error("Choose a department.");
      const room = input.room.trim();
      if (room && (!/^[\p{L}\p{M}\d .’'-]{1,60}$/u.test(room))) throw new Error("Enter a room name using letters or numbers.");
      this.s.teachers = [...this.s.teachers, { id, name, room, localDepartment: department }];
    } else {
      if (!this.s.teachers.some(t => t.id === input.teacherId)) throw new Error("Choose a teacher.");
      this.s.localPupils = [...(this.s.localPupils ?? []), {id, name, teacherId: input.teacherId}];
    }
    this.logChange(me.name, `added ${input.kind} ${name}`);
    try { this.save(true); } catch (error) { this.s = before; throw error; }
    return { id, name };
  }
  async setStaffRoles(id: string, held: HeldRole[], hod: string, children: string[] = []): Promise<{ ok: true } | { ok: false; error: string }> {
    requireTourWritable();
    const me = this.need("office");
    const rows = await this.staffRoles(); const row = rows.find((r) => r.id === id);
    if (!row) return { ok: false, error: "That person was not found." };
    const next = HELD_ROLES.filter((r) => held.includes(r));
    if (!next.length) return { ok: false, error: "Pick at least one role." };
    if (!next.some((x) => x !== "parent")) return { ok: false, error: "Pick a staff role too. A parent-only login is made from an invite." };
    const known = new Set((await this.invitePupils()).map((p) => p.id)); const kids = children.filter((c) => known.has(c));
    if (next.includes("parent") && !kids.length) return { ok: false, error: "Pick which pupils they are a parent of." };
    if (hod && !HOD_DEPARTMENTS.some((d) => d.key === hod)) return { ok: false, error: "That department was not found." };
    const back = (r: StaffRoleRow) => (r.id === id ? next : r.held).some((x) => x === "office" || x === "director");
    if (!rows.some(back)) return { ok: false, error: "Someone must keep Office or Director." };
    const nameOf = new Map((await this.invitePupils()).map((p) => [p.id, p.name]));
    requireTourWritable();
    const roles = (this.s.roles ??= {});
    const prev = hod ? rows.find((r) => r.hod === hod && r.id !== id) : undefined;
    if (prev) roles[prev.id] = { held: [...prev.held], hod: "" };
    roles[id] = { held: next, hod };
    const prevKids = this.famOf(id) ?? [];
    if (next.includes("parent")) (this.s.families ??= {})[id] = kids; else if (prevKids.length) (this.s.families ??= {})[id] = [];
    const title = HOD_DEPARTMENTS.find((d) => d.key === hod)?.title;
    this.logChange(me.name, `changed roles for ${row.name} to ${next.map((r) => HELD_ROLE_LABEL[r]).join(", ")}${title ? `, ${title}` : ""}${prev ? ` (${prev.name} no longer ${HOD_DEPARTMENTS.find((d) => d.key === hod)!.title})` : ""}${next.includes("parent") ? `, parent of ${kids.map((k) => nameOf.get(k) ?? "a pupil").join(", ")}` : ""}`);
    this.save();
    return { ok: true };
  }
  signOut() {
    requireTourWritable();
    const me = this.session(); localStorage.removeItem(this.sessKey());
    if (!me) return;
    for (const k of [`${this.key}-session-staff`, `${this.key}-session-parents`]) try { if (JSON.parse(localStorage.getItem(k) ?? "null")?.userId === me.userId) localStorage.removeItem(k); } catch { localStorage.removeItem(k); }   // one login: signing out leaves both sites
  }
  private need(role: Role): Session {
    const s = this.session();
    if (!s || s.role !== role) throw new Error("Not signed in as " + role);
    return s;
  }

  // ---- teacher ----
  // The weekly timetable repeats: other dates are derived from the demo Saturday ("<id>@<date>"). Lessons added on a date are kept on that date only.
  private derive(b: Slot, date: string): Slot { return { ...b, id: date === b.date ? b.id : `${b.id}@${date}`, date }; }
  private findSlot(id: string): Slot | undefined {
    const direct = this.s.slots.find((x) => x.id === id);
    if (this.s.timetableChanges?.[id]) return this.effectiveSlot(this.s.timetableChanges[id].slot);
    if (direct) return direct;
    const [base, date] = id.split("@");
    const b = date ? this.s.slots.find((x) => x.id === base) : undefined;
    return b ? this.derive(b, date) : undefined;
  }
  private lesDates(teacherId?: string) {
    return [...new Set([...DATES, ...Object.values(this.s.timetableChanges ?? {}).filter(x => !teacherId || x.slot.teacherId === teacherId).map(x => x.date)])].sort();
  }
  private effectiveSlot(slot: Slot): Slot {
    const change = this.s.timetableChanges?.[slot.id];
    return change ? { ...slot, date: change.date, time: change.time, instrument: change.instrument } : slot;
  }
  private mySlots(teacherId: string, date = config.demoDate) {
    const standard = DATES.includes(date) ? (date === config.demoDate ? [] : this.s.slots.filter(x => x.teacherId === teacherId && x.date === config.demoDate && !x.id.startsWith("add-")).map(x => this.derive(x, date))) : [];
    const native = this.s.slots.filter(x => x.teacherId === teacherId && x.date === date && !(date !== config.demoDate && x.kind === "instrument" && !x.id.startsWith("add-") && standard.some(sl => sl.kind === "instrument" && sl.pupilId === x.pupilId && sl.time === x.time && !!this.s.timetableChanges?.[sl.id])));
    const included = [...standard, ...native].map(x => this.effectiveSlot(x)).filter(x => x.date === date);
    const ids = new Set(included.map(x => x.id));
    for (const change of Object.values(this.s.timetableChanges ?? {})) if (change.slot.teacherId === teacherId && change.date === date && !ids.has(change.slot.id)) included.push(this.effectiveSlot(change.slot));
    return included;
  }
  termLessonOptions() {
    const me = this.need("teacher");
    if (!this.localPeople) throw new Error("Recurring lesson changes are not available here.");
    return {
      patterns: this.mySlots(me.userId).filter(x => x.kind === "instrument" && x.pupilId && !x.id.startsWith("add-")).map(x => ({id:x.id, pupil:x.title, instrument:lessonName(x), time:x.time, date:x.date})),
      terms: TERMS.map(t => ({ ...t, dates: DATES.filter(d => d > config.demoDate && d >= t.from && d <= t.to) })).filter(t => t.dates.length)
    };
  }
  private planTermLesson(input: TermLessonChange) {
    const me = this.need("teacher"), options = this.termLessonOptions();
    const pattern = options.patterns.find(x => x.id === input.slotId);
    if (!pattern) throw new Error("Choose one of your own individual lessons.");
    const base = this.s.slots.find(x => x.id === pattern.id)!;
    const term = options.terms.find(t => t.id === input.termId && t.dates.some(date => termWeekStart(date) === input.from));
    if (!term) throw new Error("Choose when the change should start.");
    const instrument = LOCAL_TEACHER_DEPARTMENTS.find(d => d === input.instrument && d !== "Kindergarten");
    if (!instrument || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.end) || input.start >= input.end || !Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) throw new Error("Choose an instrument and a valid day and time.");
    const time = `${input.start} - ${input.end}`;
    const proposed: PlannedOccurrence[] = [], kept: string[] = [];
    let unchanged = 0;
    for (const day of term.dates.filter(d => termWeekStart(d) >= input.from)) {
      const source = this.derive(base, day), previous = this.effectiveSlot(source);
      const dt = new Date(day + "T12:00:00Z");
      const mondayOffset = (dt.getUTCDay() + 6) % 7;
      dt.setUTCDate(dt.getUTCDate() - mondayOffset + (input.weekday + 6) % 7);
      const date = dt.toISOString().slice(0, 10);
      const native = this.s.slots.find(x => x.date === day && x.kind === "instrument" && x.teacherId === me.userId && x.pupilId === source.pupilId && x.time === source.time && !x.id.startsWith("add-"));
      const nativeProtected = native && (this.s.marks[native.id] || this.s.notes.some(n => n.slotId === native.id) || this.cx(me.userId,day,native));
      const protectedSlot = nativeProtected || previous.date <= config.demoDate || date <= config.demoDate || date < input.from || date < term.from || date > term.to || this.s.marks[previous.id] || this.s.notes.some(n => n.slotId === previous.id) || this.cx(me.userId, previous.date, previous) || this.s.absences.some(a => a.pupilId === previous.pupilId && a.date === longDate(previous.date));
      if (protectedSlot) { kept.push(previous.date); continue; }
      if (date === previous.date && time === previous.time && instrument === lessonName(previous)) { unchanged++; continue; }
      const overlap = (other: Slot) => { const [start,end] = other.time.split(" - "); return other.id !== source.id && other.id !== native?.id && input.start < end && start < input.end && !this.cx(other.teacherId, date, other); };
      const taken = this.mySlots(me.userId,date).some(overlap) || this.s.teachers.some(t => t.id !== me.userId && this.mySlots(t.id,date).some(x => x.pupilId === source.pupilId && overlap(x)));
      if (taken || this.cx(me.userId,date)) throw new Error(`The new time conflicts with another lesson or cancellation on ${longDate(date)}.`);
      proposed.push({slot:source,date,time,instrument});
    }
    if (!proposed.length) throw new Error(unchanged ? "Those dates already have this lesson time." : "There are no eligible future lessons to change.");
    return { proposed, kept, unchanged, term:term.label, pupil:base.title, me };
  }
  previewTermLesson(input: TermLessonChange) {
    const x = this.planTermLesson(input);
    return { pupil:x.pupil, term:x.term, kept:x.kept, unchanged:x.unchanged, changes:x.proposed.map(p => { const old = this.effectiveSlot(p.slot); return {from:old.date, oldTime:old.time, oldInstrument:lessonName(old), to:p.date, time:p.time, instrument:p.instrument}; }) };
  }
  saveTermLesson(input: TermLessonChange, reviewed?: ReturnType<MockStore["previewTermLesson"]>) {
    requireTourWritable();
    this.s = this.load();
    if (reviewed && JSON.stringify(this.previewTermLesson(input)) !== JSON.stringify(reviewed)) throw new Error("The timetable changed. Review the lesson dates again before saving.");
    const x = this.planTermLesson(input), before = structuredClone(this.s);
    const changes = { ...this.s.timetableChanges };
    for (const p of x.proposed) changes[p.slot.id] = p;
    this.s.timetableChanges = changes;
    const n = x.proposed.length;
    this.logChange(x.me.name, `changed a recurring lesson from ${shortDate(input.from)} (${n} ${n === 1 ? "date" : "dates"} changed, ${x.kept.length} kept)`);
    try { this.save(true); } catch (error) { this.s = before; throw error; }
    return n;
  }
  private ownPupils(tid: string) {
    const seen = new Map<string, string>();
    for (const x of this.s.slots) if (x.teacherId === tid && x.date === config.demoDate && !x.id.startsWith("add-") && x.pupilId && !seen.has(x.pupilId)) seen.set(x.pupilId, x.title);
    for (const p of this.s.localPupils ?? []) if (p.teacherId === tid) seen.set(p.id, p.name);
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }
  private ck(teacherId: string, date: string) { return date === config.demoDate ? teacherId : `${teacherId}@${date}`; }
  /** Signed-out password reset request, recorded for the office. */
  logResetRequest(email: string) { requireTourWritable(); this.logChange(email, "asked for a password reset link (email queued)"); this.save(); }
  private logChange(who: string, what: string) {
    const role = who.endsWith("(parent)") ? "parent" : (this.session()?.role ?? "");
    this.s.audit.push({ at: `${shortDate(realToday())} ${clock()}`, who, what, ts: Date.now(), cat: auditCat(what), role });
  }
  private cx(tid: string, date: string, sl?: Slot) {
    return this.s.cancelled[`${tid}@${date}`] ?? (sl ? this.s.cancelled[`${tid}@${date}|L|${sl.id.split("@")[0]}`] ?? (sl.group ? this.s.cancelled[`${tid}@${date}|C|${sl.group}`] : undefined) : undefined) ?? null;
  }
  private acting: string | null = null;
  /** The office can open any teacher register (past dates, any age) and edit it; every office edit is logged. */
  openAsOffice(teacherId: string | null) { if (teacherId) this.need("office"); this.acting = teacherId; }
  private actor(): Session & { office: boolean } {
    const s = this.session();
    if (s?.role === "teacher") return { ...s, office: false };
    if (s?.role === "office" && this.acting) return { ...s, userId: this.acting, name: /office/i.test(s.name) ? s.name : `${s.name} (office)`, office: true };
    throw new Error("Not signed in as teacher");
  }
  private guardMark(me: Session & { office?: boolean }, date: string, sl?: Slot) {
    if (me.office) { if (whenOf(date) === "future") throw new Error("Registers open on the day"); return; }
    if (whenOf(date) === "past" && !editableDate(date)) throw new Error("Older than 4 weeks: ask the office to change it");
    if (this.cx(me.userId, date, sl)) throw new Error("This lesson is cancelled");
    if (whenOf(date) === "future") throw new Error("Registers open on the day");
  }

  async teacherDay(date = config.demoDate): Promise<TeacherDay> {
    const me = this.actor();
    const days = this.lesDates(me.userId);
    if (!days.includes(date)) date = config.demoDate;
    const t = this.s.teachers.find((x) => x.id === me.userId)!;
    const dates: DateChip[] = days.map((iso) => ({ iso, label: shortDate(iso), when: whenOf(iso), cancelled: !!this.s.cancelled[`${t.id}@${iso}`], old: !me.office && whenOf(iso) === "past" && !editableDate(iso), incomplete: whenOf(iso) === "past" && this.mySlots(t.id, iso).some((sl) => !this.cx(t.id, iso, sl) && !this.s.marks[sl.id]) }));
    const slots: SlotView[] = this.mySlots(t.id, date).map((sl) => {
      const m = this.s.marks[sl.id];
      return {
        slotId: sl.id, time: sl.time, title: sl.title, kind: sl.kind, pupilId: sl.pupilId, group: sl.group,
        status: m?.status ?? null,
        hasNote: this.s.notes.some((n) => n.slotId === sl.id && !n.group),
        note: (() => { const n = this.s.notes.find((x) => x.slotId === sl.id && !x.group); return n ? { id: n.id, text: n.text, shared: n.shared } : undefined; })(),
        emailed: this.s.emails.some((e) => e.slotId === sl.id),
        ...(this.guestLocalMessages ? {
          messageSaved: this.s.emails.some(e => e.slotId === sl.id && (e.registerScope === "pupil" || (!e.registerScope && (sl.kind !== "group" || !e.to.endsWith(" families)"))))),
          classMessageSaved: this.s.emails.some(e => e.slotId === sl.id && (e.registerScope === "class" || (!e.registerScope && sl.kind === "group" && e.to.endsWith(" families)")))),
        } : {}),
        cancelled: !!this.cx(t.id, date, sl),
      };
    });
    const mine = new Set(slots.map((x) => x.pupilId).filter(Boolean));
    const hod = this.rolesOf(t.id, "teacher").hod;
    const roleLine = (hod ? HOD_DEPARTMENTS.find((d) => d.key === hod)?.title : "") || t.localDepartment || TEACHER_INSTRUMENT[t.id] || "";
    return {
      date, when: whenOf(date), dates, cancelled: this.s.cancelled[`${t.id}@${date}`] ?? null,
      ...(roleLine ? { roleLine } : {}),
      canEdit: me.office ? whenOf(date) !== "future" : editableDate(date),
      groupNames: [...new Set(this.mySlots(t.id, config.demoDate).filter((x) => x.kind === "group").map((x) => x.group!))],
      pupils: this.ownPupils(t.id),
      classNotes: Object.fromEntries(this.s.notes.filter((n) => n.teacherId === t.id && n.group && (n.iso ?? config.demoDate) === date).map((n) => [n.group!, { id: n.id, text: n.text, shared: n.shared }])),
      partCancels: Object.entries(this.s.cancelled).filter(([k]) => k.startsWith(`${t.id}@${date}|`)).map(([k, v]) => {
        const classPrefix = `${t.id}@${date}|C|`;
        return { key: k, label: k.startsWith(classPrefix) ? `class ${k.slice(classPrefix.length)}` : v.label ?? "", reason: v.reason, email: !!v.email };
      }),
      teacherName: t.name, room: roomText(this.dayRoom(t.id, date, this.mySlots(t.id, date))),
      left: slots.filter((x) => !x.status).length, lastSaved: this.s.lastSaved[t.id] ?? null, slots,
      absenceAlerts: this.s.absences.filter((a) => mine.has(a.pupilId) && a.date === longDate(date)),
    };
  }
  async teacherAbsences() {
    const me = this.need("teacher");
    const mine = new Set(this.ownPupils(me.userId).map((p) => p.id));
    return this.s.absences.filter((a) => mine.has(a.pupilId)).map((a) => ({ pupilName: a.pupilName, date: a.date, dateIso: DATES.find((d) => longDate(d) === a.date) ?? "", reason: a.reason }))
      .filter((a) => a.dateIso && whenOf(a.dateIso) !== "past").sort((x, y) => x.dateIso.localeCompare(y.dateIso) || x.pupilName.localeCompare(y.pupilName));
  }
  /** This teacher's own full timetable: the weekly pattern plus every lesson date with room, cancellations and term breaks. */
  async teacherTimetable(): Promise<TeacherTimetable> {
    const me = this.need("teacher");
    const t = this.s.teachers.find((x) => x.id === me.userId)!;
    const byTime = (a: Slot, b: Slot) => a.time.localeCompare(b.time);
    const weekly: { time: string; title: string; kind: Slot["kind"]; group?: string; pupils?: number }[] = [];
    for (const x of this.mySlots(t.id, config.demoDate).filter((y) => !y.id.startsWith("add-")).sort(byTime)) {
      const title = x.kind === "group" ? (x.group ?? x.title) : x.title;
      const same = x.kind === "group" ? weekly.find((w) => w.kind === "group" && w.title === title && w.time === x.time) : undefined;
      if (same) same.pupils = (same.pupils ?? 1) + 1; else weekly.push({ time: x.time, title, kind: x.kind, group: x.group, pupils: x.kind === "group" ? 1 : undefined });
    }
    const nextSat = (iso: string, n: number) => new Date(new Date(iso + "T12:00:00Z").getTime() + n * 7 * 86400000).toISOString().slice(0, 10);
    const days = this.lesDates(t.id);
    const dates: TeacherTimetableDate[] = days.map((iso, i) => {
      const all = this.mySlots(t.id, iso).sort(byTime);
      const whole = this.s.cancelled[`${t.id}@${iso}`];
      const live = whole ? [] : all.filter((x) => !this.cx(t.id, iso, x));
      const part = !whole && live.length < all.length;
      const starts = live.map((x) => x.time.split(" - ")[0]).sort(), ends = live.map((x) => x.time.split(" - ")[1] ?? "").sort();
      const gaps: string[] = [];
      const next = days[i + 1];
      if (next && iso >= config.demoDate) for (let w = 1; nextSat(iso, w) < next; w++) gaps.push(shortDate(nextSat(iso, w)));
      return { iso, label: longDate(iso), when: whenOf(iso), lessons: live.length, span: live.length ? `${starts[0]} - ${ends[ends.length - 1]}` : "", ...this.dayRoom(t.id, iso, all),
        state: whole ? "cancelled" as const : part ? "part" as const : "on" as const,
        reason: whole ? whole.reason : part ? all.filter((x) => this.cx(t.id, iso, x)).map((x) => this.cx(t.id, iso, x)?.label ?? x.title).join(", ") : "",
        breakAfter: gaps.length ? gaps.join(", ") : undefined };
    });
    return { teacherName: t.name, usualRoom: this.usualRoom(t.id, config.demoDate), weekly, dates };
  }
  async setStatus(slotId: string, status: Status) {
    requireTourWritable();
    const me = this.actor();
    const sl = this.findSlot(slotId);
    if (!sl || sl.teacherId !== me.userId) throw new Error("Not your lesson");
    this.guardMark(me, sl.date, sl);
    const was = this.s.marks[slotId]?.status;
    if (whenOf(sl.date) === "past" || me.office) this.logChange(me.name, `changed ${sl.title} on ${shortDate(sl.date)} from ${was ? statusInfo(was).label : "not marked"} to ${statusInfo(status).label}`);
    this.s.marks[slotId] = { status, at: clock() };
    this.s.lastSaved[me.userId] = clock();
    this.save();
  }
  async markAllPresent(scope: { group: string } | { all: true }, date = config.demoDate) {
    requireTourWritable();
    const me = this.actor();
    this.guardMark(me, date);
    const todo = this.mySlots(me.userId, date).filter((x) => !this.cx(me.userId, date, x) && !this.s.marks[x.id]?.status && ("all" in scope || (x.kind === "group" && x.group === scope.group)));
    for (const sl of todo) this.s.marks[sl.id] = { status: "present", at: clock() };
    if (todo.length && (whenOf(date) === "past" || me.office)) this.logChange(me.name, `${todo.length} marked present on ${shortDate(date)} ("All present")`);
    if (todo.length) { this.s.lastSaved[me.userId] = clock(); this.save(); }
    return todo.length;
  }
  async cancelDate(date: string, reason: string, opts: { scope?: CancelScope; emailParents?: boolean } = {}) {
    requireTourWritable();
    const me = this.actor();
    const scope = opts.scope ?? { kind: "day" as const };
    const r = reason.trim();
    let key = `${me.userId}@${date}`, label = "the whole day";
    if (scope.kind === "lesson") {
      const sl = this.findSlot(scope.slotId);
      if (!sl || sl.teacherId !== me.userId) throw new Error("Not your lesson");
      key += `|L|${sl.id.split("@")[0]}`; label = `${sl.title}, ${sl.time.split(" - ")[0]}`;
    } else if (scope.kind === "class") {
      if (!this.mySlots(me.userId).some((x) => x.group === scope.group)) throw new Error("Not your class");
      key += `|C|${scope.group}`; label = `class ${scope.group}`;
    }
    this.s.cancelled[key] = { reason: r, at: clock(), email: !!opts.emailParents, label };
    this.logChange(me.name, `cancelled ${label} on ${shortDate(date)}${r ? ` (${r})` : ""}${opts.emailParents ? ", and asked for the parents to be emailed (email queued)" : ""}`);
    this.save();
  }
  async restoreCancel(key: string) {
    requireTourWritable();
    const me = this.actor();
    const k = key.includes("@") ? key : `${me.userId}@${key}`;
    if (!k.startsWith(me.userId + "@") || !this.s.cancelled[k]) return;
    const what = this.s.cancelled[k].label ?? "the whole day";
    delete this.s.cancelled[k];
    this.logChange(me.name, `un-cancelled ${what} on ${shortDate(k.split("@")[1].split("|")[0])}`);
    this.save();
  }
  async restoreDate(date: string) { return this.restoreCancel(date); }
  async addLesson(l: AddLessonInput) {
    requireTourWritable();
    const me = this.need("teacher");
    const pupil = this.ownPupils(me.userId).find((x) => x.id === l.pupilId);
    if (!pupil || !/^\d\d:\d\d - \d\d:\d\d$/.test(l.time) || !this.lesDates(me.userId).includes(l.date)) throw new Error("Pick one of your own pupils and a time");
    if (whenOf(l.date) === "past" && !editableDate(l.date)) throw new Error("Older than 4 weeks: ask the office to change it");
    if (this.s.cancelled[`${me.userId}@${l.date}`]) throw new Error("This date is cancelled");
    this.s.slots.push({ id: `add-${crypto.randomUUID()}`, teacherId: me.userId, date: l.date, time: l.time, title: pupil.name, kind: "instrument", department: this.s.teachers.find(t => t.id === me.userId)?.localDepartment, pupilId: pupil.id });
    this.logChange(me.name, `added an extra lesson for ${pupil.name} on ${shortDate(l.date)}, ${l.time}`);
    this.save();
  }
  async saveNote(n: NoteInput) {
    requireTourWritable();
    const me = this.need("teacher");
    const sl = this.findSlot(n.slotId);
    const text = n.text.trim();
    if (!sl || sl.teacherId !== me.userId || !text) return;
    const cls = n.wholeClass && sl.group ? sl.group : undefined;
    const ex = this.s.notes.find((x) => cls ? x.teacherId === me.userId && x.group === cls && (x.iso ?? config.demoDate) === sl.date : x.slotId === sl.id && !x.group);
    const what = cls ? `the ${classLabel(cls)} class` : sl.title;
    if (ex) { ex.text = text; ex.shared = n.shared; ex.edited = true; this.logChange(me.name, `edited a note for ${what} (${shortDate(sl.date)}), ${n.shared ? "visible to parents" : "staff only"}`); }
    else { this.s.notes.push({ id: crypto.randomUUID(), slotId: sl.id, pupilId: cls ? "" : sl.pupilId ?? "", teacherId: me.userId, text, shared: n.shared, when: monthName(sl.date), iso: sl.date, ts: Date.now(), group: cls, title: cls ?? sl.title }); this.logChange(me.name, `added a note for ${what} (${shortDate(sl.date)}), ${n.shared ? "visible to parents" : "staff only"}`); }
    this.s.lastSaved[me.userId] = clock();
    this.save();
  }
  private noteTitle(n: Note): string { return n.group ? `${classLabel(n.group)} (class)` : n.title ?? this.s.slots.find((x) => x.id === n.slotId)?.title ?? "Pupil"; }
  async updateNote(id: string, change: { text: string; shared: boolean }) {
    requireTourWritable();
    const me = this.need("teacher");
    const n = this.s.notes.find((x) => x.id === id && x.teacherId === me.userId);
    const text = change.text.trim();
    if (!n || !text) return;
    n.text = text; n.shared = change.shared; n.edited = true;
    this.logChange(me.name, `edited a note for ${this.noteTitle(n)} (${shortDate(n.iso ?? config.demoDate)}), ${n.shared ? "visible to parents" : "staff only"}`);
    this.save();
  }
  async deleteNote(id: string) {
    requireTourWritable();
    const me = this.need("teacher");
    const n = this.s.notes.find((x) => x.id === id && x.teacherId === me.userId);
    if (!n) return;
    this.s.notes = this.s.notes.filter((x) => x.id !== id);
    this.logChange(me.name, `deleted a note for ${this.noteTitle(n)} (${shortDate(n.iso ?? config.demoDate)}), it was ${n.shared ? "visible to parents" : "staff only"}`);
    this.save();
  }
  async allNotes(): Promise<NoteItem[]> {
    const me = this.session();
    if (!me || me.role === "parent") throw new Error("Not allowed");
    return this.s.notes.filter((n) => me.role === "office" || n.teacherId === me.userId)
      .map((n) => ({ id: n.id, kind: (n.group ? "class" : "pupil") as "class" | "pupil", title: n.group ? classLabel(n.group) : n.title ?? this.s.slots.find((x) => x.id === n.slotId)?.title ?? "Pupil", teacher: this.s.teachers.find((t) => t.id === n.teacherId)?.name ?? "-", iso: n.iso ?? config.demoDate, date: n.when, text: n.text, shared: n.shared, edited: !!n.edited, ts: n.ts ?? 0 }))
      .sort((a, b) => b.iso.localeCompare(a.iso) || b.ts - a.ts).map(({ ts: _t, ...x }) => x);
  }
  // ---- end of year reports ----
  private reportYear(): number { return Number(realToday().slice(0, 4)) || new Date().getFullYear(); }
  private pupilFullName(id: string): string { return this.s.localPupils?.find(p => p.id === id)?.name ?? this.s.slots.find((x) => x.pupilId === id && x.kind === "instrument")?.title ?? this.s.slots.find((x) => x.pupilId === id)?.title ?? "Pupil"; }
  /** Every pupil and lesson or class a teacher writes a report for. One per pupil per lesson or class. */
  private reportSlots(teacherId: string): { key: string; pupilId: string; pupil: string; label: string }[] {
    const seen = new Set<string>(), out: { key: string; pupilId: string; pupil: string; label: string }[] = [];
    for (const x of this.s.slots) {
      if (x.teacherId !== teacherId || !x.pupilId || x.id.startsWith("add-")) continue;
      const lesson = x.kind === "group" ? x.group ?? "Class" : "Individual";
      const key = `${teacherId}|${x.pupilId}|${lesson}`;
      if (seen.has(key)) continue; seen.add(key);
      out.push({ key, pupilId: x.pupilId, pupil: this.pupilFullName(x.pupilId), label: x.kind === "group" ? classLabel(lesson) : "Individual lesson" });
    }
    return out.sort((a, b) => (a.label === "Individual lesson" ? 0 : 1) - (b.label === "Individual lesson" ? 0 : 1) || a.label.localeCompare(b.label) || a.pupil.localeCompare(b.pupil));
  }
  async reportsOverview(): Promise<OfficeReports> {
    this.need("office");
    const done = new Set((this.s.reports ?? []).filter((r) => r.text).map((r) => r.key));
    const teachers = this.s.teachers.map((t) => { const rs = this.reportSlots(t.id); return { name: t.display || t.name, written: rs.filter((r) => done.has(r.key)).length, total: rs.length }; }).filter((t) => t.total);
    return { stage: this.s.reportStage ?? "off", year: this.reportYear(), written: teachers.reduce((a, t) => a + t.written, 0), total: teachers.reduce((a, t) => a + t.total, 0), teachers };
  }
  async officeReportList(): Promise<OfficeReportRow[]> {
    this.need("office");
    const tname = (id: string) => { const t = this.s.teachers.find((x) => x.id === id); return t ? t.display || t.name : "-"; };
    return (this.s.reports ?? []).filter((r) => r.text).map((r) => { const rs = this.reportSlots(r.teacherId).find((x) => x.key === r.key); return rs ? { key: r.key, pupil: rs.pupil, label: rs.label, teacher: tname(r.teacherId), at: r.at } : null; }).filter((x): x is OfficeReportRow => !!x).sort((a, b) => a.pupil.localeCompare(b.pupil) || a.label.localeCompare(b.label));
  }
  async readReport(key: string): Promise<string> {
    const me = this.need("office");
    const r = (this.s.reports ?? []).find((x) => x.key === key);
    const rs = r && this.reportSlots(r.teacherId).find((x) => x.key === key);
    if (!r || !rs || !r.text) return "";
    if (tourReadOnly()) return r.text;
    const rk = `${me.userId}|${key}|${realToday()}`, reads = (this.s.reportReads ??= []);
    if (reads.includes(rk)) return r.text;   // one log line per report per office user per day
    reads.push(rk);
    this.logChange(me.name, `read the end of year report for ${rs.pupil} (${rs.label}) by ${this.s.teachers.find((t) => t.id === r.teacherId)?.name ?? "a teacher"}`);
    this.save();
    return r.text;
  }
  async setReportStage(stage: ReportStage) {
    requireTourWritable();
    const me = this.need("office");
    if (!REPORT_STAGES.includes(stage) || (this.s.reportStage ?? "off") === stage) return;
    this.s.reportStage = stage;
    this.logChange(me.name, `set end of year reports to ${stage === "off" ? "off" : stage === "writing" ? "open for teachers to write" : "published to families"}`);
    // Demo: nothing is sent. The real store queues one email per family, once per report: republishing never queues another.
    if (stage === "published") {
      const done = (this.s.reportEmailed ??= []);
      const fresh = (this.s.reports ?? []).filter((r) => r.text && !done.includes(r.key));
      if (fresh.length) {
        done.push(...fresh.map((r) => r.key));
        const n = new Set(fresh.map((r) => r.key.split("|")[1])).size;
        this.logChange(me.name, `asked to email the families of ${n} ${n === 1 ? "pupil" : "pupils"} that end of year reports are published (email queued)`);
      } else this.logChange(me.name, "published end of year reports again (families already emailed, no new email queued)");
    }
    this.save();
  }
  async teacherReports(): Promise<TeacherReports> {
    const me = this.need("teacher"), stage = this.s.reportStage ?? "off";
    if (stage === "off") return { stage, year: this.reportYear(), items: [] };
    const text = new Map((this.s.reports ?? []).map((r) => [r.key, r.text]));
    return { stage, year: this.reportYear(), items: this.reportSlots(me.userId).map((r) => ({ ...r, text: text.get(r.key) ?? "" })) };
  }
  async saveReport(key: string, text: string) {
    requireTourWritable();
    const me = this.need("teacher");
    if ((this.s.reportStage ?? "off") === "off") throw new Error("End of year reports are not open yet.");
    const item = this.reportSlots(me.userId).find((r) => r.key === key);
    if (!item) return;
    const t = text.trim().slice(0, 4000), list = (this.s.reports ??= []), ex = list.find((r) => r.key === key);
    const what = `${item.pupil} (${item.label})`;
    if (!t) { if (!ex) return; this.s.reports = list.filter((r) => r.key !== key); this.logChange(me.name, `removed an end of year report for ${what}`); }
    else if (ex) { ex.text = t; ex.at = `${shortDate(realToday())} ${clock()}`; this.logChange(me.name, `edited an end of year report for ${what}`); }
    else { list.push({ key, teacherId: me.userId, text: t, at: `${shortDate(realToday())} ${clock()}` }); this.logChange(me.name, `wrote an end of year report for ${what}`); }
    this.save();
  }
  async parentReports(): Promise<ParentReport[]> {
    this.need("parent");
    const ids = new Set(this.kids().map((k) => k.id)), year = this.reportYear();
    const tname = (id: string) => { const t = this.s.teachers.find((x) => x.id === id); return t ? t.display || t.name : "-"; };
    const out: ParentReport[] = [];
    for (const [i, h] of (OVERRIDE?.history ?? []).entries()) if (ids.has(h.pupilId) && h.year < year) out.push({ id: `past-${i}`, child: this.pupilFullName(h.pupilId), label: h.label, teacher: h.teacher, year: h.year, text: h.text, past: true });
    if (this.s.reportStage === "published") for (const r of this.s.reports ?? []) {
      const [tid, pid] = r.key.split("|");
      if (!ids.has(pid) || !r.text) continue;
      const rs = this.reportSlots(tid).find((x) => x.key === r.key);
      out.push({ id: r.key, child: this.pupilFullName(pid), label: rs?.label ?? "", teacher: tname(tid), year, text: r.text });
    }
    return out.sort((a, b) => b.year - a.year || a.child.localeCompare(b.child) || (a.label === "Individual lesson" ? 0 : 1) - (b.label === "Individual lesson" ? 0 : 1) || a.label.localeCompare(b.label));
  }
  // ---- messages between teachers and families ----
  /** Everyone in one household shares threads. The key is the set of children, so two logins for the same children see the same messages. */
  private household(userId: string): string { const f = this.famOf(userId); return f?.length ? [...f].sort().join("+") : userId; }
  private sampleInvoiceHousehold(userId: string): number {
    const h = this.household(userId);
    if (CLEAN) return userId === "parent-fixture" ? 0 : -1;
    if (OVERRIDE) {
      const first = ['p-portal', 'p-noah'].sort().join('+');
      const second = ['p-par3-1', 'p-par3-2', 'p-par3-3'].sort().join('+');
      return h === first ? 0 : h === second ? 1 : -1;
    }
    return h === 'par-example' ? 0 : h === 'par-example-2' ? 1 : -1;
  }
  parentInvoices(): ParentInvoice[] {
    const me = this.need('parent');
    if (!this.sampleBilling) return [];
    const household = this.sampleInvoiceHousehold(me.userId);
    const invoices = SAMPLE_PARENT_INVOICES[household] ?? [];
    const extra = import.meta.env.MODE === "portal-guest" && household === 0 ? [GUEST_NOT_YET_DUE] : [];
    return [...invoices, ...extra].map(i => ({...i}));
  }
  parentInvoice(id: string): ParentInvoice | undefined { return this.parentInvoices().find(i => i.id === id); }
  private parentCanRead(e: State['emails'][number], me: Session, ids: Set<string>): boolean {
    if (!e.teacherId) return false;
    if (e.teacherId === 'finance') return this.sampleBilling && e.familyId === this.household(me.userId);
    return !!e.pupilIds?.some(p => ids.has(p)) && (e.startedBy !== 'parent' || e.familyId === this.household(me.userId));
  }
  private threadMsgs(e: State["emails"][number], familyId: string) { return (e.msgs ?? []).filter((m) => m.familyId === familyId); }
  /** Parent: messages from teachers about their own children, with this family's replies. A group email reaches each family on its own, and replies go to the teacher only. */
  async parentMessages(): Promise<Thread[]> {
    const me = this.need("parent"), ids = new Set(this.kids().map((k) => k.id));
    return this.s.emails.filter((e) => this.parentCanRead(e, me, ids))
      .map((e): Thread => { const ms = this.threadMsgs(e, this.household(me.userId)); return { id: e.id, localOnly: this.isLocalThread(e), subject: e.subject, teacher: e.teacherName, invoiceId: e.invoiceId, at: e.at, ts: e.ts ?? 0, body: e.bodyText ?? "", bodyHtml: e.bodyHtml, childNames: (e.pupilIds ?? []).filter((p) => ids.has(p)).map((p) => this.pupilFullName(p).split(" ")[0]), msgs: ms.map((m) => ({ ...this.displayMessage(m), mine: m.from === "parent" && m.by === me.userId })), unread: !(e.readBy ?? []).includes(me.userId) || ms.some((m) => m.from === "teacher" && !m.read) }; })
      .sort((a, b) => b.ts - a.ts);
  }
  async markMessagesRead(id: string) {
    if (tourReadOnly()) return;
    const me = this.need("parent"), e = this.s.emails.find((x) => x.id === id); if (!e || !this.parentCanRead(e, me, new Set(this.kids().map(k => k.id)))) return;
    if (!(e.readBy ??= []).includes(me.userId)) e.readBy.push(me.userId);
    for (const m of this.threadMsgs(e, this.household(me.userId))) if (m.from === "teacher") m.read = true;
    this.save();
  }
  async parentReply(id: string, text: string) {
    requireTourWritable();
    const me = this.need("parent"), e = this.s.emails.find((x) => x.id === id), t = text.trim();
    if (!e?.teacherId || !this.parentCanRead(e, me, new Set(this.kids().map(k => k.id)))) throw new Error("That message was not found.");
    if (!t) throw new Error("Write your reply first.");
    if (t.length > 2000) throw new Error("That reply is too long. Keep it under 2,000 characters.");
    (e.msgs ??= []).push({ id: crypto.randomUUID(), from: "parent", name: me.firstName || me.name, text: t, at: `${shortDate(realToday())} ${clock()}`, ts: Date.now(), familyId: this.household(me.userId), read: false, by: me.userId, ...this.messageDelivery(me.userId, e.teacherId) });
    if (e.teacherId !== "finance") this.logMessage(`${me.name} (parent)`, `replied to ${e.teacherName} about "${e.subject.slice(0, 60)}"`, `saved a reply for ${e.teacherName} about "${e.subject.slice(0, 60)}"`);
    this.save();
  }
  private financeLocalThreads() {
    if (!this.guestLocalMessages || !stagingDirectEntry()) return [];
    return this.s.emails.filter(e => e.teacherId === 'finance' && e.startedBy === 'parent' && e.localOnly === true && !!e.familyId);
  }
  financeInbox() {
    return this.financeLocalThreads().map(e => {
      const familyId = e.familyId!;
      const family = [...DEMO_ACCOUNTS, ...this.s.accounts].find(a => a.session.role === 'parent' && this.household(a.session.userId) === familyId)?.session.name ?? 'Family';
      const messages = this.threadMsgs(e, familyId).filter(m => m.localOnly === true).map(m => this.displayMessage(m));
      return { id:e.id, subject:e.subject, family, familyId, invoice:e.invoiceId, messages, unread:messages.some(m => m.from === 'parent' && !m.read), ts:messages.at(-1)?.ts ?? e.ts ?? 0 };
    }).filter(e => e.messages.length).sort((a,b) => b.ts-a.ts);
  }
  financeRead(id?: string) {
    const unread = this.financeLocalThreads().filter(e => !id || e.id === id).flatMap(e => this.threadMsgs(e, e.familyId!).filter(m => m.from === 'parent' && m.localOnly === true && !m.read));
    if (!unread.length) return;
    requireTourWritable();
    for (const m of unread) m.read = true;
    try { this.save(true); } catch { for (const m of unread) m.read = false; }
  }
  financeReply(id: string, body: string) {
    requireTourWritable();
    const e = this.financeLocalThreads().find(x => x.id === id);
    if (!e) throw new Error('That message was not found.');
    const text = body.trim();
    if (!text || text.length > 2000) throw new Error('Write a reply of up to 2,000 characters.');
    const prior = e.msgs ?? [];
    e.msgs = [...prior, {id:crypto.randomUUID(), from:'teacher', name:'Finance', text, at:`${shortDate(realToday())} ${clock()}`, ts:Date.now(), familyId:e.familyId!, read:false, localOnly:true}];
    try { this.save(true); } catch { e.msgs = prior; throw new Error('Nothing was sent. This browser could not save your reply.'); }
  }
  private get guestLocalMessages(): boolean { return this.key === "cms-portal-guest-v1"; }
  private isLocalThread(e: State["emails"][number]): boolean {
    return e.localOnly ?? (this.guestLocalMessages && (e.slotId === "compose" || e.slotId === "parent" || this.s.slots.some(s => s.id === e.slotId)));
  }
  private displayMessage(m: MsgItem): MsgItem {
    if (!this.guestLocalMessages || !m.mail) return m;
    return { ...m, mail: undefined, localOnly: true };
  }
  private logMessage(who: string, standard: string, local: string): void {
    this.logChange(who, this.guestLocalMessages ? `${local} (saved on this device, not delivered)` : `${standard} (email queued)`);
  }
  private toThreads(list: State["emails"]): TeacherThread[] {
    return list.map((e): TeacherThread => {
      const fams = new Map<string, { familyId: string; name: string; msgs: MsgItem[]; unread: boolean }>();
      for (const m of e.msgs ?? []) { const f = fams.get(m.familyId) ?? { familyId: m.familyId, name: "", msgs: [], unread: false }; if (m.from === "parent") f.name = m.name; f.msgs.push({ ...this.displayMessage(m) }); if (m.from === "parent" && !m.read) f.unread = true; fams.set(m.familyId, f); }
      return { id: e.id, subject: e.subject, to: e.to, teacher: e.teacherName, localOnly: this.isLocalThread(e), startedBy: e.startedBy ?? "teacher", at: e.at, ts: e.ts ?? 0, body: e.bodyText ?? "", bodyHtml: e.bodyHtml, families: [...fams.values()].map((f) => ({ ...f, name: f.name || "Family" })) };
    }).sort((a, b) => b.ts - a.ts);
  }
  /** Teacher: their own threads, newest first, including ones parents started. */
  async teacherThreads(): Promise<TeacherThread[]> {
    const me = this.need("teacher");
    return this.toThreads(this.s.emails.filter((e) => e.teacherId === me.userId));
  }
  private teacherIdentity(id: string): Session | undefined {
    return [...DEMO_ACCOUNTS, ...this.s.accounts, ...this.localTeacherIdentities()].find(a => a.session.userId === id && a.session.role === "teacher")?.session;
  }
  private colleagueUser(): Session {
    const me = this.need("teacher");
    if (this.kind !== "staff" || !this.teacherIdentity(me.userId)) throw new Error("Not signed in as a teacher.");
    return me;
  }
  private colleagueName(id: string): string {
    return this.s.teachers.find(t => t.id === id)?.name ?? this.teacherIdentity(id)?.name ?? "Teacher";
  }
  colleagueRecipients(): { id: string; name: string }[] {
    const me = this.colleagueUser();
    const ids = new Set([...DEMO_ACCOUNTS, ...this.s.accounts, ...this.localTeacherIdentities()].filter(a => a.session.role === "teacher").map(a => a.session.userId));
    ids.delete(me.userId);
    return [...ids].map(id => ({ id, name: this.colleagueName(id) })).sort((a, b) => a.name.localeCompare(b.name));
  }
  private ownColleagueThreads(id: string) {
    return (this.s.colleagueConversations ?? []).filter(t => t.sender === id || t.recipient === id);
  }
  colleagueThreads(): ColleagueThread[] {
    const { userId } = this.colleagueUser();
    return this.ownColleagueThreads(userId).map(t => ({ id: t.id, subject: t.subject,
      colleague: t.sender === userId ? this.colleagueName(t.recipient) : t.contactSender || this.colleagueName(t.sender), incoming: t.sender !== userId,
      unread: t.messages.some(m => m.author !== userId && !m.read), ts: t.messages[t.messages.length - 1]?.ts ?? 0,
      messages: t.messages.map(({ id, author, text, textHtml, at }) => ({ id, mine: author === userId, text, textHtml, at })),
    })).sort((a, b) => b.ts - a.ts);
  }
  private colleagueMessage(author: string, text: string, textHtml?: string): ColleagueMessage {
    return { id: crypto.randomUUID(), author, text, textHtml: textHtml && typeof DOMParser !== "undefined" ? sanitizeEmailHtml(textHtml) || undefined : undefined,
      at: `${shortDate(realToday())} ${clock()}`, ts: Date.now(), read: false };
  }
  /** In-app only. Never add staff threads to family, office or outbound email records. */
  startColleagueThread(recipient: string, subject: string, text: string, textHtml?: string): void {
    requireTourWritable();
    const me = this.colleagueUser();
    if (!this.colleagueRecipients().some(t => t.id === recipient)) throw new Error("Choose another teacher.");
    this.addColleagueThread(me.userId, recipient, subject, text, { textHtml });
  }
  private addColleagueThread(sender: string, recipient: string, subject: string, text: string, details: { textHtml?: string; contactSender?: string }) {
    const s = subject.trim(), body = text.trim();
    if (!s) throw new Error("Add a subject.");
    if (!body) throw new Error("Write your message.");
    if (body.length > 5000) throw new Error("That message is too long. Keep it under 5,000 characters.");
    const items = this.s.colleagueConversations ??= [];
    items.push({ id: crypto.randomUUID(), sender, recipient, contactSender: details.contactSender, subject: s.slice(0, 120), messages: [this.colleagueMessage(sender, body, details.textHtml)] });
    try { this.save(true); } catch (error) { items.pop(); throw error; }
  }
  private officeTeacherRecordsAllowed() {
    if (!stagingDirectEntry() || !CLEAN || !this.guestLocalMessages || !this.localPeople || this.kind !== 'staff') return false;
    const actor = this.session();
    return actor?.role === 'office' && !!actor.held?.some(role => role === 'office' || role === 'director');
  }
  /** Staging directory: deliberately never exposes sign-in emails or staff record fields. */
  teacherContacts(includeInactive = false) {
    if (!CLEAN || !this.guestLocalMessages || !this.localPeople) return [];
    const former = includeInactive && this.officeTeacherRecordsAllowed() ? stagingFormerTeachers.map(t => ({id:t.id,name:t.name,subjects:t.subjects,active:false,email:''})) : [];
    const current = this.s.teachers.filter(t => this.teacherIdentity(t.id)).map(t => ({
      id: t.id, name: t.name, active: true,
      subjects: t.localDepartment?.split('/').map(subject => subject === 'Bass' ? 'Double bass' : subject)
        ?? stagingTeacherRecord(t.id)?.subjects ?? [],
      email: t.localDepartment ? '' : `${t.id}@example.test`,
    }));
    return [...current,...former].sort((a,b)=>a.name.localeCompare(b.name));
  }
  /** Fictional Office record. The contact URL alone does not select an Office session. */
  teacherOfficeRecord(teacherId: string) {
    if (!this.officeTeacherRecordsAllowed()) return null;
    const currentTeacher = this.s.teachers.find(t => t.id === teacherId);
    const formerTeacher = stagingFormerTeachers.find(t => t.id === teacherId);
    if (!formerTeacher && (!currentTeacher || !this.teacherIdentity(teacherId))) return null;
    const fixture = stagingTeacherRecord(teacherId);
    const active = !formerTeacher;
    const current = !active ? [] : [
      ...this.lesDates(teacherId).filter(date => date >= config.demoDate)
        .flatMap(date => this.mySlots(teacherId, date)).flatMap(slot => slot.pupilId ? [slot.pupilId] : []),
      ...(this.s.localPupils ?? []).filter(pupil => pupil.teacherId === teacherId).map(pupil => pupil.id),
    ];
    const roles = this.rolesOf(teacherId, 'teacher');
    return {
      started: fixture?.started, active, dob: fixture?.dob ?? null, address: fixture?.address,
      mobile: fixture?.mobile, emergency: fixture?.emergency, car: fixture?.car,
      dbs: fixture?.dbsChecked ? { status: 'Recorded', checked: fixture.dbsChecked } : { status: 'Not recorded', checked: null },
      room: (currentTeacher ?? formerTeacher)?.room,
      roles: roles.held.map(role => HELD_ROLE_LABEL[role]),
      pupils: [...new Set(current)].map(id => this.pupilFullName(id)).sort((a, b) => a.localeCompare(b)),
      currentPupils: [...new Set(current)].map(id => ({id,name:this.pupilFullName(id)})).sort((a,b)=>a.name.localeCompare(b.name)),
    };
  }
  private contactSender(role: TeacherContactRole): { id: string; name: string } | null {
    if (!CLEAN || !this.guestLocalMessages || !this.localPeople) return null;
    if (role === 'finance' || role === 'admissions') return { id: `directory:${role}`, name: role === 'finance' ? 'Finance' : 'Admissions' };
    const me = this.session();
    if (!me || me.role !== role || (role === 'teacher' && (this.kind !== 'staff' || !this.teacherIdentity(me.userId)))) return null;
    return role === 'teacher' ? { id: me.userId, name: me.name } : {
      id: `directory:${role}:${me.userId}`, name: role === 'office' ? 'Office' : `${me.name} (Parent)`,
    };
  }
  private isContactRecipient(sender: string, teacherId: string) {
    return sender !== teacherId && this.teacherContacts().some(t => t.id === teacherId);
  }
  teacherContactSender(role: TeacherContactRole, teacherId: string) {
    const actor = this.contactSender(role);
    return actor && this.isContactRecipient(actor.id, teacherId) ? actor : null;
  }
  teacherContactSenderId(role: TeacherContactRole, teacherId: string) {
    return this.teacherContactSender(role, teacherId)?.id ?? '';
  }
  teacherContactMessages(role: TeacherContactRole, teacherId: string) {
    const actor = this.contactSender(role);
    if (!actor || !this.isContactRecipient(actor.id, teacherId)) return [];
    return this.ownColleagueThreads(actor.id).filter(t => (t.sender === actor.id && t.recipient === teacherId) || (t.sender === teacherId && t.recipient === actor.id))
      .map(t => ({ id: t.id, subject: t.subject, messages: t.messages.map(m => ({ text: m.text, at: m.at, mine: m.author === actor.id })) }));
  }
  startTeacherContactMessage(role: TeacherContactRole, expectedSender: string, recipient: string, subject: string, text: string): void {
    requireTourWritable();
    // Read current saved state before adding to the shared browser-local inbox.
    this.s = this.load();
    const actor = this.contactSender(role);
    if (!actor || actor.id !== expectedSender) throw new Error('Your Portal view changed. Close this message and reopen it.');
    if (!this.isContactRecipient(actor.id, recipient)) throw new Error('This teacher is no longer available to message.');
    this.addColleagueThread(actor.id, recipient, subject, text, { contactSender: role === 'teacher' ? undefined : actor.name });
  }
  replyToColleague(thread: string, text: string, textHtml?: string): void {
    requireTourWritable();
    const me = this.colleagueUser(), t = this.ownColleagueThreads(me.userId).find(x => x.id === thread), body = text.trim();
    if (!t) throw new Error("That message was not found.");
    if (!body) throw new Error("Write your reply first.");
    if (body.length > 2000) throw new Error("That reply is too long. Keep it under 2,000 characters.");
    t.messages.push(this.colleagueMessage(me.userId, body, textHtml));
    this.save();
  }
  markColleagueThreadsRead(ids: string[]): void {
    if (tourReadOnly()) return;
    const { userId } = this.colleagueUser(), wanted = new Set(ids);
    let changed = false;
    for (const t of this.ownColleagueThreads(userId)) if (wanted.has(t.id)) {
      for (const m of t.messages) if (!m.read && m.author !== userId) { m.read = true; changed = true; }
    }
    if (changed) this.save();
  }
  /** Office: every thread with every reply, read only. */
  async officeThreads(): Promise<TeacherThread[]> { this.need("office"); return this.toThreads(this.s.emails.filter((e) => e.teacherId && e.teacherId !== "finance")); }
  private emailOf(key: string): string {
    const all = [...DEMO_ACCOUNTS, ...this.s.accounts];
    if (key === "finance") return CLEAN ? "finance@example.test" : "finance@example.co.uk"; // fictional routing only
    if (key === "office") return all.find((a) => a.session.role === "office")?.session.email ?? "";   // replies to an Office message go to the office address
    return (all.find((a) => a.session.userId === key) ?? all.find((a) => a.session.role === "parent" && this.household(a.session.userId) === key))?.session.email ?? "";
  }
  /** Mock delivery record. The live system sends one email per family from the portal, with the sender's name in it. */
  private messageDelivery(senderUserId: string, toUserId: string): Pick<MsgItem, "localOnly" | "mail"> {
    return this.guestLocalMessages ? { localOnly: true } : { mail: this.mailFrom(senderUserId, toUserId) };
  }
  private mailFrom(senderUserId: string, toUserId: string): import("./types").MailInfo {
    const sender = [...DEMO_ACCOUNTS, ...this.s.accounts].find((a) => a.session.userId === senderUserId)?.session;
    const kids = toUserId !== "finance" && sender?.role === "parent" ? (this.famOf(senderUserId) ?? []).map((p) => this.pupilFullName(p).split(" ")[0]) : [];
    return { to: this.emailOf(toUserId), from: sender ? `${sender.firstName || sender.name}${kids.length ? ` (parent of ${kids.join(", ")})` : ""}` : "", status: "queued" };
  }
  private pupilsOf(teacherId: string): string[] { return [...new Set([...this.s.slots.filter((x) => x.teacherId === teacherId).map((x) => x.pupilId).filter((x): x is string => !!x), ...(this.s.localPupils ?? []).filter(p => p.teacherId === teacherId).map(p => p.id)])]; }
  /** Teacher: who they can message. A Head of Department can also message the whole department. */
  private sender(): { me: Session; office: boolean } {
    const me = this.session(); if (!me || (me.role !== "teacher" && me.role !== "office")) throw new Error("Not signed in as staff");
    return { me, office: me.role === "office" };
  }
  async messageAudience(): Promise<MessageAudience> {
    const { me, office } = this.sender();
    if (office) {
      const ids = [...new Set(this.s.slots.map((x) => x.pupilId).filter((x): x is string => !!x))];
      return { groups: [], pupils: ids.map((id) => ({ id, name: this.pupilFullName(id) })).sort((x, y) => x.name.localeCompare(y.name)), all: { label: "All families", pupilIds: ids } };
    }
    const mine = this.s.slots.filter((x) => x.teacherId === me.userId);
    const hod0 = this.rolesOf(me.userId, "teacher").hod, dn0 = hod0 ? DEPARTMENTS.find((d) => d.name.toLowerCase().startsWith(hod0.toLowerCase()))?.name : undefined;
    const inDept = (x: Slot) => !dn0 || deptOf(x) === dn0;
    const groups = [...new Set(mine.filter((x) => x.kind === "group" && x.group && inDept(x)).map((x) => x.group!))].map((g) => ({ key: g, label: classLabel(g), pupilIds: [...new Set(mine.filter((x) => x.group === g).map((x) => x.pupilId).filter((x): x is string => !!x))] }));
    const pupils = (dn0 ? [...new Set(this.s.slots.filter((x) => deptOf(x) === dn0).map((x) => x.pupilId).filter((x): x is string => !!x))] : this.pupilsOf(me.userId)).map((id) => ({ id, name: this.pupilFullName(id) })).sort((a, b) => a.name.localeCompare(b.name));
    const hod = this.rolesOf(me.userId, "teacher").hod, dn = hod ? DEPARTMENTS.find((d) => d.name.toLowerCase().startsWith(hod.toLowerCase()))?.name : undefined;
    const dept = dn ? { label: `All ${dn} families`, pupilIds: [...new Set(this.s.slots.filter((x) => deptOf(x) === dn).map((x) => x.pupilId).filter((x): x is string => !!x))] } : undefined;
    return { groups, pupils, ...(dept ? { dept } : {}) };
  }
  /** Record discovery follows profile scope, not the wider Head of Department messaging audience. */
  directorySearch(): { pupils: { id: string; name: string }[]; teachers: { id: string; name: string }[] } {
    const { me, office } = this.sender();
    const ids = office ? [...new Set([...this.s.slots.flatMap(s => s.pupilId ? [s.pupilId] : []), ...(this.s.localPupils ?? []).map(p => p.id)])] : this.pupilsOf(me.userId);
    return { pupils: ids.map(id => ({ id, name: this.pupilFullName(id) })).sort((a, b) => a.name.localeCompare(b.name)),
      teachers: this.s.teachers.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)) };
  }
  /** The parent view can see only its household; a teacher sees only their own pupils' carers. */
  visibleParents() {
    const me = this.session();
    if (!me) return [];
    const ownPupils = me.role === 'teacher' ? new Set(this.pupilsOf(me.userId)) : null;
    const parentPupils = me.role === 'parent' ? this.kids().map(p => p.id) : [];
    const people = new Map<string,{id:string;name:string;pupils:{id:string;name:string}[]}>();
    for (const a of [...DEMO_ACCOUNTS,...this.s.accounts]) {
      const parent = a.session;
      if (parent.role !== 'parent' && !this.isStaffParent(parent.userId)) continue;
      if (me.role === 'parent' && (parent.userId !== me.userId && this.household(parent.userId) !== this.household(me.userId))) continue;
      const ids = (this.famOf(parent.userId) ?? (parent.userId === me.userId ? parentPupils : [])).filter(id => !ownPupils || ownPupils.has(id));
      if (!ids.length && me.role !== 'office' && parent.userId !== me.userId) continue;
      people.set(parent.userId,{id:parent.userId,name:parent.userId === me.userId ? me.name : parent.name,pupils:ids.map(id => ({id,name:this.pupilFullName(id)}))});
    }
    return [...people.values()];
  }
  parentPerson(id: string) { return this.visibleParents().find(p => p.id === id) ?? null; }
  familyPupilNames() { return this.kids().map(({id,name}) => ({id,name})); }
  /** Pupil profile in Parent, with family-visible facts only. */
  familyPupilPerson(id: string) {
    const child = this.kids().find(p => p.id === id);
    if (!child) return null;
    const teachers = [...this.teacherLinks()].filter(([,t]) => t.kids.has(id)).map(([id,t]) => ({id,name:t.name}));
    return {id,name:child.name,teachers,lessons:[...new Set(child.lessons.map(s => s.group ? classLabel(s.group) : s.instrument || 'Individual lesson'))]};
  }

  /** Staff: one pupil's page. Teachers see only their own pupils; the office sees all. */
  async pupilPage(pupilId: string): Promise<import("./types").PupilPage> {
    const { me, office } = this.sender();
    if (!office && !this.pupilsOf(me.userId).includes(pupilId)) throw new Error("That pupil is not on your register.");
    const slots = this.s.slots.filter((x) => x.pupilId === pupilId && (office || x.teacherId === me.userId));
    const local = this.s.localPupils?.find(p => p.id === pupilId);
    if (!slots.length && !local) throw new Error("That pupil was not found.");
    const teacherOf = (id: string) => ({ id, name: this.s.teachers.find((t) => t.id === id)?.name ?? "" });
    const classes = [...new Set(slots.filter((x) => x.kind === "group" && x.group).map((x) => x.group!))].sort();
    const teachers = [...new Map([...slots.filter(x => x.kind === "instrument").map(x => x.teacherId), ...(local ? [local.teacherId] : [])].map(id => [id, teacherOf(id)])).values()].sort((a, b) => a.name.localeCompare(b.name));
    const lessons = slots.filter((x) => x.date === config.demoDate).map((x) => ({ time: x.time, title: x.kind === "group" ? (x.group ?? "Group class") : x.title, group: x.group, teacher: teacherOf(x.teacherId).name, status: this.s.marks[x.id]?.status ?? null }));
    const attendance = { attended: 0, absent: 0, marked: 0 };
    for (const x of slots) { const m = this.s.marks[x.id]?.status; if (!m) continue; attendance.marked++; if (m === "absent") attendance.absent++; else if (m === "present" || m === "late") attendance.attended++; }
    const notes = this.s.notes.filter((n) => n.pupilId === pupilId && (office || n.teacherId === me.userId)).sort((a, b) => (b.iso ?? "").localeCompare(a.iso ?? "")).map((n) => ({ id: n.id, date: n.when, text: n.text, shared: n.shared }));
    const reports = office ? [] : (await this.teacherReports()).items.filter((i) => i.pupilId === pupilId);
    const thread = this.s.emails.filter((e) => e.teacherId && (office || e.teacherId === me.userId) && !!e.pupilIds?.includes(pupilId)).sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)).map((e) => ({ id: e.id, subject: e.subject, at: e.at }))[0] ?? null;
    const absences = this.s.absences.filter((a) => a.pupilId === pupilId).map((a) => ({ iso: DATES.find((d) => longDate(d) === a.date) ?? "", date: a.date, reason: a.reason })).filter((a) => a.iso && whenOf(a.iso) !== "past").sort((a, b) => a.iso.localeCompare(b.iso)).map(({ date, reason }) => ({ date, reason }));
    // Test data has no pupil directory yet: the profile facts are invented deterministically per pupil id.
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    let h = 0; for (const c of pupilId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const dobYear = 2015 + (h % 8);
    const dob = `${(h % 28) + 1} ${MONTHS[h % 12]} ${dobYear}`;
    const since = `${MONTHS[(h >>> 4) % 12]} ${dobYear + 3 + ((h >>> 8) % 5)}`; // joined between ages 3 and 7
    const pastSlot = slots.filter((x) => x.date < config.demoDate && this.s.marks[x.id]?.status).sort((a, b) => b.date.localeCompare(a.date))[0];
    const pastStatus = pastSlot ? this.s.marks[pastSlot.id].status : null;
    const last = pastSlot && pastStatus ? { date: fmtDate(pastSlot.date), status: pastStatus } : null;
    return { id: pupilId, name: this.pupilFullName(pupilId), dob: local ? "" : dob, since: local ? "" : since, local: !!local, last, classes, teachers, lessons, attendance, notes, reports, thread, absences };
  }
  /** Staff: one teacher's page. Any staff member can see directory-level detail. */
  async teacherPage(teacherId: string): Promise<import("./types").TeacherPage> {
    const {me,office} = this.sender();
    const t = this.s.teachers.find((x) => x.id === teacherId);
    if (!t) throw new Error("That teacher was not found.");
    const hod = this.rolesOf(teacherId, "teacher").hod;
    const department = (hod ? HOD_DEPARTMENTS.find((d) => d.key === hod)?.title : "") || t.localDepartment || TEACHER_INSTRUMENT[teacherId] || "";
    const mine = this.s.slots.filter((x) => x.teacherId === teacherId);
    const classTeachers = (g: string) => [...new Map(this.s.slots.filter((x) => x.group === g).map((x) => [x.teacherId, { id: x.teacherId, name: this.s.teachers.find((y) => y.id === x.teacherId)?.name ?? "" }])).values()].sort((a, b) => a.name.localeCompare(b.name));
    const classes = [...new Set(mine.filter((x) => x.kind === "group" && x.group).map((x) => x.group!))].sort().map((g) => ({ name: g, teachers: classTeachers(g) }));
    const today = mine.filter((x) => x.date === config.demoDate);
    return { id: teacherId, name: t.name, department, classes, lessons: today.map((x) => ({ time: x.time, title: office || x.teacherId === me.userId || !x.pupilId ? x.title : "Individual lesson", group: x.group, pupilId: office || x.teacherId === me.userId ? x.pupilId : undefined })), marked: today.filter((x) => this.s.marks[x.id]).length, total: today.length };
  }
  /** Parents: the teacher card behind a teacher's name. */
  async parentTeacherCard(teacherId: string): Promise<import("./types").ParentTeacherCard> {
    this.need("parent");
    const tt = (await this.parentTeachers()).find((t) => t.teacherId === teacherId);
    if (!tt) throw new Error("That teacher was not found.");
    const kids = new Set(this.kids().map((k) => k.id));
    const classes = [...new Set(this.s.slots.filter((x) => x.teacherId === teacherId && x.pupilId && kids.has(x.pupilId) && x.kind === "group" && x.group).map((x) => x.group!))].sort();
    return { id: teacherId, name: tt.name, children: tt.children, classes, former: !!tt.former };
  }
  /** Teacher: a class, chosen pupils or (Head of Department) the department. Office: all families or chosen pupils. */
  async teacherCompose(i: ComposeInput) {
    requireTourWritable();
    const auds = i.audiences?.length ? i.audiences : i.audience ? [i.audience] : [];
    if (!auds.length) throw new Error("Choose who to send it to.");
    const { me, office } = this.sender(), aud = await this.messageAudience(), subject = i.subject.trim(), body = i.body.trim();
    requireTourWritable();
    if (!subject) throw new Error("Add a subject.");
    if (!body) throw new Error("Write your message.");
    if (body.length > 5000) throw new Error("That message is too long. Keep it under 5,000 characters.");
    const idSet = new Set<string>(), names: string[] = [];
    for (const a of auds) {
      if (a === "pupils") { const ok = new Set(aud.pupils.map((p) => p.id)); const got = (i.pupilIds ?? []).filter((p) => ok.has(p)); if (!got.length) throw new Error("Choose at least one pupil."); got.forEach((p) => idSet.add(p)); names.push(got.length === 1 ? `${this.pupilFullName(got[0])}'s parents` : `${got.length} chosen families`); }
      else if (a === "dept" && aud.dept) { aud.dept.pupilIds.forEach((p) => idSet.add(p)); names.push(aud.dept.label); }
      else if (a === "all" && aud.all) { aud.all.pupilIds.forEach((p) => idSet.add(p)); names.push(`${aud.all.label} (${aud.all.pupilIds.length})`); }
      else { const g = aud.groups.find((x) => `group:${x.key}` === a); if (!g) throw new Error("Choose who to send it to."); g.pupilIds.forEach((p) => idSet.add(p)); names.push(auds.length === 1 ? `${g.label} parents` : g.label); }
    }
    const ids = [...idSet], to = names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ");
    const name = office ? "Office" : this.s.teachers.find((t) => t.id === me.userId)?.name ?? me.name;
    this.s.emails.push({ teacherId: office ? "office" : me.userId, ts: Date.now(), pupilIds: ids, readBy: [], msgs: [], id: crypto.randomUUID(), slotId: "compose", ...(this.guestLocalMessages ? { localOnly: true } : {}), teacherName: name, to, subject: subject.slice(0, 120), at: `${shortDate(realToday())} ${clock()}`, bodyText: body, bodyHtml: i.bodyHtml && typeof DOMParser !== "undefined" ? sanitizeEmailHtml(i.bodyHtml) || undefined : undefined } as State["emails"][number]);
    this.logChange(office ? me.name : name, this.guestLocalMessages ? `saved a message for ${to}, "${subject.slice(0, 60)}" (saved on this device, not delivered)` : `sent a message to ${to}, "${subject.slice(0, 60)}" (email queued)`);
    this.save();
  }
  /** Teachers of the family's children, now or before (lessons or past reports). Former teachers can still be messaged. */
  private teacherLinks(): Map<string, { name: string; kids: Map<string, boolean> }> {
    const ids = new Set(this.kids().map((k) => k.id)), out = new Map<string, { name: string; kids: Map<string, boolean> }>();
    const add = (tid: string, pid: string, current: boolean) => { const t = this.s.teachers.find((y) => y.id === tid); if (!t) return; const m = out.get(tid) ?? { name: t.name, kids: new Map() }; m.kids.set(pid, (m.kids.get(pid) ?? false) || current); out.set(tid, m); };
    for (const x of this.s.slots) if (x.pupilId && ids.has(x.pupilId)) add(x.teacherId, x.pupilId, true);
    for (const h of OVERRIDE?.history ?? []) if (ids.has(h.pupilId)) { const t = this.s.teachers.find((y) => y.name === h.teacher); if (t) add(t.id, h.pupilId, false); }
    return out;
  }
  async parentTeachers(): Promise<MessageTarget[]> {
    this.need("parent");
    return [...this.teacherLinks()].map(([teacherId, m]) => { const kids = [...m.kids]; return { teacherId, name: m.name, children: kids.map(([p]) => this.pupilFullName(p).split(" ")[0]), former: kids.every(([, cur]) => !cur) }; }).sort((x, y) => x.name.localeCompare(y.name));
  }
  /** Parent: start a message to one of their children's teachers. Only that family and the teacher (and the office) see it. */
  async parentRecipients(): Promise<MessageTarget[]> {
    return [...await this.parentTeachers(), ...(this.sampleBilling ? [{ teacherId: 'finance', name: 'Finance', children: [] }] : [])];
  }
  async parentStart(teacherId: string, subject: string, body: string, invoiceId?: string) {
    requireTourWritable();
    const me = this.need("parent"), tt = (await this.parentRecipients()).find((t) => t.teacherId === teacherId), s = subject.trim(), b = body.trim();
    requireTourWritable();
    if (this.session()?.userId !== me.userId) throw new Error("Sign in again to send.");
    if (!tt) throw new Error("Choose a recipient.");
    if (invoiceId && (teacherId !== 'finance' || !this.parentInvoice(invoiceId))) throw new Error('Invoice not found.');
    if (!s) throw new Error("Add a subject.");
    if (!b) throw new Error("Write your message.");
    if (b.length > 2000) throw new Error("That message is too long. Keep it under 2,000 characters.");
    const pupilIds = [...(this.teacherLinks().get(teacherId)?.kids.keys() ?? [])];
    const now = `${shortDate(realToday())} ${clock()}`, id = crypto.randomUUID();
    this.s.emails.push({ teacherId, ...(invoiceId ? {invoiceId} : {}), ts: Date.now(), pupilIds, readBy: [me.userId], msgs: [{ id: crypto.randomUUID(), from: "parent", name: me.firstName || me.name, text: b, at: now, ts: Date.now(), familyId: this.household(me.userId), read: false, by: me.userId, ...this.messageDelivery(me.userId, teacherId) }], id, slotId: "parent", ...(this.guestLocalMessages ? { localOnly: true } : {}), teacherName: tt.name, to: tt.name, subject: s.slice(0, 120), at: now, bodyText: "", startedBy: "parent", familyId: this.household(me.userId) } as State["emails"][number]);
    if (teacherId !== "finance") this.logMessage(`${me.name} (parent)`, `started a message to ${tt.name} about "${s.slice(0, 60)}"`, `saved a message for ${tt.name} about "${s.slice(0, 60)}"`);
    this.save();
  }
  async markThreadRead(id: string) {
    if (tourReadOnly()) return;
    const me = this.need("teacher"), e = this.s.emails.find((x) => x.id === id && x.teacherId === me.userId); if (!e) return;
    for (const m of e.msgs ?? []) if (m.from === "parent") m.read = true;
    this.save();
  }
  /** Teacher: answer one family. Only that family sees it. */
  async teacherReply(id: string, familyId: string, text: string, textHtml?: string) {
    requireTourWritable();
    const me = this.need("teacher"), e = this.s.emails.find((x) => x.id === id && x.teacherId === me.userId), t = text.trim();
    if (!e || !(e.msgs ?? []).some((m) => m.familyId === familyId)) throw new Error("That message was not found.");
    if (!t) throw new Error("Write your reply first.");
    if (t.length > 2000) throw new Error("That reply is too long. Keep it under 2,000 characters.");
    const fam = e.msgs!.find((m) => m.familyId === familyId && m.from === "parent")?.name ?? "a family";
    e.msgs!.push({ id: crypto.randomUUID(), from: "teacher", name: this.s.teachers.find((x) => x.id === me.userId)?.name ?? me.name, text: t, textHtml: textHtml && typeof DOMParser !== "undefined" ? sanitizeEmailHtml(textHtml) || undefined : undefined, at: `${shortDate(realToday())} ${clock()}`, ts: Date.now(), familyId, read: false, ...this.messageDelivery(me.userId, familyId) });
    this.logMessage(me.name, `replied to ${fam} about "${e.subject.slice(0, 60)}"`, `saved a reply for ${fam} about "${e.subject.slice(0, 60)}"`);
    this.save();
  }
  async sendParentEmail(e: EmailInput) {
    requireTourWritable();
    const me = this.need("teacher");
    const sl = this.findSlot(e.slotId);
    if (!sl || sl.teacherId !== me.userId) return;
    const clean = e.bodyHtml && typeof DOMParser !== "undefined" ? sanitizeEmailHtml(e.bodyHtml) : "";   // cleaned again here, whatever the page sent
    // Demo: nothing is sent. The real store calls an email service, one message per family.
    const pupilIds = [...new Set((e.toWholeGroup && sl.group ? this.mySlots(me.userId).filter((x) => x.group === sl.group) : [sl]).map((x) => x.pupilId).filter((x): x is string => !!x))];
    this.s.emails.push({ teacherId: me.userId, ts: Date.now(), pupilIds, readBy: [], msgs: [], id: crypto.randomUUID(), slotId: sl.id, ...(this.guestLocalMessages ? { localOnly: true, registerScope: e.toWholeGroup && sl.group ? "class" : "pupil" } : {}), teacherName: this.s.teachers.find((t) => t.id === me.userId)!.name, to: e.toWholeGroup && sl.group ? `${sl.group.replace(/ \(.*\)$/, "")} parents (${this.mySlots(me.userId).filter((x) => x.group === sl.group).length} families)` : `${sl.title}'s parents`, subject: e.subject.trim() || "(no subject)", at: clock(), ...(clean ? { bodyHtml: clean, bodyText: htmlToText(clean) } : { bodyText: e.body.trim() }) });
    this.logMessage(this.s.teachers.find((t) => t.id === me.userId)!.name, `saved an email to ${e.toWholeGroup && sl.group ? classLabel(sl.group) + " parents" : sl.title + "'s parents"}, "${e.subject.slice(0, 60)}"`, `saved a message for ${e.toWholeGroup && sl.group ? classLabel(sl.group) + " parents" : sl.title + "'s parents"}, "${e.subject.slice(0, 60)}"`);
    this.save();
  }

  // ---- office ----
  async overview(f: OverviewFilter = {}): Promise<Overview> {
    this.need("office");
    const departments = DEPARTMENTS.map((d) => ({ name: d.name, head: d.head, lessons: this.s.slots.filter((x) => x.date === config.demoDate && deptOf(x) === d.name).length }));
    const rows: OverviewRow[] = this.s.teachers.filter((t) => !f.teacherId || t.id === f.teacherId).map((t): OverviewRow => {
      const slots = this.mySlots(t.id).filter((x) => !f.dept || deptOf(x) === f.dept);
      const marked = slots.filter((x) => this.s.marks[x.id]?.status).length;
      const touched = slots.some((x) => this.s.marks[x.id]) || this.s.notes.some((n) => n.teacherId === t.id);
      const groups = slots.filter((x) => x.kind === "group").length;
      const inst = slots.length - groups;
      return {
        teacherId: t.id, teacher: t.display || t.name,
        lessons: [inst ? `${inst} individual` : "", groups ? `${groups} group pupils` : ""].filter(Boolean).join(" + "), marked, total: slots.length,
        state: marked === slots.length && slots.length > 0 ? "ok" : touched ? "part" : "none",
        stateText: marked === slots.length && slots.length > 0 ? `All marked${this.s.lastSaved[t.id] ? " " + this.s.lastSaved[t.id] : ""}` : touched ? "In progress" : "Not started",
        lastSaved: this.s.lastSaved[t.id] ?? "-",
      };
    }).filter((r) => r.total > 0 && (f.status === "incomplete" ? r.state !== "ok" : f.status === "complete" ? r.state === "ok" : true));
    const owner = (pupilId: string) => [...new Set(this.s.slots.filter((x) => x.pupilId === pupilId && x.date === config.demoDate && !x.id.startsWith("add-")).map((x) => this.s.teachers.find((t) => t.id === x.teacherId)?.name ?? ""))].filter(Boolean).join(" and ") || "-";
    const order = (a: AbsenceReport) => DATES.findIndex((d) => longDate(d) === ordDateText(a.date));
    const fullName = (a: AbsenceReport) => { const sl = this.s.slots.find((x) => x.pupilId === a.pupilId && x.kind === "instrument"); return sl?.title ?? a.pupilName; };
    const absences = this.s.absences.map((a) => ({ ...a, date: ordDateText(a.date), pupilName: fullName(a), teacher: owner(a.pupilId) })).sort((a, b) => order(a) - order(b) || a.pupilName.localeCompare(b.pupilName));
    const cancellations = Object.entries(this.s.cancelled).map(([k, v]) => { const [head] = k.split("|"); const [tid, d] = head.split("@"); return { date: longDate(d), teacher: this.s.teachers.find((t) => t.id === tid)?.name ?? "-", reason: v.reason, scope: v.label ?? "the whole day", emailRequested: !!v.email }; });
    const audit = this.s.audit.map((a, i) => ({ a, i })).sort((x, y) => (y.a.ts ?? 0) - (x.a.ts ?? 0) || y.i - x.i).map(({ a }) => {
      // Earlier guest builds used the real-delivery wording for local message actions.
      const what = this.guestLocalMessages ? a.what.replace(/^(sent a message to|started a message to|replied to|saved an email to) ([\s\S]+) \(email queued\)$/, (_line, operation, detail) => `saved a ${operation === 'replied to' ? 'reply' : 'message'} for ${detail} (saved on this device, not delivered)`) : a.what;
      return { ...a, what, cat: a.cat ?? auditCat(what) };
    });
    return { date: config.demoDate, audit, rows, departments, teachers: this.s.teachers.map((t) => ({ id: t.id, name: t.name })), totalTeachers: this.s.teachers.length, pastDates: DATES.filter((d) => whenOf(d) === "past").map((d) => ({ iso: d, label: shortDate(d) })).reverse(), absences, cancellations, emails: this.s.emails.filter((e) => e.slotId !== "portal" && e.teacherId !== "finance").map((e) => ({ id: e.id, teacherName: e.teacherName, to: e.to, subject: e.subject, at: e.at, replies: (e.msgs ?? []).length, bodyHtml: e.bodyHtml, bodyText: e.bodyText })) };
  }

  // ---- parent ----
  private parentNotes(ks: { id: string; name: string; slot?: Slot }[]): ParentNote[] {
    const ids = ks.map((k) => k.id), classes = ids.includes(PORTAL_PUPIL) && !this.famOf(this.session()?.userId ?? "") ? [DEMO_PORTAL_CLASS] : [];
    const tname = (id: string) => { const t = this.s.teachers.find((x) => x.id === id); return t ? t.display || t.name : "-"; };
    const out: (ParentNote & { ts: number })[] = [];
    for (const n of this.s.notes) {
      if (!n.shared) continue;
      if (n.group) { const mine = ks.filter((k) => (classes.includes(n.group!) && k.id === PORTAL_PUPIL) || (k.slot?.group && k.slot.group === n.group)); if (!mine.length) continue;
        out.push({ id: n.id, kind: "class", childIds: mine.map((k) => k.id), childNames: mine.map((k) => k.name), label: classLabel(n.group), teacher: tname(n.teacherId), iso: n.iso ?? config.demoDate, date: n.when, text: n.text, ts: n.ts ?? 0 }); }
      else if (ids.includes(n.pupilId)) { const k = ks.find((x) => x.id === n.pupilId)!;
        out.push({ id: n.id, kind: "pupil", childIds: [k.id], childNames: [k.name], label: "", teacher: tname(n.teacherId), iso: n.iso ?? config.demoDate, date: n.when, text: n.text, ts: n.ts ?? 0 }); }
    }
    if (!OVERRIDE) for (const s of SEED_SHARED) out.push({ id: s.id, kind: "pupil", childIds: [ks[0].id], childNames: [ks[0].name], label: "", teacher: s.teacher, iso: s.iso, date: s.when, text: s.text, ts: 0 });
    return out.sort((a, b) => b.iso.localeCompare(a.iso) || b.ts - a.ts).map(({ ts: _t, ...x }) => x);
  }

  async portal(): Promise<PortalView> {
    const ks = this.kids(), ids = ks.map((k) => k.id), sl = ks[0].slot;
    const m = this.s.marks[sl.id];
    const visible: Status | null = m?.status ?? null;   // parents only ever see a mark a teacher saved
    const todayNote = "";
    const live = this.lesDates().filter((d) => whenOf(d) !== "past");
    const tn = (id: string) => { const t = this.s.teachers.find((x) => x.id === id); return t?.display || t?.name || ""; };
    const nexts = ks.flatMap((k) => k.lessons.flatMap((ls) => { const sl = live.flatMap(d => this.parentSlots(ls,d)).find(x => !this.cx(x.teacherId, x.date, x)); return sl ? [{ child: k.name, childId: k.id, what: lessonName(sl), teacher: tn(sl.teacherId), when: `${longDate(sl.date)}, ${sl.time.slice(0, 5)}`, where: roomText(this.roomOfSlot(sl, sl.date)) }] : []; }));
    const todayCx = this.cx(sl.teacherId, config.demoDate, this.derive(sl, config.demoDate));
    return {
      family: this.session()?.name ?? "The Example Family", child: joinNames(ks.map((k) => k.name)),
      nextLesson: nexts[0] ?? { child: "", what: "", when: "", where: "" },
      nextLessons: nexts,
      history: [{ date: shortDate(config.demoDate), status: todayCx ? "cancelled" as Status : visible, note: todayCx ? (todayCx.reason || "No lesson.") : todayNote || (visible ? "" : "Not marked yet.") }, ...(OVERRIDE ? [] : HISTORY)],
      notes: [],
      noteList: this.parentNotes(ks),
      futureDates: this.s.timetableChanges ? [...new Set(ks.flatMap(k => this.futurePupilDates(k)))] : FUTURE,
      cancelledDates: live.map((d) => ({ d, c: this.cx(sl.teacherId, d, this.derive(sl, d)) })).filter((x) => x.c).map((x) => ({ date: longDate(x.d), reason: x.c!.reason })),
      absenceReported: this.s.absences.some((a) => ids.includes(a.pupilId)),
      reportedDates: this.s.absences.filter((a) => ids.includes(a.pupilId)).map((a) => a.date),
      upcoming: live.flatMap((d) => {
        const rows: PortalView["upcoming"] = [];
        for (const k of ks) for (const ls of k.lessons.flatMap(slot=>this.parentSlots(slot,d))) { const cx = this.cx(ls.teacherId, d, ls);
        if (cx) rows.push({ date: longDate(d), kind: "cancelled", child: k.name, childId: k.id, reason: ks.some((o) => o.lessons.length > 1) || k.lessons.length > 1 ? `${lessonName(ls)}: ${cx.reason || "no lesson"}` : cx.reason }); }
        for (const a of this.s.absences) if (ids.includes(a.pupilId) && a.date === longDate(d)) rows.push({ date: longDate(d), kind: "absence", child: a.pupilName, childId: a.pupilId, reason: a.reason, id: a.id, changedAt: a.changedAt });
        return rows;
      }),
      reports: this.s.absences.filter((a) => ids.includes(a.pupilId)).filter((a) => this.canChange(a)).map((a) => ({
        id: a.id, pupilId: a.pupilId, child: a.pupilName, date: a.date, reason: a.reason, changedAt: a.changedAt,
        moveTo: (this.s.timetableChanges ? ks.filter(k => k.id === a.pupilId).flatMap(k => this.futurePupilDates(k)) : FUTURE).filter((d) => d === a.date || (!this.s.absences.some((x) => x.pupilId === a.pupilId && x.date === d) && !this.cancelledOn(d))),
      })),
      children: ks.map((k) => ({ id: k.id, name: k.name })),
    };
  }
  /** The room for a teacher on a date: the office entry if there is one, else the last known room (labelled "usual"), else TBC. */
  private roomOf(tid: string, date: string): { room: string; roomKind: "set" | "usual" | "tbc" } {
    const set = this.s.rooms?.[`${tid}|${date}`] ?? ROOM_SET[`${tid}|${date}`];
    if (set) return { room: set, roomKind: "set" };
    const usual = this.usualRoom(tid, date);
    return usual ? { room: usual, roomKind: "usual" } : { room: "Room TBC", roomKind: "tbc" };
  }
  private usualRoom(tid: string, date: string): string {
    const all = { ...ROOM_SET, ...(this.s.rooms ?? {}) };
    const last = Object.keys(all).filter((k) => k.startsWith(tid + "|") && k.slice(tid.length + 1) <= date).sort().pop();
    if (last) return all[last];
    const r = this.s.teachers.find((t) => t.id === tid)?.room ?? "";
    return /tbc/i.test(r) ? "" : r;
  }
  /** A class has one room per date. Stored as "class:<name>|<date>" next to the teacher rooms. */
  private classRoomOf(label: string, date: string): { room: string; roomKind: "set" | "usual" } | null {
    const all = { ...ROOM_SET, ...(this.s.rooms ?? {}) }, pre = `class:${label}|`;
    if (all[pre + date]) return { room: all[pre + date], roomKind: "set" };
    // A kindergarten group without its own override inherits its teacher team's room.
    const team = this.kgTeams(date).find((t) => t.labels.includes(label));
    if (team) {
      const tk = `${team.key}|`;
      if (all[tk + date]) return { room: all[tk + date], roomKind: "set" };
      const tlast = Object.keys(all).filter((k) => k.startsWith(tk) && k.slice(tk.length) <= date).sort().pop();
      if (tlast) return { room: all[tlast], roomKind: "usual" };
    }
    const last = Object.keys(all).filter((k) => k.startsWith(pre) && k.slice(pre.length) <= date).sort().pop();
    return last ? { room: all[last], roomKind: "usual" } : null;
  }
  /** The room for one lesson: a group class uses its own class room when there is one, else the teacher's room. */
  private roomOfSlot(sl: Slot, date: string): { room: string; roomKind: "set" | "usual" | "tbc" } {
    return (sl.kind === "group" && sl.group ? this.classRoomOf(classLabel(sl.group), date) : null) ?? this.roomOf(sl.teacherId, date);
  }
  /** A teacher's room for a day. Each lesson has its own room (a class has its class room), so a day with different rooms lists each one. */
  private dayRoom(tid: string, date: string, slots: Slot[]): { room: string; roomKind: "set" | "usual" | "tbc" } {
    if (!slots.length) return this.roomOf(tid, date);
    const per = slots.map((x) => this.roomOfSlot(x, date)), rooms = [...new Set(per.map((r) => r.room))];
    if (rooms.length === 1) return per[0];
    const real = rooms.filter((r) => r !== "Room TBC");
    const shown = per.filter((r) => real.includes(r.room));
    return { room: (real.length ? real : rooms).join(", "), roomKind: shown.every((r) => r.roomKind === "set") ? "set" : "usual" };
  }
  /** Kindergarten groups taught by one teacher share one room each week (the room finder lists one room per KG teacher team). A KG class shared by two teachers keeps its own row, like a choir. */
  private kgTeams(date: string): { key: string; name: string; labels: string[] }[] {
    const kg = (l: string) => /^Kindergarten\b/i.test(l);
    const byClass = new Map<string, Set<string>>();
    for (const t of this.s.teachers) for (const x of this.mySlots(t.id, date)) {
      if (x.kind !== "group" || !x.group) continue;
      const l = classLabel(x.group); if (!kg(l)) continue;
      if (!byClass.has(l)) byClass.set(l, new Set()); byClass.get(l)!.add(t.id);
      if (/\(shared with .+\)$/.test(x.group)) byClass.get(l)!.add("shared:" + x.group);
    }
    const teams = new Map<string, string[]>();
    for (const [l, tids] of byClass) if (tids.size === 1) { const tid = [...tids][0]; teams.set(tid, [...(teams.get(tid) ?? []), l]); }
    return [...teams].map(([tid, labels]) => {
      const t = this.s.teachers.find((x) => x.id === tid)!;
      const suffixes = labels.map((l) => l.match(/^Kindergarten Group (.+)$/i)?.[1]).filter(Boolean) as string[];
      const name = suffixes.length === labels.length ? `Kindergarten Groups ${joinNames(suffixes)} (${t.name})` : `Kindergarten groups (${t.name})`;
      return { key: `kg:${tid}`, name, labels: labels.sort() };
    });
  }
  /** Group classes on a date, one per class name, with every teacher who takes it. */
  private classesOn(date: string): { label: string; teachers: string[] }[] {
    const m = new Map<string, Set<string>>();
    for (const t of this.s.teachers) for (const x of this.mySlots(t.id, date)) {
      if (x.kind !== "group" || !x.group) continue;
      const l = classLabel(x.group); if (!m.has(l)) m.set(l, new Set()); m.get(l)!.add(t.name); for (const o of (x.group.match(/\(shared with (.*)\)$/)?.[1] ?? "").split(/,\s*/).filter(Boolean)) m.get(l)!.add(o); // a class shared with another teacher lists both
    }
    return [...m].map(([label, ts]) => ({ label, teachers: [...ts] })).sort((x, y) => x.label.localeCompare(y.label));
  }
  async rooms(date?: string): Promise<RoomWeek> {
    this.need("office");
    const dates = DATES.filter((d) => whenOf(d) !== "past").map((d) => ({ iso: d, label: longDate(d) }));
    const d = date && dates.some((x) => x.iso === date) ? date : dates[0].iso;
    const val = (k: string) => this.s.rooms?.[`${k}|${d}`] ?? ROOM_SET[`${k}|${d}`] ?? "";
    // A teacher who only takes a group class that day is listed under the class, not by name.
    const classOnly = (tid: string) => { const sl = this.mySlots(tid, d); return sl.length > 0 && sl.every((x) => x.kind === "group"); };
    const teams = this.kgTeams(d), teamed = new Set(teams.flatMap((t) => t.labels));
    const rows: RoomWeek["rows"] = [
      ...this.s.teachers.filter((t) => !classOnly(t.id)).map((t) => ({ teacherId: t.id, name: t.name, room: val(t.id), usual: this.usualRoom(t.id, d) })),
      ...teams.flatMap((t) => {
        const usuals = t.labels.map((l) => this.classRoomOf(l, d)?.room ?? "");
        const common = (a: string[]) => (a.every((x) => x === a[0]) ? a[0] : "");
        return [{ teacherId: t.key, name: t.name, room: val(t.key), usual: val(t.key) || common(usuals) },
          ...t.labels.map((l) => ({ teacherId: `class:${l}`, name: l, room: val(`class:${l}`), usual: this.classRoomOf(l, d)?.room ?? "", kgChildOf: t.key }))];
      }),
      ...this.classesOn(d).filter((c) => !teamed.has(c.label)).map((c) => ({ teacherId: `class:${c.label}`, name: `${c.label} (${c.teachers.join(", ")})`, room: val(`class:${c.label}`), usual: this.classRoomOf(c.label, d)?.room ?? "" }))
    ];
    return { date: d, dates, rows };
  }
  async setRooms(date: string, rooms: Record<string, string>) {
    requireTourWritable();
    const me = this.need("office");
    this.s.rooms ??= {};
    const changed: string[] = [];
    // A KG team box stores one team value; every one of that teacher's kindergarten groups inherits it at read time.
    // An explicit group box stores a per-group override that wins over the team value; a blank group box clears the override.
    const apply = (key: string, raw: string, name: string) => {
      const v = raw.trim().slice(0, 60), k = `${key}|${date}`, was = this.s.rooms![k] ?? "";
      if (v === was) return;
      if (v) this.s.rooms![k] = v; else delete this.s.rooms![k];
      changed.push(`${name} ${v || "cleared"}`);
    };
    for (const t of this.kgTeams(date)) if (t.key in rooms) apply(t.key, rooms[t.key], t.name);
    const targets = [...this.s.teachers.map((t) => ({ key: t.id, name: t.name })), ...this.classesOn(date).map((c) => ({ key: `class:${c.label}`, name: `${c.label} (${c.teachers.join(", ")})` }))];
    for (const t of targets) {
      if (!(t.key in rooms)) continue;
      apply(t.key, rooms[t.key], t.name);
    }
    if (changed.length) { this.logChange(me.name, `set rooms for ${shortDate(date)}: ${changed.join(", ")}`); this.save(); }
  }
  /** The parent's children. The demo family has one; the second demo login (two-child family) adds a sibling from the same teacher's list. */
  private kids(): { id: string; name: string; slot: Slot; lessons: Slot[]; sib: boolean }[] {
    const me = this.need("parent");
    const fam = this.famOf(me.userId);
    if (fam?.length) return fam.flatMap((id) => { const ls = this.s.slots.filter((x) => x.pupilId === id && x.date === config.demoDate && !x.id.startsWith("add-")).sort((a, b) => a.time.localeCompare(b.time)); const sl = ls.find((x) => x.kind === "instrument") ?? ls[0]; return sl ? [{ id, name: sl.title, slot: sl, lessons: ls, sib: false }] : []; });
    const sl = this.s.slots.find((x) => x.pupilId === PORTAL_PUPIL)!;
    const out = [{ id: PORTAL_PUPIL, name: PORTAL_NAME, slot: sl, lessons: [sl], sib: false }];
    if (me.userId === "par-example-2") {
      const sb = this.s.slots.find((x) => x.teacherId === sl.teacherId && x.pupilId && x.pupilId !== PORTAL_PUPIL && x.date === config.demoDate && !x.id.startsWith("add-"));
      if (sb) out.push({ id: sb.pupilId!, name: sb.title, slot: sb, lessons: [sb], sib: true });
    }
    return out;
  }
  private futurePupilDates(kid: {lessons: Slot[]}) {
    return this.lesDates().filter(d => d > config.demoDate && kid.lessons.some(slot => this.parentSlots(slot,d).length > 0)).map(longDate);
  }
  private parentSlots(base: Slot, date: string) {
    const standard = DATES.includes(date) ? [this.effectiveSlot(this.derive(base,date))].filter(sl => sl.date === date) : [];
    const moved = Object.values(this.s.timetableChanges ?? {}).filter(x => x.date === date && x.slot.id.startsWith(`${base.id}@`) && !standard.some(s => s.id === x.slot.id));
    return standard.concat(moved.map(x => this.effectiveSlot(x.slot)));
  }
  async timetable(): Promise<TimetableView> {
    const ks = this.kids();
    const lessons = ks.flatMap((k) => this.lesDates().filter((d) => whenOf(d) !== "past").flatMap((d) => k.lessons.flatMap((base) => this.parentSlots(base,d).map((sl) => {
      const t = this.s.teachers.find((x) => x.id === sl.teacherId);
      const cx = this.cx(sl.teacherId, d, sl);
      const ab = this.s.absences.find((a) => a.pupilId === k.id && a.date === longDate(d));
      return { iso: d, date: longDate(d), day: fmtDate(d, {weekday:"long"}), time: sl.time, what: lessonName(sl), teacher: t?.display || t?.name || "", ...this.roomOfSlot(sl, d), child: k.name, childId: k.id, when: whenOf(d) as "today" | "future",
        state: (cx ? "cancelled" : ab ? "absence" : "on") as "on" | "cancelled" | "absence", reason: cx?.reason ?? ab?.reason };
    }))));
    return { children: ks.map((k) => ({ id: k.id, name: k.name })), lessons };
  }
  async register(): Promise<RegisterView[]> {
    const shortD = (iso: string) => fmtDate(iso, { weekday: "short", month: "short" });
    const toCome: Record<string, number> = {};
    for (const t of TERMS) toCome[t.id] = DATES.filter((d) => whenOf(d) === "future" && d >= t.from && d <= t.to).length;
    const hash = (t: string) => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
    const GROUP_NOTES: Record<string, string> = { present: "", late: "Arrived a few minutes in; joined the singing straight away.", absent: "" };
    return this.kids().flatMap((k) => k.lessons.map((ls) => {
      const m = this.s.marks[ls.id];
      const todayNote = "";
      const h = hash(k.id);
      // Fictional history. Group lessons get their own pattern per child; the sibling's differs so two registers are not identical.
      const past = PAST.map(([iso, status, note], i) => ls.kind === "group" ? [iso, status === "cancelled" ? status : (h + i) % 7 === 0 ? "late" : (h + i) % 11 === 0 ? "absent" : "present", status === "cancelled" ? note : GROUP_NOTES[(h + i) % 7 === 0 ? "late" : "present"]] as [string, Status, string]
        : k.id !== PORTAL_PUPIL && !k.sib ? [iso, status, status === "present" || status === "late" ? ALT_NOTES[(h + i) % ALT_NOTES.length] : note] as [string, Status, string]
        : k.sib ? [iso, status === "cancelled" ? status : iso === "2026-11-14" || iso === "2026-09-12" ? "late" : "present", status === "cancelled" ? note : ""] as [string, Status, string] : [iso, status, note] as [string, Status, string]);
      const cxOf = (iso: string) => this.cx(ls.teacherId, iso, this.derive(ls, iso));
      const rows = [...past.map(([iso, status, note]) => { const c = cxOf(iso); return { iso, date: shortD(iso), status: c ? "cancelled" as Status : status, note: c ? c.reason : note }; }),
        (() => { const c = cxOf(config.demoDate); return { iso: config.demoDate, date: shortD(config.demoDate), status: (c ? "cancelled" : m?.status ?? null) as Status | null, note: c ? c.reason : todayNote }; })()];
      return { child: k.name, childId: k.id, lesson: lessonName(ls), terms: TERMS, rows, toCome };
    }));
  }
  async reportAbsence(dates: string[], reason: string, pupilIds?: string[]) {
    requireTourWritable();
    const mine = this.kids();
    const kids = (pupilIds?.length ? pupilIds : [mine[0].id]).filter((id) => mine.some((k) => k.id === id));
    for (const id of kids) for (const date of new Set(dates)) {
      if (!(this.s.timetableChanges ? this.futurePupilDates(mine.find(k=>k.id===id)!) : FUTURE).includes(date)) continue;
      if (this.s.absences.some((x) => x.pupilId === id && x.date === date)) continue;   // already reported
      const rep: AbsenceReport = { id: crypto.randomUUID(), pupilId: id, pupilName: mine.find((k) => k.id === id)!.name, date, reason: reason.trim(), at: clock() };
      this.s.absences.push(rep); this.notify("new", rep); this.logChange(`${this.session()?.name ?? "Parent"} (parent)`, `reported ${rep.pupilName} absent on ${rep.date.replace(/^\w+ /, "")}`);
    }
    this.save();
  }

  /** Reports can be changed until the register for that lesson opens, so only future dates. No time-of-day cutoff in this demo. */
  private canChange(a: AbsenceReport): boolean {
    const iso = this.lesDates().find((d) => longDate(d) === a.date);
    return !!iso && whenOf(iso) === "future";
  }
  private cancelledOn(date: string): boolean {
    const iso = this.lesDates().find((d) => longDate(d) === date);
    const sl = this.s.slots.find((x) => x.pupilId === PORTAL_PUPIL);
    return !!(iso && sl && this.parentSlots(sl,iso).some(x=>this.cx(x.teacherId,iso,x)));
  }
  async updateAbsence(id: string, change: { date?: string; reason?: string; pupilId?: string }) {
    requireTourWritable();
    this.need("parent");
    const a = this.s.absences.find((x) => x.id === id);
    if (!a) throw new Error("That absence report is no longer there.");
    if (!this.canChange(a)) throw new Error("That lesson's register has opened, so the report can't be changed here. Please contact the office.");
    const date = change.date ?? a.date, pupilId = change.pupilId ?? a.pupilId;
    const kid = this.kids().find((k) => k.id === pupilId);
    if (!kid) throw new Error("That child is not on this account.");
    if (!(this.s.timetableChanges ? this.futurePupilDates(kid) : FUTURE).includes(date)) throw new Error("Pick a future lesson date.");
    if (this.cancelledOn(date)) throw new Error("There is no lesson on that date.");
    if (this.s.absences.some((x) => x.id !== id && x.pupilId === pupilId && x.date === date)) throw new Error("An absence is already reported for that date.");
    const reason = (change.reason ?? a.reason).trim();
    if (date === a.date && reason === a.reason && pupilId === a.pupilId) return;
    const oldDate = a.date;
    a.date = date; a.reason = reason; a.pupilId = pupilId; a.pupilName = kid.name; a.changedAt = clock();
    this.notify("changed", a, oldDate); this.logChange(`${this.session()?.name ?? "Parent"} (parent)`, `changed the absence for ${a.pupilName} from ${oldDate.replace(/^\w+ /, "")} to ${a.date.replace(/^\w+ /, "")}`);
    this.save();
  }
  async withdrawAbsence(id: string) {
    requireTourWritable();
    this.need("parent");
    const a = this.s.absences.find((x) => x.id === id);
    if (!a) return;
    if (!this.canChange(a)) throw new Error("That lesson's register has opened, so the report can't be removed here. Please contact the office.");
    this.s.absences = this.s.absences.filter((x) => x.id !== id);
    this.notify("removed", a); this.logChange(`${this.session()?.name ?? "Parent"} (parent)`, `removed the absence for ${a.pupilName} on ${a.date.replace(/^\w+ /, "")}`);
    this.save();
  }

  // ---- notifications to teachers (the email is only logged on the test site, never sent) ----
  private shortDay(iso: string) { return fmtDate(iso, { weekday: "short", month: "short" }); }
  private notify(kind: Notice["kind"], a: AbsenceReport, oldDate?: string) {
    const seen = new Set<string>();
    for (const sl of this.s.slots.filter((x) => x.pupilId === a.pupilId && x.date === config.demoDate && !x.id.startsWith("add-"))) { if (seen.has(sl.teacherId)) continue; seen.add(sl.teacherId); this.notifyOne(kind, a, sl, oldDate); }
  }
  private notifyOne(kind: Notice["kind"], a: AbsenceReport, sl: Slot, oldDate?: string) {
    const t = this.s.teachers.find((x) => x.id === sl.teacherId);
    if (!t) return;
    const iso = this.lesDates().find((d) => longDate(d) === a.date);
    const day = iso ? this.shortDay(iso) : a.date;
    const phrase = kind === "new" ? `new absence: ${day}` : kind === "removed" ? "absence removed" : oldDate && oldDate !== a.date ? `absence changed to ${day}` : "absence reason changed";
    const what = sl.kind === "group" ? (sl.group ?? "Group class").replace(/ \(shared with.*\)$/, "") : "Individual lesson";
    this.s.notices ??= [];
    const temail = [...DEMO_ACCOUNTS, ...this.s.accounts].find((x) => x.session.userId === t.id)?.email ?? "";
    const pr = this.s.profiles[temail]?.prefs ?? { absenceEmail: true, inApp: true };
    const n: Notice & { teacherId: string } = { id: crypto.randomUUID(), teacherId: t.id, kind, title: `${a.pupilName} - ${phrase}`, detail: `${what} ${sl.time}`, at: Date.now(), dateIso: iso, read: false };
    if (pr.inApp) this.s.notices = [n, ...this.s.notices];
    const mine = this.s.notices.filter((x) => x.teacherId === t.id);
    if (mine.length > 50) this.s.notices = this.s.notices.filter((x) => x.teacherId !== t.id || mine.indexOf(x) < 50);
    const first = t.name.split(" ")[0];
    const was = oldDate && oldDate !== a.date ? ` It was ${oldDate}.` : "";
    const body = kind === "new" ? `Hello ${first}, the family of ${a.pupilName} has reported an absence on ${a.date}. Reason: ${a.reason || "none given"}.`
      : kind === "removed" ? `Hello ${first}, the family of ${a.pupilName} has removed the absence they reported for ${a.date}, so ${a.pupilName} is expected.`
      : `Hello ${first}, the family of ${a.pupilName} has changed an absence report. It is now ${a.date}.${was} Reason: ${a.reason || "none given"}.`;
    if (pr.absenceEmail) this.s.emails.push({ id: crypto.randomUUID(), slotId: "portal", teacherName: "Portal", to: t.name, subject: `Absence ${kind === "new" ? "reported" : kind === "removed" ? "removed" : "changed"}: ${a.pupilName}, ${day}`, at: clock(), bodyText: body + " This is an automatic message." });
  }
  async notices(): Promise<Notice[]> {
    const me = this.session(); if (!me || me.role !== "teacher") return [];
    return (this.s.notices ?? []).filter((n) => n.teacherId === me.userId).slice(0, 50).map(({ teacherId: _t, ...n }) => n);
  }
  async markNoticesRead(ids?: string[]) {
    if (tourReadOnly()) return;
    const me = this.session(); if (!me || me.role !== "teacher") return;
    let ch = false;
    for (const n of this.s.notices ?? []) if (n.teacherId === me.userId && !n.read && (!ids || ids.includes(n.id))) { n.read = true; ch = true; }
    if (ch) this.save();
  }

  // ---- profile ----
  private acct(email: string) { return this.s.accounts.find((x) => x.email === email); }
  async profile(): Promise<Profile> {
    const s = this.session(); if (!s) throw new Error("Not signed in");
    const tc = s.role === "teacher" ? this.s.teachers.find((x) => x.id === s.userId) : undefined;
    return { name: s.name, email: s.email, phone: this.s.profiles[s.email]?.phone ?? "", role: s.role, firstName: s.firstName, displayName: tc?.display, prefs: s.role === "teacher" ? (this.s.profiles[s.email]?.prefs ?? { absenceEmail: true, inApp: true }) : undefined };
  }
  async updateProfile(c: { name: string; phone: string; firstName?: string; displayName?: string }): Promise<Profile> {
    requireTourWritable();
    const s = this.session(); if (!s) throw new Error("Not signed in");
    const name = c.name.trim(), phone = c.phone.trim();
    if (!name) throw new Error("Enter your name.");
    if (name.length > 60) throw new Error("That name is too long.");
    if (phone && !/^[0-9 +()-]{7,20}$/.test(phone)) throw new Error("Enter a phone number with digits only, for example 07700 900123.");
    let next: Session = { ...s, name };
    if (s.role === "parent" && c.firstName !== undefined) {
      const fn = c.firstName.trim();
      if (fn.length > 30) throw new Error("That first name is too long.");
      next = { ...next, firstName: fn || undefined };
    }
    this.s.profiles[s.email] = { ...this.s.profiles[s.email], phone };
    const own = this.acct(s.email); if (own) own.session = next;
    let shownChanged = false;
    if (s.role === "teacher") { const tc = this.s.teachers.find((x) => x.id === s.userId); if (tc) { tc.name = name; if (c.displayName !== undefined) { const dn = c.displayName.trim(); if (dn.length > 40) throw new Error("That display name is too long."); shownChanged = (tc.display ?? "") !== dn; tc.display = dn || undefined; } } }
    localStorage.setItem(this.sessKey(), JSON.stringify(next));
    this.logChange(`${name}${s.role === "parent" ? " (parent)" : ""}`, shownChanged ? "updated their profile details and the name parents see" : "updated their profile details");
    this.save();
    return this.profile();
  }
  async updatePrefs(p: { absenceEmail: boolean; inApp: boolean }) {
    requireTourWritable();
    const s = this.session(); if (!s || s.role !== "teacher") throw new Error("Not available.");
    const old = this.s.profiles[s.email]?.prefs ?? { absenceEmail: true, inApp: true };
    this.s.profiles[s.email] = { ...this.s.profiles[s.email], prefs: { absenceEmail: !!p.absenceEmail, inApp: !!p.inApp } };
    if (old.absenceEmail !== p.absenceEmail || old.inApp !== p.inApp) this.logChange(s.name, `changed their notification settings: absence emails ${p.absenceEmail ? "on" : "off"}, in-app alerts ${p.inApp ? "on" : "off"}`);
    this.save();
  }
  async changeInviteEmail(id: string, email: string) {
    requireTourWritable();
    const me = this.need("office");
    const i = this.s.invites.find((x) => x.id === id);
    if (!i) throw new Error("That person is no longer in the list.");
    const em = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new Error("Enter a valid email address.");
    if (em === i.email) return;
    if (DEMO_ACCOUNTS.some((a) => a.email === em) || this.s.accounts.some((a) => a.email === em) || this.s.invites.some((x) => x.id !== id && x.email === em && this.stateOf(x) === "pending")) throw new Error("That email address is already in use.");
    const old = i.email;
    if (i.state === "accepted") {
      const a = this.s.accounts.find((x) => x.email === old);
      if (a) { a.email = em; a.session = { ...a.session, email: em }; }
      if (this.s.profiles[old]) { this.s.profiles[em] = this.s.profiles[old]; delete this.s.profiles[old]; }
    }
    i.email = em;
    this.logChange(me.name, `changed the email for ${i.name} from ${old} to ${em}`);
    this.save();
  }
  async changePassword(current: string, next: string) {
    requireTourWritable();
    const s = this.session(); if (!s) throw new Error("Not signed in");
    const own = this.acct(s.email), demo = DEMO_ACCOUNTS.find((x) => x.email === s.email);
    const okNow = demo ? current === demo.password || (!!this.s.profiles[s.email]?.hash && await digest(current) === this.s.profiles[s.email].hash) : !!own && await digest(current) === own.hash;
    requireTourWritable();
    const who = `${s.name}${s.role === "parent" ? " (parent)" : ""}`;
    if (!okNow) { this.logChange(who, "tried to change their password but the current password was wrong"); this.save(); throw new Error("Your current password is not right."); }
    if (next.length < 10) throw new Error("Use at least 10 characters for the new password.");
    if (next === current) throw new Error("Choose a different password from the current one.");
    const h = await digest(next);
    requireTourWritable();
    if (own) own.hash = h; else this.s.profiles[s.email] = { ...this.s.profiles[s.email], hash: h };
    this.logChange(who, "changed their password");
    this.save();
  }

  // ---- onboarding (invites) ----
  private stateOf(i: Invite & { createdMs: number }): Invite["state"] {
    if (i.state === "pending" && Date.now() > i.createdMs + INVITE_DAYS * 86400000) return "expired";
    return i.state;
  }
  private pub(i: Invite & { createdMs: number }): Invite { const { createdMs: _c, ...rest } = i; return { ...rest, state: this.stateOf(i) }; }
  async createInvite(inp: InviteInput): Promise<Invite> {
    requireTourWritable();
    const me = this.need("office");
    const name = inp.name.trim(), email = inp.email.trim().toLowerCase();
    if (!name) throw new Error("Enter their name.");
    if (!EMAIL_RE.test(email)) throw new Error("Enter a valid email address.");
    if (DEMO_ACCOUNTS.some((a) => a.email === email) || this.s.accounts.some((a) => a.email === email)) throw new Error("That email address already has an account.");
    const ids = [...new Set(inp.childIds ?? [])];
    if (inp.role === "parent" && !ids.length) throw new Error("Choose at least one child for this family.");
    if (ids.length > 6) throw new Error("Choose up to 6 children for one invite.");
    for (const o of this.s.invites) if (o.email === email && this.stateOf(o) === "pending") o.state = "replaced";   // old link stops working, a newer one was made
    const token = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const kids = inp.role === "parent" ? ids.map((id) => ({ id, name: this.s.slots.find((x) => x.pupilId === id)?.title })).filter((k): k is { id: string; name: string } => !!k.name) : [];
    if (inp.role === "parent" && !kids.length) throw new Error("Choose at least one child for this family.");
    const firstName = inp.role === "parent" ? (inp.firstName ?? "").trim().slice(0, 30) || undefined : undefined;
    const inv = { id: crypto.randomUUID(), token, role: inp.role, name, email, firstName, children: kids.map((k) => k.name), childIds: kids.map((k) => k.id), state: "pending" as const, at: clock(), expires: `${INVITE_DAYS} days`, createdMs: Date.now() };
    this.s.invites.unshift(inv);
    this.logChange(me.name, `invited ${name} (${inp.role}) by link.`);
    this.save();
    return this.pub(inv);
  }
  /** Every teacher and family with where they are in sign-up. Built from accounts, invites and the pupil list. */
  async onboarding(): Promise<OnboardRow[]> {
    this.need("office");
    const accts = [...DEMO_ACCOUNTS, ...this.s.accounts].filter((a) => a.session.role !== "office");
    const login = (em: string) => this.s.logins?.[em];
    const invs = this.s.invites.map((i) => ({ i, st: this.stateOf(i) }));
    const rows: OnboardRow[] = [];
    const fromAccount = (a: { email: string; session: Session }): { status: OnboardStatus; when: string } => login(a.email) ? { status: "Logged in", when: `last sign-in ${login(a.email)}` } : { status: "Signed up", when: "no sign-in yet" };
    const fromInvite = (list: typeof invs): { status: OnboardStatus; when: string; inviteId?: string; email?: string } => {
      const live = list.filter((x) => !["revoked", "replaced"].includes(x.st));
      const x = live.find((y) => y.st === "accepted") ?? live.find((y) => y.st === "pending") ?? live[0];
      if (!x) return { status: "Not invited", when: list.length ? "link cancelled" : "" };
      if (x.st === "accepted") return { status: login(x.i.email) ? "Logged in" : "Signed up", when: login(x.i.email) ? `last sign-in ${login(x.i.email)}` : `signed up ${x.i.acceptedAt ?? ""}`, inviteId: x.i.id, email: x.i.email };
      if (x.st === "pending") return { status: "Invited", when: `link sent ${x.i.at}, expires in ${INVITE_DAYS} days`, inviteId: x.i.id, email: x.i.email };
      return { status: "Link expired", when: `link sent ${x.i.at}`, inviteId: x.i.id, email: x.i.email };
    };
    for (const t of this.s.teachers) {
      const a = accts.find((x) => x.session.role === "teacher" && (x.session.userId === t.id || x.session.name === t.name));
      const st = a ? fromAccount(a) : fromInvite(invs.filter((x) => x.i.role === "teacher" && x.i.name === t.name));
      rows.push({ key: "t:" + t.id, role: "teacher", name: t.name, detail: "Teacher", email: a?.email ?? (st as { email?: string }).email ?? "", status: st.status, when: st.when, inviteId: (st as { inviteId?: string }).inviteId, childIds: [] });
    }
    const pupils = new Map<string, string>();
    for (const x of this.s.slots) if (x.pupilId && !x.id.startsWith("add-")) pupils.set(x.pupilId, x.title);
    const used = new Set<string>();
    const fams = OVERRIDE?.families ?? {};
    const groups: { ids: string[]; acct?: (typeof accts)[number] }[] = [];
    for (const [uid, ids] of Object.entries(fams)) { groups.push({ ids, acct: accts.find((a) => a.session.userId === uid) }); ids.forEach((id) => used.add(id)); }
    for (const a of accts) if (a.session.role === "parent" && !groups.some((g) => g.acct === a)) { const inv = invs.find((x) => x.i.email === a.email); const ids = inv?.i.childIds ?? []; ids.forEach((id) => used.add(id)); groups.push({ ids, acct: a }); }
    for (const id of pupils.keys()) if (!used.has(id)) { const inv = invs.find((x) => !["revoked", "replaced"].includes(x.st) && x.i.childIds?.includes(id)); const ids = inv?.i.childIds ?? [id]; ids.forEach((k) => used.add(k)); groups.push({ ids }); }
    const seenG = new Set<string>();
    for (const g of groups) {
      const key = [...g.ids].sort().join(",");
      if (seenG.has(key) && !g.acct) continue;
      seenG.add(key);
      const names = g.ids.map((id) => pupils.get(id)).filter((n): n is string => !!n);
      const inv = invs.filter((x) => x.i.role === "parent" && x.i.childIds?.some((c) => g.ids.includes(c)));
      const st = g.acct ? fromAccount(g.acct) : fromInvite(inv);
      const last = names[0]?.split(" ").slice(-1)[0] ?? "";
      rows.push({ key: "f:" + key, role: "parent", name: g.acct?.session.name ?? inv.find((x) => !["revoked", "replaced"].includes(x.st))?.i.name ?? `${last} family`, detail: names.join(", "), email: g.acct?.email ?? (st as { email?: string }).email ?? "", status: st.status, when: st.when, inviteId: (st as { inviteId?: string }).inviteId, childIds: g.ids });
    }
    return rows;
  }
  async invites(): Promise<Invite[]> { this.need("office"); return this.s.invites.map((i) => this.pub(i)); }
  async invitePupils() {
    this.need("office");
    const seen = new Map<string, { name: string; parts: string[] }>();
    for (const x of this.s.slots) if (x.pupilId && x.date === config.demoDate && !x.id.startsWith("add-")) {
      const t = this.s.teachers.find((y) => y.id === x.teacherId)?.name ?? "";
      const part = x.kind === "group" ? (x.group ?? "Group class").replace(/ \(shared with.*\)$/, "") : "Individual lessons, " + t;
      const e = seen.get(x.pupilId) ?? { name: x.title, parts: [] };
      if (!e.parts.includes(part)) e.parts.push(part);
      seen.set(x.pupilId, e);
    }
    for (const p of this.s.localPupils ?? []) {
      const teacher = this.s.teachers.find(t => t.id === p.teacherId);
      seen.set(p.id, { name: p.name, parts: [teacher?.name ?? ""] });
    }
    const last = (n: string) => n.split(" ").slice(-1)[0];
    return [...seen].map(([id, v]) => ({ id, name: v.name, detail: v.parts.join(" and ") })).sort((a, b) => last(a.name).localeCompare(last(b.name)) || a.name.localeCompare(b.name));
  }
  async revokeInvite(id: string) {
    requireTourWritable();
    const me = this.need("office");
    const i = this.s.invites.find((x) => x.id === id);
    if (!i || this.stateOf(i) !== "pending") return;
    i.state = "revoked";
    this.logChange(me.name, `cancelled the invite for ${i.name}`);
    this.save();
  }
  async inviteInfo(token: string): Promise<InviteInfo> {
    const i = this.s.invites.find((x) => x.token === token);
    if (!i) return { state: "missing" };
    const st = this.stateOf(i);
    return st === "pending" ? { state: st, role: i.role, name: i.name, email: i.email, children: i.children } : { state: st, role: i.role };
  }
  async acceptInvite(token: string, password: string) {
    requireTourWritable();
    const i = this.s.invites.find((x) => x.token === token);
    if (!i) throw new Error("This link is not valid. Ask the office for a new one.");
    const st = this.stateOf(i);
    if (st === "accepted") throw new Error("This link has already been used. Sign in instead.");
    if (st !== "pending") throw new Error("This link has expired or was cancelled. Ask the office for a new one.");
    if ((i.role === "parent") !== (this.kind === "parents")) throw new Error("This link is for the " + (i.role === "parent" ? "parent" : "staff") + " site.");
    if (password.length < 10) throw new Error("Use at least 10 characters.");
    const userId = (i.role === "teacher" ? "t-" : "par-") + i.token.slice(0, 8);
    const hash = await digest(password);
    requireTourWritable();
    if (i.role === "teacher") this.s.teachers.push({ id: userId, name: i.name, room: "Room TBC" });
    const session: Session = { userId, role: i.role, name: i.name, email: i.email, ...(i.role === "parent" && i.firstName ? { firstName: i.firstName } : {}) };
    this.s.accounts.push({ email: i.email, hash, session });
    i.state = "accepted"; i.acceptedAt = clock(); (this.s.logins ??= {})[i.email] = `${shortDate(realToday())} ${clock()}`;
    this.logChange(i.name, `accepted their invite and set a password (${i.role})`);
    this.save();
    localStorage.setItem(this.sessKey(), JSON.stringify(session));
  }
}
