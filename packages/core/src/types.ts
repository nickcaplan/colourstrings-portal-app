import type { Status } from "./statuses";

export type Role = "office" | "teacher" | "parent";
/** Roles a staff member can hold. One person can hold several. Teacher and Assistant use the teacher view; Director and Office use the office view. */
export const HELD_ROLES = ["teacher", "assistant", "director", "office", "parent"] as const;
export type HeldRole = (typeof HELD_ROLES)[number];
export const HELD_ROLE_LABEL: Record<HeldRole, string> = { teacher: "Teacher", assistant: "Assistant", director: "Director", office: "Office", parent: "Parent" };
/** Heads of Department as on the current admin site: one title per person, a mail alias (set up off site by IT), and the subjects it covers. */
export const HOD_DEPARTMENTS = [
  { key: "Piano", title: "Head of Piano", subjects: "Piano", alias: "piano" },
  { key: "Flute", title: "Head of Flute", subjects: "Flute", alias: "flute" },
  { key: "Violin", title: "Head of Violin", subjects: "Violin, Viola", alias: "violin" },
  { key: "Cello", title: "Head of Cello", subjects: "Cello, Double Bass", alias: "cello" },
  { key: "Guitar", title: "Head of Guitar", subjects: "Guitar", alias: "guitar" },
  { key: "Kindergarten", title: "Head of Kindergarten", subjects: "Kindergarten", alias: "kindergarten" },
] as const;
export interface StaffRoleRow { localDepartment?: string; id: string; name: string; held: HeldRole[]; hod: string; /** Pupil ids this person is a parent of. */ children: string[] }
export interface Session { userId: string; /** The view you are in now. */ role: Role; /** Roles this person holds (staff only). */ held?: HeldRole[]; /** Head of Department title, if any. */ hodTitle?: string; name: string; email: string; /** Parents: the parent's own first name, set on the invite and editable on the profile page. Shown beside the avatar on desktop. */ firstName?: string }

export interface SlotView {
  slotId: string;
  time: string;
  title: string;          // pupil name for instrument lessons, class name for groups
  kind: "instrument" | "group";
  pupilId?: string;
  group?: string;         // class name for group lessons; each child has their own row and mark
  status: Status | null;  // null = not marked yet (nothing is assumed)
  hasNote: boolean;
  /** The note on this pupil lesson, when there is one (for editing). */
  note?: { id: string; text: string; shared: boolean };
  emailed: boolean;
  messageSaved?: boolean;
  classMessageSaved?: boolean;
  cancelled?: boolean;    // this lesson (or its class) is cancelled for the date
}
export interface AbsenceReport { id: string; pupilId: string; pupilName: string; date: string; reason: string; at: string; changedAt?: string }
export interface EmailLogRow { id: string; teacherName: string; to: string; subject: string; at: string; /** Replies in the thread, from families and the teacher. */ replies?: number; /** Safe HTML (bold, italic, list, link only) and its plain-text version. */ bodyHtml?: string; bodyText?: string }

export interface DateChip { iso: string; label: string; when: "past" | "today" | "future"; cancelled: boolean; old: boolean; /** Past dates only: some lesson that was running has no mark. */ incomplete?: boolean }
export interface TeacherDay {
  date: string;
  when: "past" | "today" | "future";
  dates: DateChip[];
  cancelled: { reason: string } | null;   // this teacher cancelled this date (future dates only)
  canEdit: boolean;                       // false for dates older than 4 weeks (office only) and for future dates
  groupNames: string[];                   // this teacher's classes, for the cancel form
  pupils: { id: string; name: string }[]; // this teacher's own pupils, for the add-a-lesson form
  partCancels: { key: string; label: string; reason: string; email: boolean }[];
  /** This teacher's class notes on this date, by class name. */
  classNotes: Record<string, { id: string; text: string; shared: boolean }>;
  teacherName: string;
  /** Teacher Home: the line under their name, e.g. "Piano · Head of Department". Omitted when nothing is known. */
  roleLine?: string;
  room: string;
  left: number;           // lessons not marked yet
  lastSaved: string | null;
  slots: SlotView[];
  absenceAlerts: AbsenceReport[];
}
export interface TeacherTimetableDate {
  iso: string; label: string; when: "past" | "today" | "future";
  lessons: number;                 // lessons that are on (not cancelled)
  span: string;                    // "08:30 - 15:15", empty when nothing is on
  room: string; roomKind: "set" | "usual" | "tbc";
  state: "on" | "cancelled" | "part"; reason: string;
  breakAfter?: string;             // Saturdays with no lessons before the next date, for example "26 Dec, 2 Jan"
}
export interface TeacherTimetable {
  teacherName: string; usualRoom: string;
  weekly: { time: string; title: string; kind: "instrument" | "group"; group?: string; pupils?: number }[];   // the same every lesson day
  dates: TeacherTimetableDate[];
}
export interface OverviewRow {
  teacherId: string; teacher: string; lessons: string; marked: number; total: number;
  state: "ok" | "part" | "none"; stateText: string; lastSaved: string;
}
export interface UpcomingAbsence extends AbsenceReport { teacher: string }
export const AUDIT_CATS = ["Registers", "Cancellations", "Absences", "Notes", "Rooms", "Lessons", "Emails", "Invites", "Reports", "Accounts"] as const;
export type AuditCat = (typeof AUDIT_CATS)[number];
/** One audited action. `ts` is epoch ms, `cat` the category filter, `role` who did it. Never carries note text. */
export interface AuditEntry { at: string; who: string; what: string; ts?: number; cat?: AuditCat; role?: "office" | "teacher" | "parent" | "" }
export interface Overview {
  date: string; rows: OverviewRow[]; absences: UpcomingAbsence[]; emails: EmailLogRow[];
  cancellations: { date: string; teacher: string; reason: string; scope: string; emailRequested: boolean }[];
  audit: AuditEntry[];
  departments: { name: string; head: string; lessons: number }[];
  teachers: { id: string; name: string }[];
  totalTeachers: number;
  pastDates: { iso: string; label: string }[];
}
export interface OverviewFilter { teacherId?: string; dept?: string; status?: "all" | "incomplete" | "complete" }

export interface PortalView {
  /** Every shared note for the family, newest first. */
  noteList: ParentNote[];
  family: string;
  child: string;
  nextLesson: { child: string; what: string; when: string; where: string };
  /** One per child. `where` says "X (expected)" when the office has not set this week's room. */
  nextLessons: { child: string; childId: string; what: string; teacher: string; when: string; where: string }[];
  history: { date: string; status: Status | null; note: string }[];
  notes: { when: string; teacher: string; text: string }[];
  futureDates: string[];
  cancelledDates: { date: string; reason: string }[];
  absenceReported: boolean;
  reportedDates: string[];
  /** Upcoming dates that have something on them: an absence the family reported, or a lesson the teacher cancelled. In date order. */
  upcoming: { date: string; kind: "absence" | "cancelled"; child: string; childId?: string; reason: string; id?: string; changedAt?: string }[];
  /** Reported absences the family can still change, with the dates they could move to. */
  reports: { id: string; pupilId: string; child: string; date: string; reason: string; changedAt?: string; moveTo: string[] }[];
  children: { id: string; name: string }[];
}

export interface Notice { id: string; kind: "new" | "changed" | "removed"; /** Bold notification title. */ title: string; /** Second line: lesson and time. */ detail: string; /** When it happened (ms since 1970). */ at: number; /** Register date to open (YYYY-MM-DD), when there is one. */ dateIso?: string; read: boolean }
/** One lesson on the parent's timetable. */
export interface TimetableLesson { iso: string; date: string; day: string; time: string; what: string; teacher: string; room: string; /** "set" = the office entered this week's room; "usual" = last known room, may have moved; "tbc" = nothing known. */ roomKind: "set" | "usual" | "tbc"; child: string; childId: string; when: "today" | "future"; state: "on" | "cancelled" | "absence"; reason?: string }
export interface TimetableView { children: { id: string; name: string }[]; lessons: TimetableLesson[] }
export interface RegisterTerm { id: string; label: string; from: string; to: string }
export interface RegisterRow { iso: string; date: string; status: Status | null; note: string }
/** Read-only attendance for one child. Only marks a teacher has saved appear; a note only when it is shared. */
export interface RegisterView { child: string; childId: string; /** What the register is for, e.g. "Piano" or "Kindergarten Group 1". */ lesson: string; terms: RegisterTerm[]; rows: RegisterRow[]; /** Lessons still to come, by term id. */ toCome: Record<string, number> }
/** Office: rooms for one lesson date. `room` is what the office set for that date; `usual` is the last known room. */
export interface RoomWeek { date: string; dates: { iso: string; label: string }[]; rows: { teacherId: string; name: string; room: string; usual: string; /** Set when this row is a single kindergarten group inside a teacher team row: the team row key. */ kgChildOf?: string }[] }
export interface NotifyPrefs { absenceEmail: boolean; inApp: boolean }
export interface Profile { name: string; email: string; phone: string; role: Role; firstName?: string; /** Teachers: the name parents see, if different from the full name. */ displayName?: string; prefs?: NotifyPrefs }
export type InviteState = "pending" | "accepted" | "revoked" | "replaced" | "expired";
export interface Invite { id: string; token: string; role: "teacher" | "parent"; name: string; email: string; /** Parent invites: every child the family can see, full names. */ children?: string[]; childIds?: string[]; firstName?: string; state: InviteState; at: string; acceptedAt?: string; expires: string }
export type OnboardStatus = "Not invited" | "Invited" | "Link expired" | "Signed up" | "Logged in";
export const ONBOARD_STATUSES: OnboardStatus[] = ["Not invited", "Invited", "Link expired", "Signed up", "Logged in"];
/** One teacher or family in the Onboarding list. `inviteId` is set when an invite exists. */
export interface OnboardRow { key: string; role: "teacher" | "parent"; name: string; detail: string; email: string; status: OnboardStatus; when: string; inviteId?: string; childIds: string[] }
export interface InviteInfo { state: InviteState | "missing"; role?: "teacher" | "parent"; name?: string; email?: string; children?: string[] }
export interface InviteInput { role: "teacher" | "parent"; name: string; email: string; childIds?: string[]; firstName?: string }

export interface AddLessonInput { date: string; time: string; pupilId: string }
export type CancelScope = { kind: "day" } | { kind: "lesson"; slotId: string } | { kind: "class"; group: string }
export interface NoteInput { slotId: string; text: string; shared: boolean; /** One note for the whole class of this lesson (group lessons only). */ wholeClass?: boolean }
/** One note in a list. Teachers get their own; the office gets everyone's, staff-only ones included. */
export interface NoteItem { id: string; kind: "pupil" | "class"; title: string; teacher: string; iso: string; date: string; text: string; shared: boolean; edited: boolean }
/** One shared note as a family sees it. Class notes list every child of the family who is in the class. */
export interface ParentNote { id: string; kind: "pupil" | "class"; childIds: string[]; childNames: string[]; label: string; teacher: string; iso: string; date: string; text: string }
/** End of year reports. Off: nobody sees them. Writing: teachers write. Published: families read them too. */
export type ReportStage = "off" | "writing" | "published";
export const REPORT_STAGES: ReportStage[] = ["off", "writing", "published"];
export interface ReportItem { key: string; pupilId: string; pupil: string; label: string; text: string }
export interface TeacherReports { stage: ReportStage; year: number; items: ReportItem[] }
/** Staff pupil page: what a teacher (own pupils) or the office sees about one pupil. */
export interface PupilPage {
  id: string; name: string;
  local?: boolean;
  dob: string;                                          // date of birth (fictional in the test data)
  since: string;                                        // when they started at Colourstrings
  last: { date: string; status: Status } | null;        // most recent marked lesson before today
  classes: string[];                                   // group classes within the viewer's scope
  teachers: { id: string; name: string }[];            // individual-lesson teachers within scope
  lessons: { time: string; title: string; group?: string; teacher: string; status: Status | null }[];   // this lesson day
  attendance: { attended: number; absent: number; marked: number };
  notes: { id: string; date: string; text: string; shared: boolean }[];
  reports: ReportItem[];                               // this cycle, for this pupil
  thread: { id: string; subject: string; at: string } | null;
  absences: { date: string; reason: string }[];        // upcoming
}
/** Staff teacher page: directory-level detail any staff member can see. */
export interface TeacherPage {
  id: string; name: string; department: string;
  classes: { name: string; teachers: { id: string; name: string }[] }[];
  lessons: { time: string; title: string; group?: string; pupilId?: string }[];   // this lesson day
  marked: number; total: number;
}
/** Parents: the teacher card behind a teacher's name. Only what this family shares with them. */
export interface ParentTeacherCard { id: string; name: string; children: string[]; classes: string[]; former: boolean }
export interface OfficeReports { stage: ReportStage; year: number; written: number; total: number; teachers: { name: string; written: number; total: number }[] }
export interface OfficeReportRow { key: string; pupil: string; label: string; teacher: string; at: string }
export interface ParentReport { id: string; child: string; label: string; teacher: string; year: number; text: string; /** An earlier year's report. Always shown to the family, since it was published then. */ past?: boolean }
/** One reply in a message thread. A family only ever sees its own side of a thread. */
export interface MsgItem { id: string; localOnly?: boolean; from: "teacher" | "parent"; name: string; text: string; textHtml?: string; at: string; ts: number; /** The family this reply is from or to (the parent login). */ familyId: string; /** Read by the person it is for. */ read: boolean; /** Email this becomes in the live system. */ mail?: MailInfo; /** The login that wrote it (parents). */ by?: string; /** Parent view: written by this login. */ mine?: boolean }
/** Who a message goes to. Real delivery slots in here later: one email per family, from the portal, naming the sender. */
export interface MailInfo { to: string; from: string; status: "queued" }
/** Teacher view: who they can address. Groups are their classes, pupils are their own pupils, dept is set for a Head of Department. */
export interface MessageAudience { groups: { key: string; label: string; pupilIds: string[] }[]; pupils: { id: string; name: string }[]; dept?: { label: string; pupilIds: string[] }; /** Office only: every family at the school. */ all?: { label: string; pupilIds: string[] } }
export interface ComposeInput { subject: string; body: string; bodyHtml?: string; /** "group:<key>", "pupils" or "dept". */ audience: string; /** Several at once: any mix of the above. Families are counted once. When set it replaces audience. */ audiences?: string[]; pupilIds?: string[] }
/** Parent view: a teacher of one of their children. */
export interface MessageTarget { teacherId: string; name: string; children: string[]; /** No child has lessons with them now. */ former?: boolean }
/** Parent view: a message from a teacher, with this family's replies. */
export interface Thread { id: string; localOnly?: boolean; subject: string; teacher: string; invoiceId?: string; at: string; ts: number; body: string; bodyHtml?: string; childNames: string[]; msgs: MsgItem[]; unread: boolean }
/** Teacher view: a message they sent, with each family's replies kept apart. */
export interface TeacherThread { id: string; subject: string; to: string; localOnly?: boolean; /** Office view: who sent it. */ teacher?: string; startedBy?: "teacher" | "parent"; at: string; ts: number; body: string; bodyHtml?: string; families: { familyId: string; name: string; msgs: MsgItem[]; unread: boolean }[] }
/** One-to-one Portal conversation, separate from family email threads. */
export interface ColleagueThread { id: string; subject: string; colleague: string; incoming: boolean; unread: boolean; ts: number; messages: { id: string; mine: boolean; text: string; textHtml?: string; at: string }[] }
export interface EmailInput { slotId: string; subject: string; /** Plain text version. */ body: string; /** Formatted version. Cleaned again on save. */ bodyHtml?: string; toWholeGroup?: boolean }

/** The one seam between screens and data. MockStore implements it today; a Supabase store replaces it later. */
export interface RegisterStore {
  signIn(email: string, password: string): Promise<Session | null>;
  session(): Session | null;
  signOut(): void;
  /** Office only: open a teacher register (past dates, any age) for editing. Every office edit is logged. null closes it. */
  openAsOffice(teacherId: string | null): void;
  teacherDay(date?: string): Promise<TeacherDay>;
  teacherTimetable(): Promise<TeacherTimetable>;
  /** Parent absence reports for this teacher's own pupils on lesson days that have not happened yet. */
  teacherAbsences(): Promise<{ pupilName: string; date: string; dateIso: string; reason: string }[]>;
  /** Teacher cancels a future date (this teacher only). Parents see it in the portal; no email is sent. */
  cancelDate(date: string, reason: string, opts?: { scope?: CancelScope; emailParents?: boolean }): Promise<void>;
  /** Undo one cancellation by its key (from TeacherDay.partCancels, or the date itself for a whole-day cancel). */
  restoreCancel(key: string): Promise<void>;
  restoreDate(date: string): Promise<void>;
  addLesson(l: AddLessonInput): Promise<void>;
  setStatus(slotId: string, status: Status): Promise<void>;
  /** Explicit one tap: marks Present for the lessons still unmarked in scope. Never changes a mark already saved. Returns how many it marked. */
  markAllPresent(scope: { group: string } | { all: true }, date?: string): Promise<number>;
  saveNote(n: NoteInput): Promise<void>;
  /** Teacher: change the text or sharing of one of their own notes. Logged. */
  updateNote(id: string, change: { text: string; shared: boolean }): Promise<void>;
  /** Teacher: delete one of their own notes, at any age. The deletion is logged (who, what, when), the text is not kept. */
  deleteNote(id: string): Promise<void>;
  /** Teacher: own notes. Office: every note. Newest first. */
  allNotes(): Promise<NoteItem[]>;
  sendParentEmail(e: EmailInput): Promise<void>;
  /** Staff: one pupil's page. Teachers see only their own pupils; the office sees all. */
  pupilPage(pupilId: string): Promise<PupilPage>;
  /** Staff: one teacher's page. Any staff member can see it. */
  teacherPage(teacherId: string): Promise<TeacherPage>;
  /** Parents: the card behind a teacher's name, limited to this family's link with them. */
  parentTeacherCard(teacherId: string): Promise<ParentTeacherCard>;
  /** Office: progress and the stage (off, teachers writing, published to families). */
  reportsOverview(): Promise<OfficeReports>;
  /** Office: every written report (no words), for the reading list. */
  officeReportList(): Promise<OfficeReportRow[]>;
  /** Office only: the words of one report. Each read is logged (who, which report, when), without the words. */
  readReport(key: string): Promise<string>;
  /** Office only: move the end of year reports to another stage. Logged. */
  setReportStage(stage: ReportStage): Promise<void>;
  /** Teacher: one report per pupil per lesson or class, once a year. Empty while the stage is off. */
  teacherReports(): Promise<TeacherReports>;
  /** Teacher: save (or, with empty text, remove) one report. Logged without the words. Only while teachers are writing or published. */
  saveReport(key: string, text: string): Promise<void>;
  /** Parent: published reports for their own children. */
  parentReports(): Promise<ParentReport[]>;
  parentMessages(): Promise<Thread[]>;
  markMessagesRead(id: string): Promise<void>;
  parentReply(id: string, text: string): Promise<void>;
  teacherThreads(): Promise<TeacherThread[]>;
  colleagueRecipients(): { id: string; name: string }[];
  colleagueThreads(): ColleagueThread[];
  startColleagueThread(recipient: string, subject: string, text: string, textHtml?: string): void;
  replyToColleague(thread: string, text: string, textHtml?: string): void;
  markColleagueThreadsRead(ids: string[]): void;
  messageAudience(): Promise<MessageAudience>;
  teacherCompose(i: ComposeInput): Promise<void>;
  parentTeachers(): Promise<MessageTarget[]>;
  parentStart(teacherId: string, subject: string, body: string): Promise<void>;
  officeThreads(): Promise<TeacherThread[]>;
  markThreadRead(id: string): Promise<void>;
  teacherReply(id: string, familyId: string, text: string, textHtml?: string): Promise<void>;
  overview(f?: OverviewFilter): Promise<Overview>;
  portal(): Promise<PortalView>;
  /** Office: rooms per teacher for one lesson date (from the weekly room finder). */
  rooms(date?: string): Promise<RoomWeek>;
  /** Office: save rooms for one date. An empty value clears that teacher's room for the date. */
  setRooms(date: string, rooms: Record<string, string>): Promise<void>;
  /** Parent: upcoming lessons for their own children only. */
  timetable(): Promise<TimetableView>;
  /** Parent: read-only attendance for their own children only, newest term first by default in the screen. */
  register(): Promise<RegisterView[]>;
  reportAbsence(dates: string[], reason: string, pupilIds?: string[]): Promise<void>;
  /** Change a reported absence in place (same id, so nothing is duplicated). Throws a plain-English message if the change is not allowed. */
  updateAbsence(id: string, change: { date?: string; reason?: string; pupilId?: string }): Promise<void>;
  /** Remove a reported absence. Throws if it can no longer be changed. */
  withdrawAbsence(id: string): Promise<void>;
  /** Office only. Creates a one-use invite link. Nothing is emailed. A pending invite for the same address is replaced (its old link stops working). */
  createInvite(i: InviteInput): Promise<Invite>;
  /** Teacher: notifications about absences parents reported, changed or removed. Newest first, latest 50. */
  notices(): Promise<Notice[]>;
  markNoticesRead(ids?: string[]): Promise<void>;
  profile(): Promise<Profile>;
  updateProfile(c: { name: string; phone: string; firstName?: string }): Promise<Profile>;
  /** Checks the current password, then sets the new one. Throws a plain-English message. */
  changePassword(current: string, next: string): Promise<void>;
  invites(): Promise<Invite[]>;
  onboarding(): Promise<OnboardRow[]>;
  invitePupils(): Promise<{ id: string; name: string; detail: string }[]>;
  revokeInvite(id: string): Promise<void>;
  /** Public: what a link says, without signing in. */
  inviteInfo(token: string): Promise<InviteInfo>;
  /** Public: sets the password, creates the account and signs in. Throws a plain-English message. */
  acceptInvite(token: string, password: string): Promise<void>;
  subscribe(cb: () => void): () => void;
  reset(): void;
}
