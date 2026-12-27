import {PersonTrail, personLink, isFromTeacherDirectory, backToTeacherDirectory, type PersonRef, type TeacherView} from "@cms/core";
import {officeTeacherDetails} from "./officeTeacherDetails";
import { toggleHeaderTheme } from "@cms/core";
import "@cms/core/styles.css";
import { stagingDirectEntry, roleForStagingStaff, teacherContactsAvailable, teacherContactsHref } from "@cms/core";
import logo from "@cms/core/logo.jpg";
import "./localPeople.css";
import "./teacherContacts.css";
import { teacherInvoiceCard, submitTeacherSampleInvoice } from "./staffInvoices";
import {
  DemoMessageDrafts, emptyDraft, hasDraftContent, draftPreviewHtml, draftStatusHtml, showDraftStatus, focusQuiet, navHtml, installNav, installHeaderNavigation, setHeaderGuideContext, syncHeaderLocation, focusSectionPage,
  DEMO_ACCOUNTS, MockStore, LOCAL_TEACHER_DEPARTMENTS, termWeekStart, guestEntryHtml, guestRoleLinks, rememberGuestRole, parseStaffRoute, staffSegs, routeSegs, joinPath, STATUSES, esc, fmtDate, dayWord, ordSup, joinNames, longDate, statusInfo,
  AUDIT_CATS, ONBOARD_STATUSES, HELD_ROLES, HELD_ROLE_LABEL, HOD_DEPARTMENTS, type OfficeTab, type TermLessonChange, type StaffRoleRow, type TeacherThread, type ColleagueThread, type MessageAudience, type HeldRole, type TeacherReports, type OfficeReportRow, type OfficeReports, type ReportStage, type OnboardRow, type AuditEntry, type NoteItem, type Invite, type Notice, type InviteInfo, type JoinStage, type Overview, type RoomWeek, type SlotView, type Status, type TeacherDay, type CancelScope, type TeacherTimetable, joinView, forgotView, profileView, headerHtml,
  icon, applyTheme, installMenuFocus, installStripCentre, emailEditorHtml, editorHtml, messageHtml, readEditor, htmlToText, installDropdowns, installEmailEditor, installScrollLock, themeLabel, startTour, toggleHeaderSearch, type HeaderSearchItem, type SearchLocation, type TourStep,
} from "@cms/core";

const GUEST = import.meta.env.MODE === "portal-guest" && location.pathname.startsWith("/explore/");
// guest.ts validates the fictional marker and missing runtime before loading this module.
const GUEST_PEOPLE = GUEST && import.meta.env.VITE_PORTAL_GUEST_TARGET === "staging" && location.protocol === "https:" && (
  location.hostname === "staging.colourstrings-portal.pages.dev" || (stagingDirectEntry() && location.hostname === "colourstrings-portal-staging.pages.dev") || (
    location.hostname === "colourstrings-portal.pages.dev" && import.meta.env.VITE_PORTAL_PUBLIC_ENTRY === "1" &&
    import.meta.env.VITE_PORTAL_SHARED_PRELAUNCH === "1" && import.meta.env.VITE_PORTAL_PUBLIC_LOCAL_PEOPLE === "1"
  )
);
const GUEST_CHOOSER = GUEST && location.pathname === "/explore/";
const guestChoice = GUEST ? new URLSearchParams(location.search).get("role") : null;
// Data comes from MockStore (fictional, in-browser). Swap for a Supabase store when a project exists.
const store = new MockStore("staff", false, GUEST ? "cms-portal-guest-v1" : undefined, GUEST && import.meta.env.VITE_PORTAL_GUEST_TARGET === "staging", GUEST_PEOPLE);
const drafts = new DemoMessageDrafts(undefined, GUEST ? "cms-portal-guest-v1:draft:" : undefined, true);
const financeModule = (import.meta.env.MODE === "demo" || GUEST) ? import("./officeFinance").then(({ OfficeFinance }) => new OfficeFinance(GUEST)) : null;
const separateGuestFinance = GUEST && import.meta.env.VITE_PORTAL_GUEST_TARGET === "staging";
const officeFinanceAccount = (): string => { const s = store.session(); return SHOW_SWITCH && !separateGuestFinance && s?.role === "office" ? `office:${s.userId}` : ""; };
const draftOwner = (): string => { const s = store.session(); return s ? `${s.role}:${s.userId}` : ""; };
const root = document.getElementById("app")!;
const localRegisterNotice = "Message saved. Not sent.";
const localRegisterStatus = GUEST ? document.createElement("div") : null;
const registerReceipt = GUEST ? document.createElement("p") : null;
let registerReceiptContext = "";
let registerReceiptAnchor: HTMLElement | null = null;
let registerReceiptScrollX = 0, registerReceiptScrollY = 0;
const registerReceiptKey = () => `${store.session()?.userId ?? ""}|${viewDate}`;
function clearRegisterReceipt() {
  registerReceiptContext = "";
  registerReceiptAnchor = null;
  if (registerReceipt) registerReceipt.hidden = true;
}
function showRegisterReceipt(anchor: HTMLElement | null) {
  if (!registerReceipt || !anchor || document.activeElement !== anchor) return;
  const box = anchor.getBoundingClientRect();
  registerReceipt.dataset.edge = box.top + box.height / 2 > document.documentElement.clientHeight / 2 ? "top" : "bottom";
  registerReceiptAnchor = anchor;
  registerReceiptScrollX = window.scrollX;
  registerReceiptScrollY = window.scrollY;
  registerReceipt.hidden = false;
}
if (localRegisterStatus && registerReceipt) {
  localRegisterStatus.className = "sr-only";
  localRegisterStatus.setAttribute("role", "status");
  localRegisterStatus.setAttribute("aria-atomic", "true");
  registerReceipt.className = "guest-register-receipt";
  registerReceipt.hidden = true;
  registerReceipt.textContent = localRegisterNotice;
  root.after(localRegisterStatus, registerReceipt);
  // The receipt is not a control. Keep a tap on it from reaching the page beneath it.
  registerReceipt.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); });
  registerReceipt.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); });
  document.addEventListener("focusin", e => {
    if (registerReceiptAnchor && e.target !== registerReceiptAnchor) clearRegisterReceipt();
  });
  document.addEventListener("pointerdown", e => {
    if (registerReceiptAnchor && e.target !== registerReceipt) clearRegisterReceipt();
  });
  window.addEventListener("scroll", () => {
    if (registerReceiptAnchor && (window.scrollX !== registerReceiptScrollX || window.scrollY !== registerReceiptScrollY)) clearRegisterReceipt();
  }, { passive: true });
  window.addEventListener("wheel", () => { if (registerReceiptAnchor) clearRegisterReceipt(); }, { passive: true });
  window.addEventListener("touchmove", () => { if (registerReceiptAnchor) clearRegisterReceipt(); }, { passive: true });
  window.addEventListener("resize", () => { if (registerReceiptAnchor) clearRegisterReceipt(); }, { passive: true });
  window.addEventListener("blur", () => { if (registerReceiptAnchor) clearRegisterReceipt(); });
}
applyTheme();
installDropdowns();
installNav(); installHeaderNavigation();
installEmailEditor();
installScrollLock();
installMenuFocus(); installStripCentre();

/** Look-only attachments: files stay in this browser tab, nothing is uploaded or stored yet. */
const ATT_MAX_FILES = 5, ATT_MAX_BYTES = 10 * 1024 * 1024;
const ATT_EXT = ["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png"];
let emailFiles: File[] = [];
const fmtSize = (n: number): string => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function attListHtml(): string {
  const total = emailFiles.reduce((a, f) => a + f.size, 0);
  const rows = emailFiles.map((f, i) => `<li class="attrow"><span class="attname">${esc(f.name)}</span><span class="attsize">${fmtSize(f.size)}</span><button type="button" class="attrm" data-att="rm" data-i="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`).join("");
  return `${rows ? `<ul class="attlist">${rows}</ul><div class="attsum">${emailFiles.length} of ${ATT_MAX_FILES} files, ${fmtSize(total)} of 10 MB</div>` : ""}`;
}
function attRefresh(err = ""): void {
  const l = document.getElementById("attList"); if (l) l.innerHTML = attListHtml();
  const e = document.getElementById("attErr"); if (e) e.textContent = err;
}
type CancelDraft = {
  date: string; scope: CancelScope["kind"]; lesson: string; className: string; reason: string; email: boolean;
  review?: {scope: CancelScope; label: string}; saving?: boolean; error?: string;
};
type Sheet = { kind: "status" | "note" | "email" | "add" | "noteedit" | "noteadd"; slotId: string; group?: boolean }
  | { kind: "cancel"; slotId: string; group?: never; draft: CancelDraft } | null;
let nAdd = { date: "", key: "", text: "", shared: true }, nAddDates: { iso: string; label: string }[] = [], nAddDay: TeacherDay | null = null;
let onb: OnboardRow[] = [], obStatus = "", obRole = "", obQ = "", obShown = 25;
function onboardList(): string {
  const q = obQ.trim().toLowerCase();
  const rows = onb.filter((r) => (!obStatus || r.status === obStatus) && (!obRole || r.role === obRole) && (!q || (r.name + " " + r.detail + " " + r.email).toLowerCase().includes(q)));
  const chip = (st: string) => `<span class="chip ${st === "Logged in" ? "Present" : st === "Signed up" ? "Present" : st === "Invited" ? "Late" : st === "Link expired" ? "Absent" : "NA"}">${esc(st)}</span>`;
  const list = rows.slice(0, obShown).map((r) => `<div class="obrow"><div class="top"><strong>${esc(r.name)}</strong>${chip(r.status)}</div>
    <div class="meta">${r.role === "teacher" ? "Teacher" : "Family: " + esc(r.detail)}${r.email ? " &middot; " + esc(r.email) : ""}${r.when ? " &middot; " + esc(r.when) : ""}</div>
    <div class="btns">${r.status === "Not invited" ? `<button type="button" class="chg" data-act="obinvite" data-key="${esc(r.key)}">Invite</button>` : ""}${r.inviteId && (r.status === "Invited" || r.status === "Link expired") ? (iEditId === r.inviteId ? "" : `<button type="button" class="chg" data-act="invnew" data-id="${esc(r.inviteId)}">New link</button><button type="button" class="chg cta-r" data-act="invemail" data-id="${esc(r.inviteId)}"><span>Change email${icon("mail")}</span></button>`) : ""}</div>${iEditId === r.inviteId ? `<div style="padding:8px 0 0"><label class="pf-l" for="invEditEmail">Email address</label><input class="field" id="invEditEmail" type="email" inputmode="email" value="${esc(iEditEmail)}" autocomplete="off">${iEditErr ? `<div class="alertrow" role="alert" style="margin:0 0 8px">${esc(iEditErr)}</div>` : ""}<div class="btns" style="display:flex;gap:8px"><button type="button" class="chg" data-act="invemailsave" data-id="${esc(r.inviteId)}">Save email</button><button type="button" class="chg" data-act="invemailcancel">Cancel</button></div></div>` : ""}</div>`).join("");
  return `<div class="fnote" aria-live="polite" style="padding:6px 16px">${rows.length ? `Showing ${Math.min(obShown, rows.length)} of ${rows.length}` : ""}</div>${list || '<div class="logrow"><span class="ghost">Nobody matches these filters.</span></div>'}${rows.length > obShown ? `<div style="padding:10px 16px 14px"><button type="button" class="notebtn sec" data-act="obmore">Show ${Math.min(25, rows.length - obShown)} more</button></div>` : ""}`;
}
let localPeopleRows: Awaited<ReturnType<MockStore["localPeopleDirectory"]>> | null = null;
let addPerson: "pupil" | "teacher" | "" = "";
let personSaved = "";
function addPersonCard(): string {
  if (!GUEST_PEOPLE || !localPeopleRows) return "";
  const form = addPerson ? `<form class="local-person-form" id="local-person-form" autocomplete="off" novalidate>
    <h3 id="localPersonTitle" tabindex="-1">${addPerson === "pupil" ? "Add pupil" : "Add teacher"}</h3>
    <label for="localPersonName">Full name</label><input class="field" id="localPersonName" name="name" maxlength="80" required>
    ${addPerson === "teacher" ? `<label for="localPersonDept">Department</label><select id="localPersonDept" class="field" name="department" required><option value="">Choose a department</option>${LOCAL_TEACHER_DEPARTMENTS.map(d => `<option>${esc(d)}</option>`).join("")}</select>
      <label for="localPersonRoom">Usual room (optional)</label><input class="field" id="localPersonRoom" name="room" maxlength="60">` : `<label for="localPersonTeacher">Teacher</label><select id="localPersonTeacher" class="field" name="teacherId" aria-describedby="localPersonTeacherSelected" required><option value="">Choose a teacher</option>${localPeopleRows.teachers.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${localPeopleRows!.teachers.filter(person => person.name === t.name).length > 1 ? ` · ${esc(t.localDepartment ? `${t.localDepartment}, ${t.id.slice(-6)}` : t.id.slice(-6))}` : ""}</option>`).join("")}</select><p class="term-chosen-date" id="localPersonTeacherSelected" hidden></p>`}
    <p id="localPersonError" class="alertrow" role="alert" tabindex="-1" hidden></p>
    <div class="local-person-actions"><button class="bigbtn" type="submit">${addPerson === "pupil" ? "Save pupil" : "Save teacher"}</button><button class="notebtn sec" type="button" data-act="localpersoncancel">Cancel</button></div>
    </form>` : `<div class="local-person-actions"><button class="notebtn sec" type="button" data-act="localpersonopen" data-kind="pupil">Add pupil</button><button class="notebtn sec" type="button" data-act="localpersonopen" data-kind="teacher">Add teacher</button></div>`;
  return `<section class="local-person-panel" aria-label="Add records"><p class="ghost">School records are not changed.</p>${personSaved ? `<p class="alertrow ok" id="localPersonSaved" role="status" tabindex="-1">${esc(personSaved)}</p>` : ""}${form}</section>`;
}
function peopleCard(): string {
  const teacherContactIds = new Map(teacherContactsAvailable() ? store.teacherContacts(true).map(t => [t.id, t.active]) : []);
  const row = (r: StaffRoleRow): string => {
    const hod = HOD_DEPARTMENTS.find((d) => d.key === r.hod);
    const chips = r.held.map((x) => `<span class="chip NA rolechip">${HELD_ROLE_LABEL[x]}</span>`).join("") + (hod ? `<span class="chip Present rolechip">${esc(hod.title)}</span>` : "");
    const cur = peopleEdit === r.id && peopleDraft ? peopleDraft : { held: r.held, hod: r.hod, children: r.children };
    const kidNames = r.children.flatMap(id => { const pupil = pupils.find(p => p.id === id); return pupil ? [link("pupil",id,pupil.name)] : []; }).join(", ");
    const name = teacherContactsAvailable() && r.held.includes('teacher') && teacherContactIds.has(r.id)
      ? `<a class="teacher-contact-link" href="${esc(teacherContactsHref('office', r.id))}"><strong>${esc(r.name)}</strong><span aria-hidden="true">›</span></a>` : `<strong>${r.held.includes("parent") ? link("parent",r.id,r.name) : esc(r.name)}</strong>`;
    if (peopleEdit !== r.id) return `<div class="prow"><div class="pname">${name}<div class="pchips">${chips}${teacherContactIds.get(r.id) === false ? '<span class="chip NA rolechip">Inactive</span>' : ''}</div>${r.localDepartment ? `<p class="pnote">${esc(r.localDepartment)}</p>` : ""}${kidNames && r.held.includes("parent") ? `<div class="pnote" style="margin:4px 0 0">Parent of ${kidNames}</div>` : ""}</div>${GUEST ? "" : `<button type="button" class="notebtn sec" data-act="peopleedit" data-id="${esc(r.id)}">Edit roles</button>`}</div>`;
    return `<div class="prow editing" data-person="${esc(r.id)}"><div class="pname">${name}</div>
      <fieldset class="pfield"><legend>Roles</legend>${HELD_ROLES.map((x) => `<label class="pcheck"><input type="checkbox" name="held" value="${x}"${cur.held.includes(x) ? " checked" : ""}> ${HELD_ROLE_LABEL[x]}</label>`).join("")}</fieldset>
      <fieldset class="pfield pkids"${cur.held.includes("parent") ? "" : " hidden"}><legend>Parent of</legend><input class="field" id="kidQ" type="search" placeholder="Search pupils" autocomplete="off" aria-label="Search pupils"><div class="pkidlist">${pupils.map((p) => `<label class="pcheck" data-n="${esc(p.name.toLowerCase())}"><input type="checkbox" name="kid" value="${esc(p.id)}"${cur.children.includes(p.id) ? " checked" : ""}> ${esc(p.name)}</label>`).join("")}</div></fieldset>
      <label class="addlbl">Head of Department <select class="subj" id="hodSel"><option value="">None</option>${HOD_DEPARTMENTS.map((d) => `<option value="${d.key}"${cur.hod === d.key ? " selected" : ""}>${esc(d.title)} (${esc(d.subjects)})</option>`).join("")}</select></label>
      ${peopleErr ? `<div class="alertrow" style="margin:8px 0 0">${esc(peopleErr)}</div>` : ""}
      <div class="pbtns"><button type="button" class="bigbtn" data-act="peoplesave">Save roles</button><button type="button" class="notebtn sec" data-act="peoplecancel">Cancel</button></div></div>`;
  };
  return `<div class="card" style="margin-top:16px"><div style="padding:12px 16px 4px"><h2 class="pagetitle" style="font-size:20px">People and roles</h2></div>
    ${peopleSaved ? `<div class="banner done" style="margin:8px 0;padding:8px 16px">${esc(peopleSaved)}</div>` : ""}
    ${addPersonCard()}<div class="plist">${people.map(row).join("")}</div></div>${GUEST_PEOPLE && localPeopleRows?.pupils.length ? `<section class="card local-pupil-list" aria-labelledby="localPupilsHeading"><div class="sect-title" id="localPupilsHeading">Pupils</div>${localPeopleRows.pupils.map(p => `<div class="prow"><div class="pname">${link("pupil",p.id,p.name)}${p.detail ? `<p class="pnote">${esc(p.detail)}</p>` : ""}</div></div>`).join("")}</section>` : ""}`;
}

function tcOptsList(): [string, string][] {
  return [...(tAud.all?.pupilIds.length ? [["all", tAud.all.label] as [string, string]] : []), ...tAud.groups.filter(g => g.pupilIds.length).map((g): [string, string] => [`group:${g.key}`, `${g.label} (${g.pupilIds.length} ${g.pupilIds.length === 1 ? "pupil" : "pupils"})`]), ...(tAud.dept?.pupilIds.length ? [["dept", tAud.dept.label] as [string, string]] : [])];
}
let tcLane: "families" | "teachers" = "families";
function tcColleaguesPicked() { const wanted = new Set(tcAuds); return tColleagues.filter(t => wanted.has(`colleague:${t.id}`)); }
function tcSelection(): { audiences: string[]; pupils: string[] } {
  const colleagues = tcColleaguesPicked();
  if (colleagues.length) return { audiences: colleagues.map(t => `colleague:${t.id}`), pupils: [] };
  const options = new Set(tcOptsList().map(([id]) => id));
  const available = new Set(tAud.pupils.map(p => p.id));
  const pupils = [...new Set(tcPick.filter(id => available.has(id)))];
  const audiences = [...new Set(tcAuds.filter(id => options.has(id)))];
  if (pupils.length) audiences.push("pupils");
  return { audiences, pupils };
}
function tcSelectedGroups(audiences: string[]) {
  return [
    ...(audiences.includes("all") && tAud.all ? [tAud.all] : []),
    ...tAud.groups.filter(g => audiences.includes(`group:${g.key}`)),
    ...(audiences.includes("dept") && tAud.dept ? [tAud.dept] : []),
  ];
}
function tcSummary(): string {
  const colleagues = tcColleaguesPicked();
  if (colleagues.length) return colleagues.length > 1 && colleagues.length === tColleagues.length ? "All teachers" : colleagues.length > 1 ? `${colleagues.length} teachers` : colleagues[0].name;
  const { audiences, pupils } = tcSelection();
  const labels = new Map(tcOptsList());
  const named = audiences.filter(id => id !== "pupils");
  const groups = named.length > 1 ? `${named.length} groups` : labels.get(named[0]);
  const covered = new Set(tcSelectedGroups(named).flatMap(g => g.pupilIds));
  const extra = pupils.filter(id => !covered.has(id)).length;
  const individuals = extra ? `${extra} selected ${extra === 1 ? "pupil" : "pupils"}` : "";
  return [groups, individuals].filter(Boolean).join(", ") || "Choose recipients";
}
function tcReady(): boolean { return tcSelection().audiences.length > 0; }
function tcAudienceText(): string {
  return tcReady() ? `${tcLane === "teachers" ? "Teachers" : "Families"} · ${tcSummary()}` : "Choose recipients";
}
function tcValidation(): string {
  if (!tcReady()) return "Choose at least one recipient.";
  if (!tcSubj.trim()) return "Add a subject.";
  if (!hasDraftContent("", tcBody, true)) return "Write your message.";
  return "";
}
function tcSyncAllTeachers(): void {
  const box = root.querySelector<HTMLInputElement>("[data-tcall]");
  if (!box) return;
  const count = tcColleaguesPicked().length;
  box.checked = count === tColleagues.length;
  box.indeterminate = count > 0 && count < tColleagues.length;
}
function tcSyncSum(): void {
  const summary = document.getElementById("tcSumT"), recap = document.getElementById("tcRecap"), hint = document.getElementById("tcToHint"), send = root.querySelector<HTMLButtonElement>('[data-act="tcsend"]');
  const ready = tcReady(), reason = tcValidation();
  if (summary) { summary.textContent = tcAudienceText(); summary.parentElement?.classList.toggle("ph", !ready); }
  if (recap) { recap.textContent = ready ? `To: ${tcAudienceText()}` : ""; recap.hidden = !ready; }
  if (hint && hint.textContent !== reason) hint.textContent = reason;
  if (send) { send.disabled = !!reason; send.setAttribute("aria-describedby", ready ? "tcRecap tcToHint" : "tcToHint"); send.textContent = GUEST || tcLane === "teachers" ? "Save message" : "Send"; }
}
let messageOwner = "";
let tcSaved: boolean | null = null, tmSaved: boolean | null = null;
const tcKey = "staff:new";
const tmKey = (key = tmReply) => `staff:reply:${key}`;
function saveCompose(): void {
  const { audiences, pupils } = tcSelection();
  const saved = drafts.write(draftOwner(), tcKey, { subject: tcSubj, body: tcBody, recipients: audiences, pupils });
  tcSaved = hasDraftContent(tcSubj, tcBody, true) ? saved : null;
  showDraftStatus("tcSaved", tcSaved);
}
function resetCompose(): void { tcOpen = tcToOpen = tcIncludedOpen = false; tcErr = tcSubj = tcBody = tcQuery = ""; tcPick = []; tcAuds = []; tcLane = "families"; tcSaved = null; }
function resetReply(): void { tmReply = tmDraft = tmErr = ""; tmSaved = null; }
function savedRecipients(saved: ReturnType<DemoMessageDrafts["read"]>): string {
  const colleagues = tColleagues.filter(t => saved.recipients.includes(`colleague:${t.id}`));
  if (colleagues.length) return colleagues.length > 1 && colleagues.length === tColleagues.length ? "All teachers" : colleagues.map(c => c.name).join(", ");
  const labels = new Map(tcOptsList());
  const groups = saved.recipients.map(k => labels.get(k)).filter(Boolean);
  const people = saved.recipients.includes("pupils") ? tAud.pupils.filter(p => saved.pupils.includes(p.id)).map(p => p.name) : [];
  const names = [...groups, ...people];
  return names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2} more` : names.join(", ");
}
function pupilPickerHtml(audiences: string[], pupils: string[]): string {
  if (!tAud.pupils.length) return "";
  const groups = tcSelectedGroups(audiences), coveredIds = new Set(groups.flatMap(g => g.pupilIds));
  const included = tAud.pupils.filter(p => coveredIds.has(p.id));
  const available = tAud.pupils.filter(p => !coveredIds.has(p.id));
  const q = tcQuery.trim().toLowerCase();
  const groupSummary = groups.length === 1 ? `${groups[0].label} selected` : `${groups.length} groups selected`;
  const disclosure = included.length ? `<div class="tc-included"><p>${esc(groupSummary)}</p><details${tcIncludedOpen ? " open" : ""}><summary>View included pupils (${included.length})</summary><ul>${included.map(p => `<li>${link("pupil",p.id,p.name)}</li>`).join("")}</ul></details></div>` : "";
  if (!available.length) return disclosure;
  return `${disclosure}<fieldset class="pfield"><legend>${included.length ? "Other pupils" : "Individual pupils"} (${available.length})</legend><label for="tcQ" class="addlbl">Find a pupil</label><input class="field" id="tcQ" type="search" autocomplete="off" value="${esc(tcQuery)}"><div class="pkidlist tcl">${available.map(p => `<span class="pcheck" data-n="${esc(p.name.toLowerCase())}"${q && !p.name.toLowerCase().includes(q) ? " hidden" : ""}><input type="checkbox" data-tcpick="${esc(p.id)}" aria-label="Select ${esc(p.name)}"${pupils.includes(p.id) ? " checked" : ""}> ${link("pupil",p.id,p.name)}</span>`).join("")}</div><p id="tcNoPupils" role="status"${available.some(p => p.name.toLowerCase().includes(q)) ? " hidden" : ""}>No pupils match.</p></fieldset>`;
}
function composeCard(): string {
  const saved = drafts.read(draftOwner(), tcKey), resumable = hasDraftContent(saved.subject, saved.body, true);
  if (!tcOpen) return `<div class="compose-entry">${resumable ? draftPreviewHtml(saved, savedRecipients(saved), true) : ""}<button type="button" class="bigbtn" data-act="tcopen">${resumable ? "Resume draft" : "New message"}</button></div>`;
  const opts = tcOptsList(), { audiences, pupils } = tcSelection();
  const panel = `<section id="tcPicker" class="tc-picker" aria-labelledby="tcPickerTitle"${tcToOpen ? "" : " hidden"}>
    <div class="tc-picker-head"><h3 id="tcPickerTitle">Choose recipients</h3></div>
    ${tColleagues.length ? `<div class="seg tc-lanes" role="group" aria-label="Recipient type"><button type="button" data-act="tclane" data-lane="families" aria-pressed="${tcLane === "families"}"${tcLane === "families" ? ' class="on"' : ""}>Families</button><button type="button" data-act="tclane" data-lane="teachers" aria-pressed="${tcLane === "teachers"}"${tcLane === "teachers" ? ' class="on"' : ""}>Teachers</button></div>` : ""}
    ${tcLane === "families" && opts.length ? `<fieldset class="pfield"><legend>Classes and groups (${opts.length})</legend><div class="tc-groups">${opts.map(([id, label]) => `<label class="pcheck"><input type="checkbox" data-tcaud="${esc(id)}"${audiences.includes(id) ? " checked" : ""}> <span>${esc(label)}</span></label>`).join("")}</div></fieldset>` : ""}
    ${tcLane === "families" && tAud.pupils.length ? `<div id="tcPupilPicker">${pupilPickerHtml(audiences, pupils)}</div>` : ""}
    ${tcLane === "teachers" && tColleagues.length ? `<fieldset class="pfield"><legend>Teachers (${tColleagues.length})</legend><label class="pcheck"><input type="checkbox" data-tcall="all"${tcColleaguesPicked().length === tColleagues.length ? " checked" : ""}> <span>All teachers</span></label><div class="tc-groups">${tColleagues.map(t => `<span class="pcheck"><input type="checkbox" aria-label="Select ${esc(t.name)}" data-tcteacher="${esc(t.id)}"${tcColleaguesPicked().some(c => c.id === t.id) ? " checked" : ""}> ${link("teacher",t.id,t.name)}</span>`).join("")}</div></fieldset>` : ""}
    ${tcLane === "families" && !opts.length && !tAud.pupils.length ? "<p>No recipients available.</p>" : ""}
  </section>`;
  const reason = tcValidation(), ready = tcReady();
  return `<section class="msg-card tc-compose${tcToOpen ? " tc-picker-open" : ""}" aria-labelledby="tcHeading"><h3 id="tcHeading">New message</h3><div class="tc-address"><span class="addlbl" id="tcToL">To</span><button type="button" class="field tcsum${ready ? "" : " ph"}" data-act="tcto" aria-expanded="${tcToOpen}" aria-controls="tcPicker" aria-labelledby="tcToL tcSumT tcEdit"><span class="tcsum-t" id="tcSumT">${esc(tcAudienceText())}</span><span id="tcEdit" class="tc-edit">${tcToOpen ? "Hide" : "Edit"}</span></button></div>
    ${panel}<div class="tc-draft"><label class="addlbl" for="tcSubj">Subject</label><input class="field" id="tcSubj" maxlength="120" autocomplete="off" value="${esc(tcSubj)}">
    <div class="addlbl">Message</div>${editorHtml("tcBody", "Message", tcBody)}
    ${tcErr ? `<div class="alertrow" role="alert">${esc(tcErr)}</div>` : ""}<div class="tc-final"><div class="pbtns"><button type="button" class="bigbtn" data-act="tcsend" aria-describedby="${ready ? "tcRecap tcToHint" : "tcToHint"}"${reason ? " disabled" : ""}>${GUEST || tcLane === "teachers" ? "Save message" : "Send"}</button></div><div class="tc-review">${GUEST || tcLane === "teachers" ? '<div class="recipient-hint">Saving does not send the message.</div>' : ""}<div id="tcRecap"${ready ? "" : ' hidden'}>${ready ? `To: ${esc(tcAudienceText())}` : ""}</div><div id="tcToHint" class="recipient-hint" role="status">${esc(reason)}</div>${draftStatusHtml("tcSaved", tcSaved)}</div><button type="button" class="notebtn sec tc-close" data-act="tccancel">Close</button></div></div></section>`;
}
function messagesView(): string {
  const conv = (t: TeacherThread, f: TeacherThread["families"][number]): string => {
    const key = `${t.id}|${f.familyId}`;
    return `<div class="msg-fam"><div class="msg-fn">${visibleParentName(f.msgs.slice().reverse().find(m => m.from === "parent")?.by,f.name)}${tmNew.has(key) ? ' <span class="chip Present">New</span>' : ""}</div>${f.msgs.map((m) => `<div class="msg-b ${m.from}"><div class="msg-w">${m.from === "parent" ? visibleParentName(m.by,m.name) : "You"} &middot; ${esc(m.at)}${"localOnly" in m && m.localOnly ? " · Not delivered" : ""}</div><div class="msg-t">${messageHtml(m.text, m.textHtml)}</div></div>`).join("")}
      ${tmReply === key ? `<div class="addlbl">Your reply to ${esc(f.name)}</div>${editorHtml("tmText", `Your reply to ${f.name}`, tmDraft, "Write your reply...")}${draftStatusHtml("tmSaved", hasDraftContent("", tmDraft, true) ? tmSaved : null)}${tmErr ? `<div class="alertrow" style="margin:8px 0 0">${esc(tmErr)}</div>` : ""}${GUEST ? '<div class="recipient-hint">Saving does not send the message.</div>' : ""}<div class="pbtns"><button type="button" class="bigbtn" data-act="tmsend">${GUEST ? "Save message" : "Send reply"}</button><button type="button" class="notebtn sec" data-act="tmcancel">Close</button></div>` : `<button type="button" class="notebtn sec" data-act="tmopen" data-t="${esc(t.id)}" data-f="${esc(f.familyId)}">${drafts.read(draftOwner(), tmKey(key)).body ? "Resume reply" : "Reply"}</button>`}</div>`;
  };
  const families = tThreads.map((t) => ({ ts: t.ts, html: `<div class="msg-card"><div class="msg-h"><strong>${esc(t.subject)}</strong><span class="ghost">${esc(t.at)}</span></div><div class="msg-to">${t.startedBy === "parent" ? "From a parent" : `To ${esc(t.to)}`}${t.localOnly ? " · Not delivered" : ""}</div>${t.body ? `<div class="msg-body">${messageHtml(t.body, t.bodyHtml)}</div>` : ""}${t.families.map((f) => conv(t, f)).join("")}</div>` }));
  const colleagues = colleagueThreads.map(t => {
    const key = `colleague|${t.id}`, label = `Your reply to ${t.colleague}`;
    return { ts: t.ts, html: `<div class="msg-card"><div class="msg-h"><strong>${esc(t.subject)}</strong>${tmNew.has(key) ? '<span class="chip Present">New</span>' : ""}</div><div class="msg-to">${t.incoming ? "From" : "To"} ${teacherNamed(t.colleague)} · Not delivered</div><div class="msg-fam">${t.messages.map(m => `<div class="msg-b ${m.mine ? "teacher" : "parent"}"><div class="msg-w">${m.mine ? "You" : teacherNamed(t.colleague)} &middot; ${esc(m.at)}${"localOnly" in m && m.localOnly ? " · Not delivered" : ""}</div><div class="msg-t">${messageHtml(m.text, m.textHtml)}</div></div>`).join("")}
      ${tmReply === key ? `<div class="addlbl">${esc(label)}</div>${editorHtml("tmText", label, tmDraft)}${draftStatusHtml("tmSaved", hasDraftContent("", tmDraft, true) ? tmSaved : null)}${tmErr ? `<div class="alertrow" role="alert">${esc(tmErr)}</div>` : ""}<div class="recipient-hint">Saving does not send the message.</div><div class="pbtns"><button type="button" class="bigbtn" data-act="tmsend">Save message</button><button type="button" class="notebtn sec" data-act="tmcancel">Close</button></div>` : `<button type="button" class="notebtn sec" data-act="tmopen" data-t="colleague" data-f="${esc(t.id)}">${drafts.read(draftOwner(), tmKey(key)).body ? "Resume reply" : "Reply"}</button>`}</div></div>` };
  });
  const list = [...families, ...colleagues].sort((a, b) => b.ts - a.ts).map(t => t.html).join("") || '<div class="logrow"><span class="ghost">No messages yet.</span></div>';
  return `<div class="wrap"><div class="content"><div class="phone">${staffTabs()}<div class="card"><div style="padding:12px 16px 4px"><h2 class="pagetitle">Messages</h2></div>${composeCard()}${list}</div></div></div></div>`;
}

function onboardCard(): string {
  const n = (st: string) => onb.filter((r) => r.status === st).length;
  const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
  return `<div class="card" style="margin-top:16px"><div class="sect-title">Onboarding: who has signed up</div>
    <div class="obtiles">${ONBOARD_STATUSES.map((st) => `<button type="button" class="obtile${obStatus === st ? " on" : ""}" data-act="obstatus" data-v="${esc(st)}" aria-pressed="${obStatus === st}"><span class="n">${n(st)}</span><span class="l">${esc(st)}</span></button>`).join("")}</div>
    <div class="filters"><div class="frow"><label>Status <select id="obStatus">${opt("", "All", obStatus)}${ONBOARD_STATUSES.map((st) => opt(st, st, obStatus)).join("")}</select></label><label>Who <select id="obRole">${opt("", "Everyone", obRole)}${opt("teacher", "Teachers", obRole)}${opt("parent", "Families", obRole)}</select></label></div>
    <input class="field" id="obQ" type="search" placeholder="Search" value="${esc(obQ)}" autocomplete="off" aria-label="Search onboarding" style="margin-top:12px">
    ${obStatus || obRole || obQ ? '<button type="button" class="notebtn sec" data-act="obclear">Clear filters</button>' : ""}</div>
    <div id="obList">${onboardList()}</div></div>`;
}
let auDates = false, aCat = "", aRole = "", aQ = "", aFrom = "", aTo = "", aShown = 25;
const AU_PAGE = 25;
/** Activity log: newest first, filtered, paged. Never shows note text (the log never stores it). */
function auditRows(all: AuditEntry[]): { rows: AuditEntry[]; total: number } {
  const q = aQ.trim().toLowerCase();
  const from = aFrom ? new Date(aFrom + "T00:00:00").getTime() : 0, to = aTo ? new Date(aTo + "T23:59:59").getTime() : Infinity;
  const rows = all.filter((a) => (!aCat || a.cat === aCat) && (!aRole || a.role === aRole) && (!q || (a.who + " " + a.what).toLowerCase().includes(q)) && (!a.ts ? !aFrom && !aTo : a.ts >= from && a.ts <= to));
  return { rows, total: rows.length };
}
function auditList(all: AuditEntry[]): string {
  const { rows, total } = auditRows(all);
  const shown = rows.slice(0, aShown);
  const note = `<div class="fnote" aria-live="polite" style="padding:6px 16px">${total ? `Showing ${shown.length} of ${total}` : ""}</div>`;
  const list = shown.map((a) => `<div class="logrow"><span class="t">${esc(a.at)}</span><span><span class="chip NA aucat">${esc(GUEST && a.cat === "Emails" ? "Messages" : a.cat ?? "")}</span> <strong>${esc(a.who)}</strong> ${esc(a.what)}</span></div>`).join("");
  return note + (list || `<div class="logrow"><span class="ghost">${all.length ? "Nothing matches these filters." : "No changes yet"}</span></div>`) + (total > shown.length ? `<div style="padding:10px 16px 14px"><button type="button" class="notebtn sec" data-act="aumore">Show ${Math.min(AU_PAGE, total - shown.length)} more</button></div>` : "");
}
function auditCard(all: AuditEntry[]): string {
  const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
  const dr = aFrom || aTo ? `${aFrom ? aFrom.split("-").reverse().join("/") : "start"} to ${aTo ? aTo.split("-").reverse().join("/") : "now"}` : "any time";
  const open = auDates || !!(aFrom || aTo);
  return `<div class="card" style="margin-top:16px"><div class="sect-title">Activity: who did what</div><div class="filters">
    <div class="frow"><label>Type <select id="auCat">${opt("", "Everything", aCat)}${AUDIT_CATS.map((c) => opt(c, GUEST && c === "Emails" ? "Messages" : c, aCat)).join("")}</select></label>
    <label>Who <select id="auRole">${opt("", "Everyone", aRole)}${opt("office", "Office", aRole)}${opt("teacher", "Teachers", aRole)}${opt("parent", "Parents", aRole)}</select></label></div>
    <input class="field" id="auQ" type="search" placeholder="Search activity" value="${esc(aQ)}" autocomplete="off" aria-label="Search the activity log">
    <button type="button" class="notebtn sec audates" data-act="audates" aria-expanded="${open}">Dates: ${esc(dr)}</button>
    ${open ? `<div class="frow" style="margin-top:8px"><label>From <input class="field" id="auFrom" type="date" value="${esc(aFrom)}"></label><label>To <input class="field" id="auTo" type="date" value="${esc(aTo)}"></label></div>` : ""}
    ${aCat || aRole || aQ || aFrom || aTo ? '<button type="button" class="notebtn sec" data-act="auclear" style="margin-top:8px">Clear filters</button>' : ""}
  </div><div id="auList">${auditList(all)}</div></div>`;
}
let nFilter: "all" | "shared" | "private" = "all", nSubject = "", nTeacher = "", nDelAsk = false;
let invCancelAsk = "";
let nItems: NoteItem[] = [];
let tRep: TeacherReports = { stage: "off", year: 0, items: [] }, offRep: OfficeReports = { stage: "off", year: 0, written: 0, total: 0, teachers: [] };
let offList: OfficeReportRow[] = [], rpTeacher = "", rpQ = "", rpShown = 25, rpRead = "", rpReadText = "";
let rpFold = true, rpListOpen = false, rpOpen = "", rpErr = "", rpDelAsk = false, rpPublishAsk = false;
let sheet: Sheet = null;
let flash = "";
let pick = "";
let viewDate = "";
const regOpen = new Set<string>();
let tView: "home" | "day" | "timetable" | "notes" | "messages" = "home";
let tAud: MessageAudience = { groups: [], pupils: [] }, tcOpen = false, tcAuds: string[] = [], tcToOpen = false, tcSubj = "", tcBody = "", tcPick: string[] = [], tcIncludedOpen = false, tcQuery = "", tcErr = "", offThreads: TeacherThread[] = [];
let tColleagues: ReturnType<MockStore["colleagueRecipients"]> = [], colleagueThreads: ColleagueThread[] = [];
let tThreads: TeacherThread[] = [], tmReply = "", tmErr = "", tmDraft = "";
const tmNew = new Set<string>();
const tmUnread = (): number => tThreads.reduce((n, t) => n + t.families.filter((f) => f.unread).length, 0) + colleagueThreads.filter(t => t.unread).length;
const staffTabs = (): string => navHtml([["home", "Home"], ["day", "Register"], ["timetable", "Timetable"], ["notes", "Notes"]].map(([key, label]) => ({ key, label, act: "ttab" })), tView, "ptabs", "Sections");
const ppBack = `<button type="button" class="pf-back" data-act="personback"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</button>`;
function personView(): string {
  const tabs = store.session()?.role === "office" ? officeTabs() : staffTabs();
  if (person?.kind === "pupil" && pp) {
    const p = pp, teacher = store.session()?.role === "teacher";
    const sub = [...p.classes.map(esc), ...p.teachers.map(t => link("teacher",t.id,t.name))].join(" · ");
    const att = p.attendance.marked ? `${p.attendance.attended} attended &middot; ${p.attendance.absent} absent &middot; ${p.attendance.marked} marked` : "No register marks yet";
    const lessons = p.lessons.length ? `<div class="pp-sec"><div class="group-title">This lesson day</div>${p.lessons.map((l) => `<div class="pp-row"><span>${esc(l.time)}</span><span class="pp-what">${esc(l.title)}${l.group ? "" : ""} <span class="ghost">&middot; ${teacherNamed(l.teacher)}</span></span>${l.status ? `<span class="chip ${statusInfo(l.status).chip}">${esc(statusInfo(l.status).label)}</span>` : '<span class="chip Unmarked">Not marked</span>'}</div>`).join("")}</div>` : "";
    const abs = p.absences.length ? `<div class="pp-sec"><div class="group-title">Upcoming absences</div>${p.absences.map((a) => `<div class="pp-row"><span>${esc(a.date)}</span><span class="pp-what">${esc(a.reason || "No reason given")}</span></div>`).join("")}</div>` : "";
    const notes = `<div class="pp-sec"><div class="group-title">Notes</div>${p.notes.length ? p.notes.map((n) => `<div class="pp-row pp-note"><span class="pp-what">${esc(n.text)}</span><span class="ghost">${esc(n.date)} &middot; ${n.shared ? "Visible to parents" : "Staff only"}</span></div>`).join("") : '<div class="pp-row ghost">No notes yet.</div>'}</div>`;
    const reps = p.reports.length ? `<div class="pp-sec"><div class="group-title">Reports</div>${p.reports.map((r) => `<div class="pp-row"><span class="pp-what">${esc(r.label)}</span><span class="chip ${r.text ? "Present" : "NA"}">${r.text ? "Written" : "Not written"}</span></div>`).join("")}</div>` : "";
    const thread = p.thread ? `<div class="pp-sec"><div class="group-title">Messages</div><button type="button" class="hm-row" data-act="ttab" data-tab="messages"><span class="hm-t wrap"><strong>${esc(p.thread.subject)}</strong><br><span class="hm-sub">${esc(p.thread.at)}</span></span></button></div>` : "";
    const facts = p.local ? "" : `<section class="pp-sec"><h2 class="group-title">About</h2><dl class="profile-facts"><div><dt>Date of birth</dt><dd>${esc(p.dob)}</dd></div><div><dt>At Colourstrings since</dt><dd>${esc(p.since)}</dd></div>${p.last ? `<div><dt>Last lesson</dt><dd>${esc(p.last.date)} &middot; ${esc(statusInfo(p.last.status).label)}</dd></div>` : ""}</dl></section>`;
    return `<div class="wrap"><div class="content"><div class="phone">${tabs}<div class="card">
      <div class="profile-title">${ppBack}<h1 class="pagetitle" data-person-heading tabindex="-1">${esc(p.name)}</h1>${sub ? `<div class="pagesub">${sub}</div>` : ""}</div>
      <div class="btns person-actions">${p.local ? "" : `<button type="button" class="chg" data-act="pupilemail" data-id="${esc(p.id)}">Email parent or carer</button>`}${teacher && (!p.local || p.lessons.length) ? `<button type="button" class="chg" data-act="pupilnote" data-id="${esc(p.id)}">Add note</button>${p.reports.length ? `<button type="button" class="chg" data-act="pupilreport" data-id="${esc(p.id)}">Write report</button>` : ""}` : ""}</div>
      <div class="profile-columns">${facts}<div class="pp-sec"><div class="group-title">Attendance</div><div class="pp-row ghost">${att}</div></div></div>${lessons}${store.visibleParents().filter(parent => parent.pupils.some(kid => kid.id === p.id)).map(parent => `<div class="pp-sec"><div class="group-title">Parent or carer</div><div class="pp-row">${link("parent",parent.id,parent.name)}</div></div>`).join('')}${abs}${notes}${reps}${thread}
    </div></div></div></div>`;
  }
  if (person?.kind === "parent") {
    const parent = store.parentPerson(person.id);
    if (parent) return `<div class="wrap"><div class="content"><div class="phone"><div class="card teacher-contact">
      ${ppBack}<h1 class="pagetitle" data-person-heading tabindex="-1">${esc(parent.name)}</h1>
      ${parent.pupils.length ? `<section class="teacher-contact-section"><h2>Pupils</h2><ul class="profile-columns">${parent.pupils.map(p => `<li>${link('pupil',p.id,p.name)}</li>`).join('')}</ul></section>` : ''}
    </div></div></div></div>`;
  }
  if (person?.kind === "teacher" && tp) {
    const t = tp;
    // Use the same teacher-visible directory facts as Menu > Teachers, never the Office record.
    const contact = store.session()?.role === "teacher" && teacherContactsAvailable() ? store.teacherContacts().find(row => row.id === t.id) : undefined;
    const messageTeacher = contact && store.teacherContactSenderId('teacher', t.id)
      ? `<div class="person-actions teacher-profile-message"><a class="bigbtn profile-action-icon" href="${esc(teacherContactsHref('teacher', t.id))}#message"><span>Message teacher${icon('message')}</span></a></div>` : '';
    const teachingAreas = contact?.subjects.length ? `<section class="pp-sec" aria-labelledby="teacher-profile-teaching"><h2 id="teacher-profile-teaching" class="group-title">Teaching areas</h2>
      <div class="pp-row"><span class="pp-what">${esc(contact.subjects.join(', '))}</span></div></section>` : "";
    const classes = t.classes.length ? `<div class="pp-sec"><div class="group-title">Classes</div>${t.classes.map((c) => `<div class="pp-row"><span class="pp-what">${esc(c.name)}</span><span class="pp-who">${c.teachers.map((x) => x.id === t.id ? esc(x.name) : `${link("teacher",x.id,x.name)}`).join(" · ")}</span></div>`).join("")}</div>` : "";
    const lessons = t.lessons.length ? `<div class="pp-sec"><div class="group-title">This lesson day</div>${t.lessons.map((l) => `<div class="pp-row"><span>${esc(l.time)}</span><span class="pp-what">${l.group ? esc(l.group) : link("pupil",l.pupilId,l.title)}</span></div>`).join("")}</div>` : "";
    return `<div class="wrap"><div class="content"><div class="phone">${tabs}<div class="card">
      <div class="profile-title">${ppBack}<h1 class="pagetitle" data-person-heading tabindex="-1">${esc(t.name)}</h1>${t.department ? `<div class="pagesub">${esc(t.department)}</div>` : ""}</div>${messageTeacher}
      <div class="profile-columns">${t.total ? `<div class="pp-sec"><div class="group-title">Register</div><div class="pp-row ghost">${t.marked} of ${t.total} marked</div></div>` : ""}${classes}</div>${teachingAreas}${lessons}<div class="person-office-fields">${officeTeacherDetails(store.teacherOfficeRecord(t.id),p => link('pupil',p.id,p.name))}</div>
    </div></div></div></div>`;
  }
  return `<div class="wrap"><div class="content"><div class="phone"><div class="card teacher-contact">${ppBack}<h1 class="pagetitle" data-person-heading tabindex="-1">Profile unavailable</h1></div></div></div></div>`;
}
function homeView(day: TeacherDay, tt: TeacherTimetable, abs: { pupilName: string; date: string; dateIso: string; reason: string }[]): string {
  const today = tt.dates.find((x) => x.when === "today");
  const next = tt.dates.filter((x) => x.when === "future").slice(0, 3);
  const unread = notices.filter((n) => !n.read);
  const dlabel = (iso: string) => fmtDate(iso, { weekday: "short", month: "short" });
  const marked = day.slots.length - day.left;
  const noun = (n: number) => day.slots.every((x) => x.kind !== "instrument") ? (n === 1 ? "pupil" : "pupils") : (n === 1 ? "lesson" : "lessons");
  const todayCard = day.cancelled
    ? `<div class="hm-big">Today is cancelled</div><div class="hm-sub">${esc(day.cancelled.reason || "No reason given")}. Parents see "no lesson".</div>`
    : day.slots.length === 0 ? `<div class="hm-big">No lessons today</div>`
    : `<div class="hm-big">${day.slots.length} ${noun(day.slots.length)}${today?.span ? ` &middot; <span class="nw">${esc(today.span)}</span>` : ""}</div>
       <div class="hm-sub">${esc(day.room)} &middot; ${marked === day.slots.length ? `All ${day.slots.length} marked` : `${marked} of ${day.slots.length} marked`}</div>
       ${`<div class="hm-bar" role="img" aria-label="${marked} of ${day.slots.length} ${noun(2)} marked"><span style="width:${Math.round((marked / day.slots.length) * 100)}%"></span></div>`}`;
  const left = `<div class="hm-card"><div class="group-title" style="margin-top:0">${dayWord(day.date)}</div><div class="hm-date">${esc(longDate(day.date))}</div>${todayCard}
      ${day.cancelled || day.slots.length === 0 ? "" : `<button type="button" class="bigbtn cta-r" style="margin:12px 0 0;width:100%" data-act="ttab" data-tab="day"><span>${day.left === 0 ? "View this register" : marked ? "Continue this register" : "Open this register"}${icon("register")}</span></button>`}</div>
    ${next.length ? `<div class="hm-card"><div class="group-title" style="margin-top:0">Coming up</div>${next.map((x) => `<button type="button" class="hm-row hm-upcoming-row" data-act="ttopen" data-d="${x.iso}" aria-label="Open the register for ${esc(x.label)}"><span class="hm-d">${esc(dlabel(x.iso))}</span><span class="hm-t">${x.state === "cancelled" ? "No lessons" : `${x.lessons} ${noun(x.lessons)}, <span class="nw">${esc(x.span)}</span>`}</span><span class="hm-r">${esc(x.room)}${x.roomKind === "usual" ? " (expected)" : ""}</span>${x.state === "cancelled" ? '<span class="chip Cancelled">Cancelled</span>' : x.state === "part" ? '<span class="chip Late">Part cancelled</span>' : ""}</button>${x.breakAfter ? `<div class="ttt-break">No lessons on ${esc(x.breakAfter)}</div>` : ""}`).join("")}</div>` : ""}`;
  const cx = tt.dates.filter((x) => x.when !== "past" && x.state !== "on");
  const right = [
    abs.length ? `<div class="hm-card"><div class="group-title" style="margin-top:0">Parent absence reports</div>${abs.map((a) => `<div class="hm-row hm-absence-row"><span class="hm-d">${esc(dlabel(a.dateIso))}</span><span class="hm-t wrap"><strong>${pupilNamed(a.pupilName)}</strong> will be absent${a.reason ? ` &middot; ${esc(a.reason)}` : ""}</span><button type="button" class="notebtn sec" data-act="ttopen" data-d="${esc(a.dateIso)}" aria-label="Open the register for ${esc(dlabel(a.dateIso))}">Open register</button></div>`).join("")}</div>` : "",
    cx.length ? `<div class="hm-card"><div class="group-title" style="margin-top:0">Cancelled lessons</div>${cx.map((x) => `<button type="button" class="hm-row" data-act="ttopen" data-d="${x.iso}"><span class="hm-d">${esc(dlabel(x.iso))}</span><span class="hm-t">${x.state === "cancelled" ? "Whole day" : esc(x.reason)}${x.state === "cancelled" && x.reason ? ` &middot; ${esc(x.reason)}` : ""}</span></button>`).join("")}</div>` : "",
    unread.length ? `<div class="hm-card"><div class="group-title" style="margin-top:0">Unread notifications (${unread.length})</div>${unread.slice(0, 3).map((n) => `<button type="button" class="hm-row" data-act="noticeopen" data-id="${esc(n.id)}" data-date="${esc(n.dateIso ?? "")}"><span class="hm-t"><strong>${esc(n.title)}</strong><br><span class="hm-sub">${esc(n.detail)}</span></span></button>`).join("")}</div>` : "",
  ].join("");
  return `<div class="wrap"><div class="content"><div class="phone">${staffTabs()}<div class="card hmcard">
    <div style="padding:12px 16px 4px"><h2 class="pagetitle">${teacherNamed(day.teacherName)}</h2>${day.roleLine ? `<div class="pagesub">${esc(day.roleLine)}</div>` : ""}</div>
    <div class="hm-cols"><div class="hm-l">${left}</div><div class="hm-r2">${right || '<div class="hm-card"><div class="group-title" style="margin-top:0">Needs your attention</div><div class="hm-sub">Nothing right now.</div></div>'}</div></div>
  </div>${teacherInvoiceCard()}</div></div></div>`;
}
const monthOf = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
function notesList(items: NoteItem[], office: boolean): string {
  const rows = items.filter((n) => (nFilter === "all" || (nFilter === "shared") === n.shared) && (!nSubject || n.title === nSubject) && (!office || !nTeacher || n.teacher === nTeacher));
  let last = "";
  const list = rows.map((n) => {
    const m = monthOf(n.iso), head = m !== last ? `<div class="nl-month">${esc(m)}</div>` : ""; last = m;
    const inner = `<span class="nl-top"><strong>${office && n.kind === "pupil" ? pupilNamed(n.title) : esc(n.title)}</strong><span class="nl-date">${esc(n.date)}${n.edited ? " &middot; edited" : ""}</span></span><span class="nl-text">${esc(n.text)}</span><span class="nl-meta"><span class="chip NA">${n.kind === "class" ? "Class note" : "Child note"}</span><span class="chip ${n.shared ? "Present" : "Late"}">${n.shared ? "Visible to parents" : "Staff only"}</span>${office ? `<span class="ghost">${teacherNamed(n.teacher)}</span>` : ""}</span>`;
    return head + (office ? `<div class="nl-row ro">${inner}</div>` : `<button type="button" class="nl-row" data-act="noteopen" data-id="${esc(n.id)}" aria-label="Edit the note for ${esc(n.title)}, ${esc(n.date)}">${inner}</button>${n.kind === "pupil" ? `<div class="note-profile-link">${pupilNamed(n.title)}</div>` : ""}`);
  }).join("");
  const subjects = [...new Set(items.filter((n) => !office || !nTeacher || n.teacher === nTeacher).map((n) => n.title))].sort();
  const teachers = [...new Set(items.map((n) => n.teacher))].sort();
  const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
  return `<div class="filters"><div class="seg" aria-label="Show">${(["all", "shared", "private"] as const).map((k) => `<button class="${nFilter === k ? "on" : ""}" data-act="nfilter" data-v="${k}">${k === "all" ? "All" : k === "shared" ? "Visible to parents" : "Staff only"}</button>`).join("")}</div>
    <div class="frow">${office ? `<div><label>Teacher <select id="nTeacher">${opt("", "All teachers", nTeacher)}${teachers.map((t) => opt(t, t, nTeacher)).join("")}</select></label>${nTeacher ? `<div class="person-selector-link">${teacherNamed(nTeacher)}</div>` : ""}</div>` : ""}<label>${office ? "Pupil or class" : "Pupil or class"} <select id="nSubject">${opt("", "All", nSubject)}${subjects.map((t) => opt(t, t, nSubject)).join("")}</select></label></div>
    <div class="fnote">${rows.length} of ${items.length} ${items.length === 1 ? "note" : "notes"}</div></div>${list || `<div class="logrow"><span class="ghost">${items.length ? "No notes match these filters." : "No notes yet. Write one from a register with the note button, or the class note button on a group."}</span></div>`}`;
}

function noteAddSheet(): string {
  if (!sheet || sheet.kind !== "noteadd" || !nAddDay) return "";
  const d = nAddDay, groups = new Map<string, SlotView[]>();
  for (const x of d.slots.filter((y) => y.kind === "group")) groups.set(x.group ?? "Group lesson", [...(groups.get(x.group ?? "Group lesson") ?? []), x]);
  const ind = d.slots.filter((x) => x.kind === "instrument" && !x.cancelled);
  const opt = (v: string, l: string) => `<option value="${esc(v)}"${v === nAdd.key ? " selected" : ""}>${esc(l)}</option>`;
  const subj = [...[...groups.entries()].map(([g]) => opt("class:" + g, `Whole class: ${g.replace(/ \(.*\)$/, "")}`)), ...[...groups.entries()].flatMap(([, l]) => l.filter((x) => !x.cancelled).map((x) => opt(x.slotId, `Child: ${x.title}`))), ...ind.map((x) => opt(x.slotId, x.title))].join("");
  const cls = nAdd.key.startsWith("class:");
  const ex = cls ? d.classNotes[nAdd.key.slice(6)] : d.slots.find((x) => x.slotId === nAdd.key)?.note;
  const on = !nAdd.text && ex ? ex.shared : nAdd.shared;
  return `<div class="scrim on" data-act="close"></div><div class="sheet on" role="dialog"><button type="button" class="sheetx" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>Add a note</h3>
      <label class="addlbl">Lesson date <select class="subj" id="naDate">${nAddDates.map((x) => `<option value="${x.iso}"${x.iso === nAdd.date ? " selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
      <label class="addlbl">Pupil or class <select class="subj" id="naSubj">${subj}</select></label>
      <textarea id="noteText" placeholder="${cls ? "What did the class cover? What should everyone practise?" : "What did you cover? What should they practise?"}">${esc(nAdd.text || ex?.text || "")}</textarea>
      <button type="button" role="switch" aria-checked="${on ? "true" : "false"}" class="toggle${on ? " on" : ""}" id="shareToggle" data-act="toggle"><span class="tk"></span><span>${cls ? "Visible to all parents in the class" : "Visible to parents in their portal"}</span></button>
      ${ex ? '<div class="note-meta dz">A note already exists for this lesson. Saving replaces its text.</div>' : ""}
      <button class="bigbtn" style="width:100%;margin:0" data-act="noteaddsave" data-whole="${cls ? "1" : ""}">${ex ? "Save changes" : "Save note"}</button></div>`;
}
function noteEditSheet(): string {
  const n = nItems.find((x) => x.id === sheet?.slotId);
  if (!sheet || sheet.kind !== "noteedit" || !n) return "";
  return `<div class="scrim on" data-act="close"></div><div class="sheet on" role="dialog"><button type="button" class="sheetx" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${`<h3>${n.kind === "class" ? "Class note" : "Lesson note"} &middot; ${esc(n.title)}</h3>
      <div class="note-meta" style="margin:0 0 6px">${esc(n.date)}</div>
      <textarea id="noteText">${esc(n.text)}</textarea>
      <button type="button" role="switch" aria-checked="${n.shared ? "true" : "false"}" class="toggle${n.shared ? " on" : ""}" id="shareToggle" data-act="toggle"><span class="tk"></span><span>${n.kind === "class" ? "Visible to all parents in the class" : "Visible to parents in their portal"}</span></button>
      ${nDelAsk ? '<div class="note-meta dz">Delete this note for good? The office keeps a log that it was deleted, not the words.</div>' : ""}
      <button class="bigbtn" style="width:100%;margin:0 0 8px" data-act="noteeditsave" data-id="${esc(n.id)}">Save changes</button>
      ${nDelAsk ? `<div class="del-row"><button class="bigbtn ghostbtn" data-act="notedelno" data-keep="1">Keep it</button><button class="bigbtn danger" data-act="notedelyes" data-id="${esc(n.id)}">Yes, delete it</button></div>` : `<button class="bigbtn ghostbtn cta-r" style="width:100%;margin:0" data-act="notedelask"><span>Delete note${icon("trash")}</span></button>`}`}</div>`;
}
function rpListHtml(): string {
  const q = rpQ.trim().toLowerCase();
  const rows = offList.filter((r) => (!rpTeacher || r.teacher === rpTeacher) && (!q || (r.pupil + " " + r.label + " " + r.teacher).toLowerCase().includes(q)));
  const items = rows.slice(0, rpShown).map((r) => { const open = rpRead === r.key; return `<div class="rp-item"><div class="top"><div><strong>${pupilNamed(r.pupil)}</strong><div class="ghost" style="font-size:13px">${esc(r.label)} &middot; ${teacherNamed(r.teacher)}</div></div></div>${open ? `<div class="rp-body" style="margin-top:8px">${esc(rpReadText)}</div>` : ""}<div class="btns"><button type="button" class="chg rp-read" data-act="rpread" data-key="${esc(r.key)}" aria-expanded="${open}">${open ? "Hide report" : "Read report"}</button></div></div>`; }).join("");
  return `<div class="fnote" aria-live="polite" style="padding:6px 16px">${rows.length ? `Showing ${Math.min(rpShown, rows.length)} of ${rows.length}` : ""}</div>${items || '<div class="logrow"><span class="ghost">No reports match.</span></div>'}${rows.length > rpShown ? `<div style="padding:10px 16px 14px"><button type="button" class="notebtn sec" data-act="rpmore">Show ${Math.min(25, rows.length - rpShown)} more</button></div>` : ""}`;
}
function reportsOfficeCard(): string {
  const o = offRep, st = o.stage;
  const seg = ([["off", "Off"], ["writing", "Writing"], ["published", "Published"]] as [ReportStage, string][]).map(([k, l]) => `<button type="button" aria-pressed="${st === k}" class="${st === k ? "on" : ""}" data-act="rpstage" data-v="${k}">${l}</button>`).join("");
  const ask = rpPublishAsk ? `<div class="alertrow" style="margin:0 0 10px"><div>Publish reports? ${GUEST ? `Reports will be marked published (${o.written} of ${o.total} reports written). Families are not notified.` : `Families will see every report written so far (${o.written} of ${o.total}). Families are emailed once per report, never again if you republish. Reports written later appear as soon as they are saved.`}<div class="btns" style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button type="button" class="chg" data-act="rppublish">Yes, publish</button><button type="button" class="chg" data-act="rpno">Not yet</button></div></div></div>` : "";
  const prog = st === "off" ? "" : `<div class="rp-prog"><strong>${o.written} of ${o.total}</strong> reports written</div>${o.teachers.map((t) => `<div class="rp-row"><span>${teacherNamed(t.name)}</span><span class="ghost">${t.written} of ${t.total}</span></div>`).join("")}`;
  const readers = st === "off" || !offList.length ? "" : `<button type="button" class="rp-fold" data-act="rpreadfold" aria-expanded="${rpListOpen}"><span class="sect-title" style="padding:12px 0">Read reports (${offList.length})</span><span class="rp-chev" aria-hidden="true">${rpListOpen ? "&#9650;" : "&#9660;"}</span></button>${rpListOpen ? `<div class="filters" style="padding:0;border-bottom:0"><div class="frow"><label>Teacher <select id="rpTeacher">${[["", "All teachers"], ...[...new Set(offList.map((r) => r.teacher))].sort().map((t) => [t, t])].map(([v, l]) => `<option value="${esc(v)}"${v === rpTeacher ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label></div><input class="field" id="rpQ" type="search" placeholder="Search" value="${esc(rpQ)}" autocomplete="off" aria-label="Search reports" style="margin-top:12px"></div>` : ""}`;
  return `<div class="card" style="margin-top:4px"><div class="sect-title">End of year reports ${o.year}</div><div style="padding:0 16px 14px"><div class="roletabs rptabs" aria-label="Reports stage">${seg}</div>${ask}${prog}${readers}</div>${readers && rpListOpen ? `<div id="rpList">${rpListHtml()}</div>` : ""}</div>`;
}
function reportsTeacherCard(): string {
  const r = tRep;
  if (r.stage === "off") return "";
  const done = r.items.filter((i) => i.text).length;
  const rows = [...r.items].sort((a, b) => Number(!!a.text) - Number(!!b.text)).map((i) => {
    const open = rpOpen === i.key;
    return `<div class="rp-item"><div class="top"><div><strong>${link("pupil",i.pupilId,i.pupil)}</strong><div class="ghost" style="font-size:13px">${esc(i.label)}</div></div><span class="chip ${i.text ? "Present" : "NA"}">${i.text ? "Written" : "Not written"}</span></div>
      ${open ? `<label class="pf-l" style="display:block;margin-top:12px" for="rpText">Report for ${esc(i.pupil)}</label><textarea id="rpText" class="rp-text" maxlength="4000" placeholder="How has ${esc(i.pupil.split(" ")[0])} got on this year?">${esc(i.text)}</textarea>${rpErr ? `<div class="alertrow" role="alert" style="margin:0 0 8px">${esc(rpErr)}</div>` : ""}
        ${rpDelAsk ? `<div class="note-meta">Remove this report? The office keeps a log that it was removed, not the words.</div><div class="btns" style="display:flex;gap:8px"><button type="button" class="chg warn" data-act="rpdelyes" data-key="${esc(i.key)}">Yes, remove it</button><button type="button" class="chg" data-act="rpdelno">Keep it</button></div>`
        : `<div class="btns" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="chg" data-act="rpsave" data-key="${esc(i.key)}">Save report</button><button type="button" class="chg" data-act="rpclose">Cancel</button>${i.text ? `<button type="button" class="chg warn" data-act="rpdelask">Remove</button>` : ""}</div>`}`
      : `<div class="btns"><button type="button" class="chg" data-act="rpopen" data-key="${esc(i.key)}">${i.text ? "Edit report" : "Write report"}</button></div>`}</div>`;
  }).join("");
  const head = `<button type="button" class="rp-fold" data-act="rpfold" aria-expanded="${rpFold}" style="padding:0 16px"><span class="sect-title" style="padding:12px 0">End of year reports ${r.year} &middot; ${done} of ${r.items.length} written</span><span class="rp-chev" aria-hidden="true">${rpFold ? "&#9650;" : "&#9660;"}</span></button>`;
  if (!rpFold) return `<div class="card" style="margin-top:4px">${head}</div>`;
  return `<div class="card" style="margin-top:4px">${head}<div style="padding:0 16px 8px"><div class="rp-prog"><strong>${done} of ${r.items.length}</strong> written</div></div>${rows}</div>`;
}
function notesView(): string {
  return `<div class="wrap"><div class="content"><div class="phone">${staffTabs()}${reportsTeacherCard()}<div class="card" style="margin-top:12px"><div style="padding:12px 16px 4px"><h2 class="pagetitle">Notes</h2><button type="button" class="bigbtn cta-r" style="width:100%;margin:12px 0 0" data-act="noteadd"><span>Add note${icon("note")}</span></button></div>${notesList(nItems, false)}</div></div></div></div>${noteEditSheet()}${noteAddSheet()}`;
}
let termOpen = false;
let termInput: TermLessonChange | null = null;
let termPreview: ReturnType<MockStore["previewTermLesson"]> | null = null;
let termError = "", termSaved = "", termReviewedInput = "", termNotice = "";
const termNoChange = "The lesson details are unchanged. Choose a different day, time or instrument to review.";
function termSummaryHtml() {
  const x = termPreview;
  const message = termError
    ? `<p class="alertrow" role="alert">${esc(termError)}</p>`
    : `<p role="status">${esc(termNotice || (termReviewedInput ? "Details changed. Review again before saving." : termUnchanged() ? termNoChange : "Review to see which lessons will change. Nothing is saved yet."))}</p>`;
  const datePair = (c: NonNullable<typeof x>["changes"][number]) => `<div class="term-date-pair"><span><b>Before:</b> ${esc(longDate(c.from))}, ${esc(c.oldTime)} · ${esc(c.oldInstrument)}</span><span><b>After:</b> ${esc(longDate(c.to))}, ${esc(c.time)} · ${esc(c.instrument)}</span></div>`;
  const more = x ? x.changes.length - 1 : 0;
  return `<div class="term-summary-head"><h4 id="termSummaryTitle" tabindex="-1">Review lesson change</h4>${x ? `<p><strong>${x.changes.length} ${x.changes.length === 1 ? "lesson" : "lessons"} to change</strong> · ${esc(x.term)}</p><h5 id="termFirstLabel">First changed lesson for ${esc(x.pupil)}</h5><div id="termFirstPair" aria-labelledby="termFirstLabel">${datePair(x.changes[0])}</div>` : message}</div>
    ${x && more ? `<details class="term-detail-wrap"><summary id="termMoreLabel">${more} additional ${more === 1 ? "date" : "dates"} to review</summary><div class="term-detail" id="termDetail" role="region" aria-labelledby="termMoreLabel" tabindex="0"><ul>${x.changes.slice(1).map(c => `<li>${datePair(c)}</li>`).join("")}</ul></div></details>` : ""}
    ${x?.kept.length ? `<p><b>Dates kept:</b> ${esc(x.kept.map(longDate).join(", "))}.</p>` : ""}
    <p class="ghost term-safety">Past lessons stay as they were. No email is sent.</p>`;
}
function termUnchanged() {
  const x = termInput;
  const p = x && store.termLessonOptions().patterns.find(l => l.id === x.slotId);
  return !!x && !!p && p.instrument === x.instrument && new Date(p.date + "T12:00:00Z").getUTCDay() === x.weekday && p.time === `${x.start} - ${x.end}`;
}
const termWeekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function termLessonCard(): string {
  if (!GUEST_PEOPLE || store.session()?.role !== "teacher") return "";
  const {patterns, terms} = store.termLessonOptions();
  if (!patterns.length || !terms.length) return "";
  if (!termOpen) return `<section class="local-person-panel term-panel">${termSaved ? `<p class="alertrow ok" id="termSaved" role="status" tabindex="-1">${esc(termSaved)}</p>` : ""}<button class="notebtn sec" type="button" data-act="termopen">Change recurring lesson</button></section>`;
  const x = termInput!, p = patterns.find(p => p.id === x.slotId) ?? patterns[0];
  const termOptions = terms.flatMap(t => t.dates.map(d => `<option value="${esc(t.id)}|${esc(termWeekStart(d))}"${t.id === x.termId && termWeekStart(d) === x.from ? " selected" : ""}>${esc(t.label)} · ${esc(longDate(termWeekStart(d)))}</option>`)).join("");
  return `<section class="local-person-panel term-panel" aria-labelledby="termTitle"><form id="term-lesson-form" class="local-person-form" novalidate><h3 id="termTitle">Change recurring lesson</h3>
    <div class="term-fields"><label for="termPupil">Pupil and lesson</label><select class="field" id="termPupil" name="slotId" aria-describedby="termCurrentPattern">${patterns.map(y => `<option value="${esc(y.id)}"${y.id === x.slotId ? " selected" : ""}>${esc(y.pupil)} · ${esc(y.instrument)}</option>`).join("")}</select>
    <p id="termCurrentPattern"><strong>Current weekly pattern:</strong> <span class="term-current-name">${esc(p.pupil)} · </span>${termWeekdays[new Date(p.date + "T12:00:00Z").getUTCDay()]}, ${esc(p.time)} · ${esc(p.instrument)}</p>
    <label for="termInstrument">Instrument</label><select class="field" id="termInstrument" name="instrument">${LOCAL_TEACHER_DEPARTMENTS.filter(d => d !== "Kindergarten").map(d => `<option${d===x.instrument ? " selected" : ""}>${esc(d)}</option>`).join("")}</select>
    <label for="termWeekday">New lesson day</label><select class="field" id="termWeekday" name="weekday">${[1,2,3,4,5,6,0].map(d=>`<option value="${d}"${d===x.weekday?" selected":""}>${termWeekdays[d]}</option>`).join("")}</select>
    <div class="term-times"><label for="termStart">Start<input class="field" id="termStart" name="start" type="time" value="${esc(x.start)}"></label><label for="termEnd">End<input class="field" id="termEnd" name="end" type="time" value="${esc(x.end)}"></label></div>
    <label for="termFrom">Start week</label><select class="field" id="termFrom" name="termFrom" aria-describedby="termChosenDate">${termOptions}</select><p id="termChosenDate" class="term-chosen-date">${esc(terms.find(t => t.id === x.termId)?.label ?? "")} · ${esc(longDate(x.from))}</p></div>
    <section id="termPreview" class="term-preview" aria-labelledby="termSummaryTitle">${termSummaryHtml()}</section>
    <div class="local-person-actions term-actions"><button class="bigbtn" type="submit" aria-label="${termPreview ? "Save recurring change" : "Review change"}"><span class="term-review-label${termPreview ? " is-inactive" : ""}" aria-hidden="true"><span class="term-label-wide">Review change</span><span class="term-label-short">Review</span></span><span class="term-save-label${termPreview ? "" : " is-inactive"}" aria-hidden="true"><span class="term-label-wide">Save recurring change</span><span class="term-label-short">Save</span></span></button><button class="notebtn sec" type="button" data-act="termcancel" aria-label="Cancel recurring lesson change">Cancel</button></div>
  </form></section>`;
}
function focusTermTarget(target: HTMLElement | null, anchor: HTMLElement | null = target) {
  if (!target) return;
  target.focus({preventScroll:true});
  const rail = target.closest("#term-lesson-form")?.querySelector<HTMLElement>(".term-actions");
  anchor?.scrollIntoView({block:rail && getComputedStyle(rail).position === "fixed" ? "start" : "nearest", inline:"nearest", behavior:"instant"});
}
function focusTermEntry() {
  focusTermTarget(document.getElementById("termPupil"), document.getElementById("termTitle"));
}
function keepTermFocusVisible(target: HTMLElement) {
  const rail = target.closest("#term-lesson-form")?.querySelector<HTMLElement>(".term-actions");
  if (!rail || getComputedStyle(rail).position !== "fixed" || rail.contains(target)) return;
  const bounds = target.getBoundingClientRect();
  const top = rail.getBoundingClientRect().top;
  if (bounds.bottom > top || bounds.top < 0) {
    window.scrollBy({top:bounds.bottom > top ? bounds.bottom - top + 12 : bounds.top - 12, behavior:"instant"});
  }
}
root.addEventListener("focusin", e => {
  const target = e.target as HTMLElement;
  if (target.id !== "termPupil" && target.id !== "termSummaryTitle") keepTermFocusVisible(target);
});
// Text zoom can resize an open form without emitting a window resize.
const termFocusResize = GUEST_PEOPLE && typeof ResizeObserver === "function" ? new ResizeObserver(() => {
  if (document.activeElement instanceof HTMLElement) keepTermFocusVisible(document.activeElement);
}) : undefined;
window.addEventListener("resize", () => {
  if (document.activeElement instanceof HTMLElement) keepTermFocusVisible(document.activeElement);
}, {passive:true});
function updateTermSummary(form: HTMLElement, focus = false) {
  const summary = form.querySelector<HTMLElement>("#termPreview");
  if (summary) {
    summary.innerHTML = termSummaryHtml();
    if (focus) focusTermTarget(summary.querySelector<HTMLElement>("#termSummaryTitle"));
  }
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submit) {
    submit.setAttribute("aria-label", termPreview ? "Save recurring change" : "Review change");
    submit.querySelector(".term-review-label")?.classList.toggle("is-inactive", !!termPreview);
    submit.querySelector(".term-save-label")?.classList.toggle("is-inactive", !termPreview);
  }
}
function readTermForm(f: FormData): TermLessonChange {
  const [termId,from] = String(f.get("termFrom") ?? "").split("|");
  return {slotId:String(f.get("slotId")??""),termId,from,instrument:String(f.get("instrument")??""),weekday:Number(f.get("weekday")),start:String(f.get("start")??""),end:String(f.get("end")??"")};
}
function timetableView(t: TeacherTimetable): string {
  const weekly = t.weekly.map((w) => `<div class="ttw-row"><span class="ttw-time">${esc(w.time)}</span><span class="ttw-what">${esc(w.title)}${w.pupils ? ` <span class="ghost">&middot; ${w.pupils} ${w.pupils === 1 ? "pupil" : "pupils"}</span>` : ""}</span><span class="chip NA${w.kind === "group" ? "" : " ttw-ind"}">${w.kind === "group" ? "Class" : "Individual"}</span></div>`).join("");
  const rows = t.dates.map((x) => {
    const dt = new Date(x.iso + "T12:00:00Z"), dd = ordSup(dt.getUTCDate()), mm = dt.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    const chip = x.state === "cancelled" ? '<span class="chip Cancelled">Cancelled</span>' : x.state === "part" ? '<span class="chip Late">Part cancelled</span>' : x.when === "today" ? `<span class="chip Present">${dayWord(x.iso)}</span>` : x.when === "past" ? '<span class="chip NA">Past</span>' : "";
    const room = x.roomKind === "usual" ? `${esc(x.room)} (expected)` : esc(x.room);
    return `<button type="button" class="ttt-row${x.state === "cancelled" ? " cx" : ""}${x.when === "past" ? " past" : ""}" data-act="ttopen" data-d="${x.iso}" aria-label="Open the register for ${esc(x.label)}"><div class="tt-date" aria-hidden="true"><span>${esc(dt.toLocaleDateString("en-GB", {weekday:"short", timeZone:"UTC"}))}</span><strong>${dd}</strong><span>${esc(mm)}</span></div>
      <div class="ttt-main"><span class="ttt-n">${x.state === "cancelled" ? "No lessons" : `${x.lessons} ${x.lessons === 1 ? "lesson" : "lessons"}`}</span><span class="ttt-t">${esc(x.span || "-")}</span><span class="ttt-r">${room}</span>${x.reason ? `<span class="ttt-why">${esc(x.reason)}</span>` : ""}</div><span class="tt-st">${chip}</span></button>${x.breakAfter ? `<div class="ttt-break">No lessons on ${esc(x.breakAfter)} (term break)</div>` : ""}`;
  }).join("");
  return `<div class="wrap"><div class="content"><div class="phone">${staffTabs()}<div class="card ttcard">
    <div style="padding:12px 16px 4px"><h2 class="pagetitle">Timetable</h2>
    <div class="pagesub">${teacherNamed(t.teacherName)}</div></div>
    ${termLessonCard()}<div class="ttt-cols"><div class="ttt-l"><div class="group-title">Every lesson day</div>${weekly || '<div class="tt-empty">No lessons yet.</div>'}</div>
    <div class="ttt-r2"><div class="group-title">Lesson dates</div><div class="ttt-head" aria-hidden="true"><span class="tt-hd">Date</span><div class="ttt-main"><span>Lessons</span><span>Times</span><span>Room</span></div><span class="tt-st">Status</span></div>${rows}</div></div>
  </div></div></div></div>`;
}
let officeEdit = false;
let oTab: OfficeTab = "home";
let people: StaffRoleRow[] = [], peopleEdit = "", peopleErr = "", peopleSaved = "", peopleDraft: { held: HeldRole[]; hod: string; children: string[] } | null = null;
const officeTabs = (): string => navHtml([["home", "Home"], ["registers", "Registers"], ...(officeFinanceAccount() ? [["finance", "Finance"]] : []), ["activity", "Activity"], ["people", "People"], ...(!GUEST ? [["onboarding", "Onboarding"]] : []), ["rooms", "Rooms"], ["notes", "Notes"]].map(([key, label]) => ({ key, label, act: "otab" })), oTab, "ptabs otabs" + (SHOW_SWITCH ? " office-compact" : ""), "Office sections");
let eTeacher = "", eDate = "";
let fTeacher = "", fDept = "", fStatus: "all" | "incomplete" | "complete" = "all";
let signInError = "";
let teacher: TeacherDay | null = null;
// onboarding
let joinToken = GUEST ? "" : new URLSearchParams(location.search).get("join") ?? "";
let joinStage: JoinStage = "set", joinErr = "", joinInfo: InviteInfo | null = null;
let forgot: { on: boolean; sent: boolean; email: string } = { on: false, sent: false, email: "" };
const kidMatch = (p: { name: string; detail: string }, q: string) => !q || (p.name + " " + p.detail).toLowerCase().includes(q.trim().toLowerCase());
function kidPicker(): string {
  const chosen = iKids.map((id) => pupils.find((p) => p.id === id)).filter((p): p is { id: string; name: string; detail: string } => !!p);
  const shown = pupils.filter((p) => kidMatch(p, iQuery)).length;
  return `<div class="kidpick"><div class="kp-label">Children on this invite <span class="ghost">(one invite can cover brothers and sisters)</span></div>
    ${chosen.length ? `<div class="kp-chips">${chosen.map((p) => `<span class="kp-chip">${esc(p.name)}<button type="button" data-act="kidrm" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">&times;</button></span>`).join("")}</div>` : '<div class="kp-none">None chosen yet.</div>'}
    <input class="field" id="invSearch" type="search" placeholder="Search by first name or surname" value="${esc(iQuery)}" autocomplete="off" aria-label="Search children">
    <div class="kp-count" id="kidCount" aria-live="polite">${shown} of ${pupils.length} children</div>
    <div class="kp-list" role="group" aria-label="Children">${pupils.map((p) => `<label class="kp-row"${kidMatch(p, iQuery) ? "" : " hidden"} data-s="${esc((p.name + " " + p.detail).toLowerCase())}"><input type="checkbox" data-kid="${esc(p.id)}"${iKids.includes(p.id) ? " checked" : ""}><span><strong>${esc(p.name)}</strong><small>${esc(p.detail)}</small></span></label>`).join("")}<div class="kp-empty"${shown ? " hidden" : ""} id="kidEmpty">No child matches that search.</div></div></div>`;
}
let invites: Invite[] = [], pupils: { id: string; name: string; detail: string }[] = [];
let rDate = "", roomWeek: RoomWeek | null = null, roomMsg = "";
let kgOpen = "";
let roomDraft: Record<string, string> = {}, roomDraftDate = "";
let iRole: "teacher" | "parent" = "teacher", iName = "", iFirst = "", iEmail = "", iKids: string[] = [], iQuery = "", iErr = "", lastInvite: Invite | null = null, copied = false;
const linkFor = (i: Invite) => `${location.origin}/${i.role === "parent" ? "parents" : "staff"}/?join=${i.token}`;
const leaveJoin = () => { joinToken = ""; joinStage = "set"; joinErr = ""; joinInfo = null; history.replaceState(null, "", location.pathname); };
let overview: Overview | null = null;

const BASE = import.meta.env.BASE_URL;
const link = (kind: PersonRef['kind'],id: string | undefined,name: string) => id && name ? personLink(BASE,{kind,id},name) : esc(name);
const teacherNamed = (name: string) => {
  const matches = visibleTeacherNames.filter(t => t.name === name);
  return link('teacher',matches.length === 1 ? matches[0].id : undefined,name);
};
let visibleTeacherNames: {id:string;name:string}[] = [];
let visiblePupilNames: {id:string;name:string}[] = [];
const pupilNamed = (name: string) => {
  const matches = visiblePupilNames.filter(p => p.name === name);
  return link('pupil',matches.length === 1 ? matches[0].id : undefined,name);
};
const visibleParentName = (id: string | undefined,name: string) => link('parent',id && store.parentPerson(id) ? id : undefined,name);
const ownerKey = () => { const s = store.session(); return s ? `${s.role}:${s.userId}` : ''; };
const profileTrail = new PersonTrail<{person:PersonRef|null;tab:OfficeTab;view:TeacherView;date:string}>(root);
// The contact page is a separate document. Preserve this return only for the
// fictional Teacher directory lane, where the ordinary in-memory trail may be lost.
const teacherSearchOrigin = 'fictionalTeacherSearchOrigin', teacherSearchFrom = 'fictionalTeacherSearchFrom';
type TeacherSearchReturn = { owner:string; source:SearchLocation };
let nextTeacherSearchFrom: string | undefined;
function takeTeacherSearchOrigin(): SearchLocation | undefined {
  const entry = history.state?.[teacherSearchOrigin] as TeacherSearchReturn | undefined;
  if (!entry) return;
  const { [teacherSearchOrigin]:_, ...rest } = history.state;
  history.replaceState(rest, '');
  const src = entry.source;
  if (teacherContactsAvailable() && store.session()?.role === 'teacher' && entry.owner === ownerKey() &&
    typeof src?.query === 'string' && src.query.length <= 80 && /^teacher:[\w.+-]{1,180}$/u.test(src.resultId) &&
    Number.isFinite(src.scroll) && Number.isFinite(src.resultScroll) &&
    store.teacherContacts().some(t => `teacher:${t.id}` === src.resultId)) return src;
}
function restoreTeacherSearch(src: SearchLocation) {
  const trigger = root.querySelector<HTMLElement>('.portal-shared-head [data-act="search"]');
  if (trigger) toggleHeaderSearch(trigger, staffSearchItems, src);
}
function backToTeacherSearch(): boolean {
  if (!teacherContactsAvailable() || store.session()?.role !== 'teacher' ||
    person?.kind !== 'teacher' || !history.state?.personFrom || history.state[teacherSearchFrom] !== ownerKey()) return false;
  history.back(); return true;
}
/** /staff/?tour opens Take a tour once signed in. Read before the ?as=office handling cleans the URL. */
const wantTour = new URLSearchParams(location.search).has("tour");
let routedFor = "", urlApplied = false;
/** Read the address bar into the screen state once someone is signed in (so a deep link survives sign-in). */
function applyUrl() {
  const s = store.session(); if (!s || (s.role !== "teacher" && s.role !== "office")) return;
  const r = parseStaffRoute(s.role, routeSegs(BASE, location.pathname));
  tView = r.tView; oTab = (r.oTab === "finance" && !officeFinanceAccount()) || (GUEST && r.oTab === "onboarding") ? "home" : r.oTab; viewDate = r.date; profileOpen = !GUEST && r.profile; person = r.person; urlApplied = true;
}
function syncUrl() {
  if (GUEST_CHOOSER) return;
  const s = store.session(); if (!s || joinToken || (s.role !== "teacher" && s.role !== "office")) return;
  const want = joinPath(BASE, staffSegs(s.role, { tView, oTab, date: viewDate, profile: profileOpen, person }));
  if (want !== location.pathname) {
    if (urlApplied) history.replaceState(null, "", want);
    else {
      const trail = profileTrail.routeState();
      history.pushState(trail && nextTeacherSearchFrom ? {...trail,[teacherSearchFrom]:nextTeacherSearchFrom} : trail, "", want);
    }
  }
  nextTeacherSearchFrom = undefined;
  urlApplied = false;
  syncHeaderLocation();
}

let pfShown: string | undefined = undefined;
let lastDlgTitle = "";
let pfTab: "details" | "password" | "notify" = "details", pfPrefsSaved = "", iEditId = "", iEditEmail = "", iEditErr = "", profileOpen = false, pfSaved = "", pfErr = "", pfPwOk = "", pfPwErr = "", pfName = "", pfPhone = "";
let menuOpen = false, menuView: "main" | "switch" = "main", noticesOpen = false, notices: Notice[] = [];
let hdDay: TeacherDay | null = null;
let person: PersonRef | null = null, pp: import("@cms/core").PupilPage | null = null, tp: import("@cms/core").TeacherPage | null = null, noteFor = "", rpFor = "";
function staffDestinations() {
  const role = store.session()?.role;
  if (role === "teacher") return [...[["register", "Register"], ["timetable", "Timetable"], ["notes", "Notes"], ["messages", "Messages"]].map(([route,label]) => ({href:joinPath(BASE,[route]),label})),
    ...(teacherContactsAvailable() ? [{href:teacherContactsHref('teacher'),label:'Teachers'}] : [])];
  if (role !== "office") return [];
  return [["registers", "Registers"], ...(officeFinanceAccount() ? [["finance", "Finance"]] : []),
    ["activity", "Activity"], ["people", "People"], ...(!GUEST ? [["onboarding", "Onboarding"]] : []),
    ["rooms", "Rooms"], ["notes", "Notes"]].map(([route,label]) => ({href:joinPath(BASE,[route]),label}));
}
let officeFinanceHelp: string | undefined;
function header(forceOut = false): string {
  return headerHtml({
    logo, homeHref: GUEST ? "/explore/" : BASE, destinations: staffDestinations(), session: forceOut ? null : store.session(), open: menuOpen, view: menuView, demo: SHOW_SWITCH, guest: GUEST, exploreChooser: GUEST_CHOOSER,
    other: { current: store.session()?.role === "office" ? "office" : "staff", staffHref: GUEST ? guestRoleLinks.teacher : "/staff/", parentsHref: GUEST ? guestRoleLinks.parent : "/parents/", officeHref: GUEST ? guestRoleLinks.office : "/staff/?as=office", inPlace: true }, accounts: store.demoAccounts().filter((a) => a.role !== "office"), canSwitch: true,
    views: { current: store.session()?.role ?? "", options: store.views().map((v) => ({ role: v, label: v === "office" ? "Office" : v === "parent" ? "Parent" : "Teacher" })) },
    messages: !forceOut && store.session()?.role === "teacher" ? { unread: tmUnread(), active: tView === "messages", act: "ttab" } : undefined,
    notices: !forceOut && store.session()?.role === "teacher" ? { items: notices, open: noticesOpen, showLog: SHOW_SWITCH } : undefined,
    tour: !forceOut && !!store.session(), search: !forceOut,
    guideContext: forceOut || person || profileOpen ? undefined
      : store.session()?.role === "office" && oTab === "finance" ? officeFinanceHelp
      : store.session()?.role === "teacher" && tView === "notes" && rpOpen ? "/guide/teacher-reports" : undefined,
    guide: { label: "User guide", note: "Covers the current Portal" },
  });
}

let signInRole: "teacher" | "office" = "teacher";

function staffTourSteps(role: string): TourStep[] {
  const common: TourStep[] = [
    { title: "Take a tour", body: "A quick look at the controls you can use. Nothing you press on the tour sends a message or changes a record. Skip it any time and come back from your menu." },
    { target: ".hd-avatar", title: "Your menu", body: "Your profile, the people you can switch between and sign out live here.", tryIt: "Try it: press your name to open the menu, then press it again to close." },
    { target: stagingDirectEntry() && matchMedia("(max-width:699px)").matches ? ".hd-avatar" : "[data-act=theme]", title: "Light and dark", body: stagingDirectEntry() && matchMedia("(max-width:699px)").matches ? "The Portal follows your device. To switch between light and dark on your phone, open your account menu." : "The Portal follows your device. Use this to choose light or dark yourself.", tryIt: "Paused during the tour, like all settings. Try it once the tour ends." },
  ];
  if (role === "office") return [...common,
    { target: ".otabs", title: "Office sections", body: separateGuestFinance ? "Home sums up the day. Registers, Activity, People and Rooms each open their own view." : "Home sums up the day. Registers, Finance, Activity, People, Onboarding and Rooms each open their own view.", tryIt: separateGuestFinance ? "Try it: press Registers, then Home to come back." : "Try it: press Finance to see the finance views, then Home to come back." },
    { title: "That is the tour", body: "You can run it again any time from your menu: choose Take a tour." }];
  return [...common,
    { target: ".hd-bell", title: "Notices", body: "Absences parents report and other updates for you arrive here." },
    { target: ".ptabs", title: "Your sections", body: "Home shows today. Register opens the register for a lesson, Timetable shows your week and Notes keeps your lesson notes.", tryIt: "Try it: press Register, then press Home to come back." },
    { title: "That is the tour", body: "You can run it again any time from your menu: choose Take a tour." }];
}
function beginStaffTour(): void {
  const role = store.session()?.role;
  if (!role) return;
  startTour(staffTourSteps(role), () => document.querySelector<HTMLElement>(".hd-avatar")?.focus());
  if (new URLSearchParams(location.search).has("tour")) history.replaceState(null, "", location.pathname);
}
function signInView(): string {
  const office = signInRole === "office";
  const acct = DEMO_ACCOUNTS.find((a) => a.session.role === (office ? "office" : "teacher"))!;
  return `<div class="wrap"><div class="content"><div class="signin-card"><div class="card">
    <div class="roletabs" aria-label="Sign in as">
      <button aria-pressed="${!office}" class="${office ? "" : "on"}" data-act="role" data-role="teacher">Teacher</button>
      <button aria-pressed="${office}" class="${office ? "on" : ""}" data-act="role" data-role="office">Office</button>
    </div>
    <h2 class="signin-title">${office ? "Office sign in" : "Teacher sign in"}</h2>
    <div class="signin-sub">Colourstrings Music School &middot; ${office ? "registers overview and parent messages" : "your lessons and registers"}</div>
    ${SHOW_GOOGLE ? `<button class="gbtn" disabled title="Google sign-in needs a Google OAuth client (not set up yet)" style="opacity:.55;cursor:not-allowed">Continue with Google (not set up yet)</button>
    <div class="divider">or with email</div>` : ""}
    <form id="signin">
      <input class="field" name="email" type="email" autocomplete="username" placeholder="Email address">
      <div class="pwrow"><input class="field" name="password" type="password" autocomplete="current-password" placeholder="Password"><button type="button" class="pwtoggle" data-act="togglepw" aria-label="Show password" aria-pressed="false">Show</button></div>
      <button class="bigbtn" style="width:100%;margin:2px 0 0" type="submit">Sign in${office ? " to the office" : ""}</button>
    </form>
    ${signInError ? `<div class="alertrow" style="margin:12px 0 0">${esc(signInError)}</div>` : ""}
    <div class="stay"><button type="button" class="reset" data-act="forgot">Forgot password?</button></div>
  </div></div></div></div>`;
}

function slotRow(sl: SlotView, withTime = true, future = false, view = false): string {
  const info = sl.status ? statusInfo(sl.status) : null;
  const emailBtn = view ? "" : GUEST ? `<button class="notebtn cta-r guest-message${sl.messageSaved ? " local-saved" : ""}" data-act="email" data-id="${sl.slotId}"><span>Message${icon("mail")}</span></button>` : sl.emailed ? `<button class="sentbtn cta-r" data-act="email" data-id="${sl.slotId}"><span>Queued${icon("mail")}</span></button>`
    : `<button class="notebtn cta-r" data-act="email" data-id="${sl.slotId}"><span>Email${icon("mail")}</span></button>`;
  const name = `<span class="name">${link("pupil",sl.pupilId,sl.title)}${sl.hasNote ? '<span class="note-dot" title="Has a lesson note"></span>' : ""}</span>`;
  const chipHtml = sl.cancelled ? '<span class="chip NA">Cancelled</span>' : info ? `<span class="chip ${info.chip}">${esc(info.label)}</span>` : future ? '<span class="opens">Opens on the day</span>' : view ? '<span class="opens">Not marked</span>' : '<span class="chip Unmarked">Not marked</span>';
  return `<div class="rrow">
    <div class="pupil${view ? " vo" : ""}${info || future || view ? "" : " unmarked"}${withTime ? " timed" : ""}"${(future && !info) || view ? "" : ` data-act="status" data-id="${sl.slotId}" role="button" tabindex="0" aria-label="Set status for ${esc(sl.title)}${withTime ? ", " + esc(sl.time) : ""}"`}>
      ${withTime ? `<span class="ltime">${esc(sl.time)}</span>` : ""}${name}
      ${GUEST && !view ? '<div class="guest-register-actions">' : ''}
      ${view ? "" : `<button class="notebtn nb-w${sl.group ? "" : " cta-r"}" data-act="note" data-id="${sl.slotId}"${sl.group ? ` aria-label="Note for ${esc(sl.title)}"` : ""}>${sl.group ? (sl.hasNote ? "Note" : "+ Note") : `<span>Note${icon("note")}</span>`}</button>`}${emailBtn}${chipHtml}
      ${GUEST && !view ? '</div>' : ''}</div></div>`;
}

function regList(d: TeacherDay): string {
  const fut = d.when === "future";
  const vw = d.when === "past" && !d.canEdit && !officeEdit;
  type Unit = { start: string; html: string };
  const units: Unit[] = [];
  const classes = new Map<string, SlotView[]>();
  for (const x of d.slots) {
    if (x.kind === "instrument") { units.push({ start: x.time.split(" - ")[0], html: slotRow(x, true, fut, vw) }); continue; }
    const k = x.group ?? "Group lesson"; classes.set(k, [...(classes.get(k) ?? []), x]);
  }
  for (const [name, g] of classes) {
    const left = g.filter((s) => !s.status).length;
    const span = g[0].time;
    // Each class is a card, collapsed by default so a long day does not scroll forever; opening it shows the register for that class.
    const open = regOpen.has(name);
    const kids = `${g.length} ${g.length === 1 ? "child" : "children"}`;
    const count = fut || vw ? kids : left ? `${left} left` : "all marked";
    const head = `<button type="button" class="gcard-head" data-act="regfold" data-k="${esc(name)}" aria-expanded="${open}"><span class="ltime">${esc(span)}</span>
      <span class="gname">${esc(name)}${open ? ` &middot; ${kids}${fut || vw ? "" : ` &middot; ${left ? `${left} left` : "all marked"}`}` : ""}</span>
      <span class="gcard-pill">${count} <span class="rp-chev" aria-hidden="true">${open ? "&#9660;" : "&#9654;"}</span></span></button>`;
    const groupSaved = GUEST && g.some(s => s.classMessageSaved);
    const body = open ? `<div class="gcard-body">${vw ? "" : `<div class="gbtns${GUEST ? " guest-class-actions" : ""}"><button class="notebtn sec cta-r${groupSaved ? " local-saved" : ""}" data-act="emailgroup" data-id="${g[0].slotId}"><span>${GUEST ? "Message all" : "Email all"}${icon("mail")}</span></button>
      <button class="notebtn sec cta-r${d.classNotes[name] ? ' local-saved' : ''}" data-act="classnote" data-id="${g[0].slotId}"${d.classNotes[name] ? ' aria-description="Class note saved"' : ''}><span>${d.classNotes[name] ? 'Edit class note' : 'Class note'}${icon("note")}</span></button>
      ${left && !fut && !d.cancelled ? `<button class="notebtn sec" data-act="allgroup" data-group="${esc(name)}"><span>All present (${left})</span></button>` : ""}</div>
      <div class="note-meta">Class note: every parent in the class sees it. For one child, use their own child note: only that child&#39;s parents see it.</div>`}</div>` : "";
    units.push({ start: span.split(" - ")[0], html: `<div class="gcard${open ? " open" : ""}">${head}${body}</div>${open ? g.map((x) => slotRow(x, false, fut, vw)).join("") + `<button type="button" class="gcard-fold" data-act="regfold" data-k="${esc(name)}" aria-label="Hide ${esc(name)}"><span class="rp-chev" aria-hidden="true">&#9650;</span></button>` : ""}` });
  }
  units.sort((p, q) => p.start.localeCompare(q.start));
  return `<div class="reglist">${units.map((u) => u.html).join("")}</div>`;
}

function dateBar(d: TeacherDay): string {
  const chip = (x: TeacherDay["dates"][number]) => {
    const word = x.cancelled ? "cancelled" : x.when === "today" ? (dayWord(x.iso) === "Today" ? "today" : "register") : x.when;
    return `<button class="dp${x.iso === d.date ? " on" : ""}${x.cancelled ? " cx" : ""}" data-act="date" data-d="${x.iso}"><span class="dn">${esc(x.label)}</span><span class="ds">${word}</span></button>`;
  };
  const now = d.dates.filter((x) => x.when !== "past");
  const past = d.dates.filter((x) => x.when === "past" && !x.old);
  const inc = past.filter((x) => x.incomplete).sort((a, b) => a.iso.localeCompare(b.iso));
  const cur = d.when === "past" ? d.dates.find((x) => x.iso === d.date) : undefined;
  const target = (cur ? inc.find((x) => x.iso > cur.iso) : undefined) ?? inc[0] ?? past[0];
  let toggle = "";
  if (target || cur) {
    const shown = cur ?? target!;
    const showCur = !!cur;
    const bad = showCur ? !!cur!.incomplete && !cur!.old : inc.length > 0;
    const dn = showCur ? shown.label : "Earlier";
    const ds = showCur ? (cur!.old ? "closed" : cur!.incomplete ? "incomplete" : "done") : inc.length ? `${inc.length} incomplete` : "all done";
    toggle = `<button type="button" class="dp earlier${showCur ? " on" : ""}${bad ? " inc" : ""}" data-act="date" data-d="${showCur && !inc.length && !target ? shown.iso : (target ?? shown).iso}"${showCur ? ' aria-current="date"' : ""}><span class="dn">${esc(dn)}</span><span class="ds">${ds}</span></button>`;
  }
  return `<div class="dates" aria-label="Date">${now.filter((x) => x.when === "today").map(chip).join("")}${toggle}${now.filter((x) => x.when !== "today").map(chip).join("")}</div>`;
}

function teacherView(d: TeacherDay): string {
  const locked = d.when === "future" || !!d.cancelled || !d.canEdit;
  const bulkEligible = d.slots.filter(slot => !slot.cancelled && !slot.status).length;
  const oe = officeEdit;
  const cancellationResult = ["All lessons cancelled", "Class cancelled", "Lesson cancelled", "Cancellation undone"].includes(flash);
  const banner = cancellationResult
    ? `<div class="banner ${d.cancelled ? "cx" : "pending"}" data-cx-result role="status" tabindex="-1">${esc(flash)}${d.cancelled?.reason ? `: ${esc(d.cancelled.reason)}` : ""}</div>`
    : d.cancelled
    ? `<div class="banner cx">Cancelled${d.cancelled.reason ? `: ${esc(d.cancelled.reason)}` : ""}</div>`
    : d.when === "future"
    ? ""
    : d.when === "past" && !d.canEdit
    ? `<div class="banner fut">This register is more than 4 weeks old, so you can look at it but not change it. If something needs correcting, ask the office.</div>`
    : d.slots.length === 0 ? `<div class="banner pending"><span>No lessons on this day yet.</span></div>` : flash ? `<div class="banner pending" aria-live="polite"><span class="saved show">${esc(flash)}</span></div>` : "";
  const alerts = d.absenceAlerts.map((a) => `<div class="alertrow"><strong>${a.changedAt ? "Parent report (updated):" : "Parent report:"}</strong>&nbsp;${pupilNamed(a.pupilName)} will be absent ${esc(a.date)}${a.reason ? ` - "${esc(a.reason)}"` : ""} <span class="ghost" style="margin-left:auto;flex:none">${a.changedAt ? "updated " + esc(a.changedAt) : esc(a.at)}</span></div>`).join("");
  return `<div class="wrap"><div class="content"><div class="phone">${oe ? "" : staffTabs()}<div class="card${oe ? " officemode" : ""}">
    <div style="padding:12px 16px 4px"><h2 class="pagetitle">${esc(longDate(d.date))}</h2>
    <div class="pagesub">${teacherNamed(d.teacherName)} &middot; ${esc(d.room)}</div></div>
    ${oe ? `<div class="banner pastb"><span>Office editing <strong>${teacherNamed(d.teacherName)}</strong>'s register &middot; every change is logged with your name</span></div><div class="dayactions"><button class="notebtn sec" data-act="officeback">&larr; Back to the office</button></div>` : ""}${dateBar(d)}
<div class="dayactions${d.when === "past" && !d.canEdit && !oe ? " hide" : ""}">${!oe && !d.cancelled && (d.canEdit || d.when === "future") ? `<button class="notebtn sec pri cta-r" data-act="addlesson"><span>Add a lesson${icon("plus")}</span></button>` : ""}${d.when === "past" && !d.canEdit && !oe ? "" : (d.cancelled ? `<button class="notebtn sec cta-r" data-act="restore"><span>Undo cancellation${icon("undo")}</span></button>` : `<button class="notebtn sec warn cta-r" data-act="cancelask"><span>Cancel a lesson${icon("cancel")}</span></button>`)}</div>
${d.partCancels.map((c) => `<div class="cxrow"><span>Cancelled: <strong>${esc(c.label)}</strong>${c.reason ? ` (${esc(c.reason)})` : ""}${c.email ? ' <span class="ghost">parents to be emailed (queued)</span>' : ""}</span><button class="notebtn sec cta-r" data-act="uncx" data-k="${esc(c.key)}" aria-label="${esc(`Undo cancellation: ${c.label}`)}"><span>Undo${icon("undo")}</span></button></div>`).join("")}
    ${oe && !cancellationResult ? "" : banner}${bulkEligible && !locked ? `<div class="allday" style="padding:8px 16px 0"><button class="notebtn sec" data-act="allday" aria-describedby="bulk-register-count">All present for the day</button><div id="bulk-register-count" class="ghost" style="margin-top:6px;font-size:12px">Marks ${bulkEligible} unmarked ${bulkEligible === 1 ? "lesson" : "lessons"}</div></div>` : ""}${alerts}
    ${regList(d)}
  </div></div></div></div>`;
}

function teacherSelectorProfile(teacher: {id:string;name:string}|undefined,description:string): string {
  return teacher ? `<span class="person-selector-link">${link('teacher',teacher.id,description + ': ' + teacher.name)}</span>` : '';
}
function filterBar(o: Overview): string {
  const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
  const active = fTeacher || fDept || fStatus !== "all";
  return `<div class="filters"><div class="seg">${(["all", "incomplete", "complete"] as const).map((k) => `<button class="${fStatus === k ? "on" : ""}" data-act="fstatus" data-v="${k}">${k === "all" ? "All" : k === "incomplete" ? "Incomplete" : "Complete"}</button>`).join("")}</div>
    <div class="frow"><div><label>Teacher <select id="fTeacher">${opt("", "All teachers", fTeacher)}${o.teachers.map((t) => opt(t.id, t.name, fTeacher)).join("")}</select></label>${teacherSelectorProfile(o.teachers.find(t => t.id === fTeacher),"Profile")}</div>
    <label>Department <select id="fDept">${opt("", "All departments", fDept)}${o.departments.map((d) => opt(d.name, `${d.name} (head: ${d.head})${d.lessons ? "" : ""}`, fDept)).join("")}</select></label></div>
    <div class="fnote">Showing ${o.rows.length} of ${o.totalTeachers} teachers${active ? ` &middot; <button type="button" class="reset" data-act="fclear">clear filters</button>` : ""}${fDept ? ` &middot; counts are for ${esc(fDept)} lessons only` : ""}</div></div>`;
}

function roomsCard(): string {
  const w = roomWeek; if (!w) return "";
  return `<section class="card rooms-card" aria-labelledby="rooms-title"><h2 id="rooms-title" class="rooms-title">Room assignments</h2>
    <div class="filters rooms-editor" style="border:0"><div class="frow"><label>Lesson date <select id="rDate">${w.dates.map((d) => `<option value="${d.iso}"${d.iso === w.date ? " selected" : ""}>${esc(d.label)}</option>`).join("")}</select></label></div>
    <div class="rooms-columns" aria-hidden="true"><span>Room</span><span>Teacher</span></div>
    <ul class="rooms-list" aria-label="Room assignments">${w.rows.filter((r) => !r.kgChildOf).map((r) => {
      const kids = w.rows.filter((x) => x.kgChildOf === r.teacherId);
      const who = kids.length ? r.name.match(/^(.*) (\([^()]*\))$/) : null;
      const whoName = who?.[1] ?? r.name;
      const primary = visibleTeacherNames.find(t => t.id === r.teacherId && t.name === whoName);
      const label = `<span class="room-name">${primary ? personLink(BASE,{kind:'teacher',id:primary.id},whoName) : esc(whoName)}${who ? `<br><span class="kgteam-who">${esc(who[2])}</span>` : ''}</span>`;
      const input = (x: RoomWeek["rows"][number]) => {
        const expected = x === r ? (x.usual ? `${x.usual} (expected)` : "Room TBC") : (x.usual ? `Same as the other groups: ${x.usual}` : "Same as the other groups");
        const hint = x === r && x.usual ? `${esc(x.usual)} <span class="room-expectation">expected</span>` : esc(expected);
        return `<div class="roomrow"><div class="room-edit-field"><input class="field" aria-label="Room for ${esc(x.name)}" data-room="${esc(x.teacherId)}" value="${esc(roomDraftDate === w.date && x.teacherId in roomDraft ? roomDraft[x.teacherId] : x.room)}" placeholder="${esc(expected)}" maxlength="60" autocomplete="off"><span class="room-placeholder" aria-hidden="true">${hint}</span></div>${x === r ? label : `<span class="room-name">${esc(x.name)}</span>`}</div>`;
      };
      const open = kgOpen === r.teacherId;
      return `<li class="room-assignment">${input(r)}${kids.length ? `<button type="button" class="notebtn sec kgtoggle" data-act="kgtoggle" data-k="${esc(r.teacherId)}" aria-expanded="${open}">Groups <span class="rp-chev" aria-hidden="true">${open ? "&#9650;" : "&#9660;"}</span></button><div class="kgsub" data-kg="${esc(r.teacherId)}" style="display:${open ? "" : "none"}">${kids.map((x) => input(x)).join("")}</div>` : ""}</li>`;
    }).join("")}</ul>
    ${roomMsg ? `<div class="alertrow ok" role="status" style="margin:8px 0 0">${esc(roomMsg)}</div>` : ""}
    <button type="button" class="bigbtn rooms-save" data-act="saverooms">Save</button>
    </div></section>`;
}
function officeView(o: Overview): string {
  const rows = o.rows.map((r) => `<tr><td class="who">${link("teacher",r.teacherId,r.teacher)}</td><td data-label="Lessons">${esc(r.lessons)}</td><td data-label="Marked">${r.marked}/${r.total}</td>
    <td data-label="Status"><span class="pill ${r.state}">${esc(r.stateText)}</span></td><td data-label="Last saved">${esc(r.lastSaved)}</td></tr>`).join("");
  const tn = o.teachers.find((t) => t.id === fTeacher)?.name;
  const absL = o.absences.filter((a) => !tn || a.teacher === tn), cxL = o.cancellations.filter((c) => !tn || c.teacher === tn);
  const dateGroups = <T extends { date: string }>(rows: T[], one: (r: T) => string): string => {
    const seen: string[] = []; for (const r of rows) if (!seen.includes(r.date)) seen.push(r.date);
    return seen.map((d) => `<div class="upg"><div class="upgd">${esc(d)}</div>${rows.filter((r) => r.date === d).map(one).join("")}</div>`).join("");
  };
  const abs = absL.length ? dateGroups(absL, (a) => `<div class="upr k-absence"><div class="upd">${link("pupil",a.pupilId,a.pupilName)}</div><div class="ups">Absence reported</div><div class="upn">with ${teacherNamed(a.teacher)}${a.reason ? ` &middot; ${esc(a.reason)}` : ""}</div><div class="upn">${a.changedAt ? `Updated by a parent at ${esc(a.changedAt)}` : `Reported ${esc(a.at)}`}</div></div>`) : '<div class="upempty">No absences reported.</div>';
  const cx = cxL.length ? dateGroups(cxL, (c) => `<div class="upr k-cancelled"><div class="upd">${teacherNamed(c.teacher)}</div><div class="ups">Cancelled</div><div class="upn">${esc(c.scope.charAt(0).toUpperCase() + c.scope.slice(1))}${c.reason ? ` &middot; ${esc(c.reason)}` : ""}</div>${c.emailRequested ? '<div class="upn">Parents to be emailed (queued)</div>' : ""}</div>`) : '<div class="upempty">No cancelled dates.</div>';
  const au = o.audit.length ? o.audit.map((a) => `<div class="logrow"><span class="t">${esc(a.at)}</span><span><strong>${esc(a.who)}</strong> ${esc(a.what)}</span></div>`).join("") : '<div class="logrow"><span class="ghost">No changes yet</span></div>';
  const em = offThreads.length ? offThreads.map((t) => `<div class="msg-card"><div class="msg-h"><strong>${esc(t.subject)}</strong><span class="ghost">${esc(t.at)}</span></div><div class="msg-to">${t.startedBy === "parent" ? `A parent to ${teacherNamed(t.to)}` : `${teacherNamed(t.teacher ?? "")} to ${esc(t.to)}`}${t.localOnly ? " · Not delivered" : ""}</div>${t.body ? `<div class="msg-body">${messageHtml(t.body, t.bodyHtml)}</div>` : ""}${t.families.map((f) => `<div class="msg-fam"><div class="msg-fn">${visibleParentName(f.msgs.slice().reverse().find(m => m.from === "parent")?.by,f.name)}</div>${f.msgs.map((m) => `<div class="msg-b ${m.from}"><div class="msg-w">${m.from === "parent" ? visibleParentName(m.by,m.name) : teacherNamed(m.name)} &middot; ${esc(m.at)}${"localOnly" in m && m.localOnly ? " · Not delivered" : ""}</div><div class="msg-t">${messageHtml(m.text, m.textHtml)}</div></div>`).join("")}</div>`).join("")}</div>`).join("") : '<div class="logrow"><span class="ghost">None yet.</span></div>';
  const reg_card = `<div class="card">
    <div class="dash-head"><h2>Registers &middot; ${esc(longDate(o.date))}</h2><span class="live">Live</span></div>
    ${filterBar(o)}
    <table class="dash"><thead><tr><th>Teacher</th><th>Lessons</th><th>Marked</th><th>Status</th><th>Last saved</th></tr></thead><tbody>${rows || '<tr><td class="who ghost">No teachers match these filters</td></tr>'}</tbody></table></div>`;
  const edit_card = `<div class="card" style="margin-top:16px"><div class="sect-title">Edit a past register</div>
      <div class="filters" style="border:0"><div class="frow"><div><label>Teacher <select id="eTeacher">${o.teachers.map((t) => `<option value="${esc(t.id)}"${t.id === (eTeacher || o.teachers[0]?.id) ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label>${teacherSelectorProfile(o.teachers.find(t => t.id === (eTeacher || o.teachers[0]?.id)),"Profile")}</div>
      <label>Date <select id="eDate">${o.pastDates.map((d) => `<option value="${d.iso}"${d.iso === (eDate || o.pastDates[0]?.iso) ? " selected" : ""}>${esc(d.label)}</option>`).join("")}</select></label></div>
      <button class="bigbtn" style="width:100%;margin:10px 0 0" data-act="openedit">Open register to edit</button>
</div></div>`;
  const inv_card = `<div class="card" style="margin-top:16px"><div class="sect-title">Invite a teacher or parent</div>
      <div class="invform" style="padding:0 16px 14px">
        <div class="roletabs" aria-label="Invite as"><button aria-pressed="${iRole === "teacher"}" class="${iRole === "teacher" ? "on" : ""}" data-act="invrole" data-role="teacher">Teacher</button><button aria-pressed="${iRole === "parent"}" class="${iRole === "parent" ? "on" : ""}" data-act="invrole" data-role="parent">Parent</button></div>
        <input class="field" id="invName" placeholder="${iRole === "teacher" ? "Teacher's name" : "Family name"}" value="${esc(iName)}" autocomplete="off">
        ${iRole === "parent" ? `<input class="field" id="invFirst" placeholder="Parent first name (optional)" value="${esc(iFirst)}" maxlength="30" autocomplete="off">` : ""}
        <input class="field" id="invEmail" type="email" inputmode="email" placeholder="Email address" value="${esc(iEmail)}" autocomplete="off">
        ${iRole === "parent" ? kidPicker() : ""}
        ${iErr ? `<div class="alertrow" role="alert" style="margin:0 0 8px">${esc(iErr)}</div>` : ""}
        <button class="bigbtn" style="width:100%;margin:0" data-act="invitego">Create invite link</button>
        <div class="fnote">The link works once and expires after 7 days. Creating a new one for the same address stops the old link. Copy the link and send it to them.</div>
      </div>
      ${lastInvite ? `<div style="padding:0 16px 14px"><div class="note-meta" style="margin:0 0 6px">Invite for ${esc(lastInvite.name)}</div>
        <div class="invlink">${lastInvite.role === "teacher" ? "Hi " + esc(lastInvite.name.split(" ")[0]) + ", " : lastInvite.firstName ? "Hi " + esc(lastInvite.firstName) + ", " : "Hello, "}${lastInvite.role === "teacher" ? "you have been invited to the Colourstrings staff site" : `you have been invited to follow lessons for ${esc(joinNames(lastInvite.children))} at Colourstrings`}. Set your password here (one use, 7 days): <span style="overflow-wrap:anywhere;word-break:break-all">${esc(linkFor(lastInvite))}</span></div>
        <div class="btns" style="display:flex;gap:8px;margin-top:8px"><button class="chg" data-act="invcopy">${copied ? "Copied" : "Copy link"}</button><a class="chg" style="text-decoration:none;display:inline-flex;align-items:center" href="${esc(linkFor(lastInvite))}" target="_blank" rel="noopener">Open invite page</a></div></div>` : ""}
    </div>`;
  const inv_list = `<div class="card invsent" style="margin-top:16px"><div class="sect-title">Invites sent <span class="ghost">(${invites.length})</span></div>
      <div class="invlist">
      ${invites.length ? invites.map((i) => `<div class="invrow"><div class="top"><strong>${esc(i.name)}${i.firstName ? ` <span class="ghost" style="font-weight:400">(${esc(i.firstName)})</span>` : ""}</strong><span class="chip ${i.state === "accepted" ? "Present" : i.state === "pending" ? "Late" : "NA"}">${i.state === "accepted" ? "Joined" : i.state === "pending" ? "Waiting" : i.state === "expired" ? "Expired" : i.state === "replaced" ? "Replaced by a newer link" : "Cancelled"}</span></div>
        <div class="meta">${i.role === "teacher" ? "Teacher" : "Parent of " + esc(joinNames(i.children))} &middot; ${esc(i.email)} &middot; ${i.state === "accepted" ? "joined " + esc(i.acceptedAt ?? "") : "invited " + esc(i.at)}</div>
        ${i.state !== "accepted" ? (invCancelAsk === i.id ? `<div class="meta">Cancel this invite? The link stops working straight away.</div><div class="btns"><button class="chg" data-act="invrevokeno" data-id="${esc(i.id)}">Keep it</button><button class="chg warn" data-act="invrevokeyes" data-id="${esc(i.id)}">Yes, cancel it</button></div>` : `<div class="btns"><button class="chg" data-act="invnew" data-id="${esc(i.id)}">${i.state === "pending" ? "New link" : "Invite again"}</button>${i.state === "pending" ? `<button class="chg warn" data-act="invrevokeask" data-id="${esc(i.id)}">Cancel invite</button>` : ""}</div>`) : ""}</div>`).join("") : '<div class="logrow"><span class="ghost">No invites yet.</span></div>'}
      </div>
    </div>`;
  const done = o.rows.filter((r) => r.state === "ok").length, open = o.rows.filter((r) => r.state !== "ok");
  const tile = (n: string | number, l: string, tab: string, sub = "") => `<button type="button" class="oh-tile" data-act="otab" data-tab="${tab}"><span class="n">${n}</span><span class="l">${l}</span>${sub ? `<span class="s">${sub}</span>` : ""}</button>`;
  const homeTab = `<div class="oh-tiles">${tile(`${done}/${o.rows.length}`, "Registers done", "registers", esc(longDate(o.date)))}${tile(o.absences.length, o.absences.length === 1 ? "Absence reported" : "Absences reported", "home", "by parents, upcoming")}${tile(o.cancellations.length, o.cancellations.length === 1 ? "Cancelled date" : "Cancelled dates", "home", "by teachers")}${tile(o.emails.length, GUEST ? (o.emails.length === 1 ? "Message logged" : "Messages logged") : (o.emails.length === 1 ? "Email logged" : "Emails logged"), "activity", GUEST ? "" : "from teachers")}</div>
    <div class="ogrid"><div class="card" style="margin-top:16px"><div class="sect-title">Registers still to finish</div>${open.length ? open.map((r) => `<div class="logrow nowrapx"><span style="flex:1 1 auto;min-width:0"><strong>${link("teacher",r.teacherId,r.teacher)}</strong> <span class="ghost">${esc(r.lessons).split(" + ").map((x) => `<span style="white-space:nowrap">${x}</span>`).join(" + ")}</span></span><span class="pill ${r.state}" style="margin-left:auto;flex:none;white-space:nowrap">${esc(r.stateText)}</span></div>`).join("") + `<div style="padding:10px 16px 14px"><button class="bigbtn cta-r" style="width:100%;margin:0" data-act="otab" data-tab="registers"><span>Open registers${icon("register")}</span></button></div>` : '<div class="logrow"><span class="ghost">All registers are done.</span></div>'}</div>
    <div class="card" style="margin-top:16px"><div class="sect-title">Upcoming absences reported by parents</div>${abs}<div class="sect-title">Cancelled dates</div>${cx}</div></div>`;
  const regTab = `<div class="ogrid ogreg"><div style="margin-top:16px">${reg_card}</div><div class="ocol">${edit_card}</div></div>`;
  const actTab = `<div class="ogrid">${auditCard(o.audit)}<div class="card" style="margin-top:16px"><div class="sect-title">${GUEST ? "Message history" : "Emails"}</div>${composeCard()}${em}</div></div>`;
  const notesTab = `${reportsOfficeCard()}<div class="card" style="margin-top:12px"><div style="padding:12px 16px 0"><h2 class="pagetitle" style="font-size:20px">Notes</h2></div>${notesList(nItems, true)}</div>`;
  const body = oTab === "notes" ? notesTab : oTab === "home" ? homeTab : oTab === "registers" ? regTab : oTab === "rooms" ? `<div class="oh-one">${roomsCard()}</div>` : oTab === "people" ? `<div class="oh-one">${peopleCard()}</div>` : oTab === "onboarding" ? `<div class="ogrid">${onboardCard()}${GUEST ? "" : `<div>${inv_card}${inv_list}</div>`}</div>` : actTab;
  return `<div class="wrap"><div class="content"><div class="wide">${officeTabs()}${body}
  </div></div></div>`;
}

const cancellableSlots = (day: TeacherDay) => day.slots.filter(slot => !slot.cancelled);
const cancellableClasses = (day: TeacherDay) => [...new Set(cancellableSlots(day).flatMap(slot => slot.group ? [slot.group] : []))];
const cancellationLessonLabel = (day: TeacherDay, slot: SlotView) => {
  const pupil = slot.pupilId ? day.pupils.find(item => item.id === slot.pupilId)?.name : undefined;
  const name = pupil && pupil !== slot.title ? `${pupil} · ${slot.title}` : slot.title;
  return `${slot.time.split(" - ")[0]} · ${name}`;
};
function cancellationTarget(day: TeacherDay, draft: CancelDraft): CancelDraft["review"] {
  if (day.date !== draft.date || day.cancelled) return;
  const slots = cancellableSlots(day);
  if (draft.scope === "lesson") {
    const slot = slots.find(item => item.slotId === draft.lesson);
    if (slot) return {scope: {kind:"lesson", slotId:slot.slotId}, label:cancellationLessonLabel(day, slot)};
  } else if (draft.scope === "class" && cancellableClasses(day).includes(draft.className)) {
    return {scope: {kind:"class", group:draft.className}, label:draft.className};
  } else if (draft.scope === "day" && slots.length) {
    return {scope: {kind:"day"}, label:"All lessons"};
  }
}
function openCancellation(day: TeacherDay, slotId = ""): Sheet {
  return {kind:"cancel", slotId, draft:{date:day.date, scope:"lesson", lesson:slotId, className:"", reason:"", email:false}};
}
function readCancellationDetails(draft: CancelDraft) {
  draft.reason = root.querySelector<HTMLTextAreaElement>("#cxReason")?.value ?? draft.reason;
  draft.email = root.querySelector<HTMLInputElement>("#cxEmail")?.checked ?? draft.email;
  draft.lesson = root.querySelector<HTMLSelectElement>("#cxLesson")?.value ?? draft.lesson;
  draft.className = root.querySelector<HTMLSelectElement>("#cxClass")?.value ?? draft.className;
}
function cancellationSheet(day: TeacherDay, draft: CancelDraft): string {
  const opt = (value: string, label: string, current: string) => `<option value="${esc(value)}"${value === current ? " selected" : ""}>${esc(label)}</option>`;
  const slots = cancellableSlots(day), classes = cancellableClasses(day);
  const selected = cancellationTarget(day, draft);
  const failure = draft.error ? `<p class="alertrow" role="alert">${esc(draft.error)}</p>` : "";
  const when = esc(longDate(draft.date));
  const review = draft.review;
  const action = draft.scope === "day" ? "all lessons" : draft.scope === "class" ? "class" : "lesson";
  const options = `<label class="addlbl">What to cancel <select class="subj" id="cxScope" data-cx-focus>
    ${opt("lesson", "One lesson", draft.scope)}${classes.length ? opt("class", "One class", draft.scope) : ""}${opt("day", "All lessons on this date", draft.scope)}</select></label>`;
  const subject = draft.scope === "lesson" ? `<label class="addlbl">Lesson <select class="subj" id="cxLesson">${opt("", "Choose a lesson", draft.lesson)}${slots.map(slot => opt(slot.slotId, cancellationLessonLabel(day, slot), draft.lesson)).join("")}</select></label>`
    : draft.scope === "class" ? `<label class="addlbl">Class <select class="subj" id="cxClass">${opt("", "Choose a class", draft.className)}${classes.map(group => opt(group, group, draft.className)).join("")}</select></label><p id="cxClassName" class="ghost cx-class-name"${draft.className ? "" : " hidden"}>${esc(draft.className)}</p>`
    : `<p class="ghost cx-explainer">This applies to every lesson on this date.</p>`;
  return `<div class="scrim on" data-act="close"></div><div class="sheet on sheet-md cancellation-sheet" role="dialog"><button type="button" class="sheetx" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    ${review ? `<h3 tabindex="-1" data-cx-focus>Confirm cancellation</h3><div class="cx-summary" id="cxSummary"><div><strong>${esc(review.label)}</strong></div><div>${when}</div>${draft.reason.trim() ? `<div>Reason: ${esc(draft.reason.trim())}</div>` : ""}<div>${draft.email ? (GUEST ? "Parent email requested. No email will be sent." : "The parents will be marked for an email.") : "No email requested."}</div></div>${failure}
      <div class="cx-buttons"><button type="button" class="bigbtn ghostbtn" data-act="cxedit"${draft.saving ? " disabled" : ""}>Back to edit</button><button type="button" class="bigbtn dangerfill cta-r" data-act="cancelgo" aria-describedby="cxSummary"${draft.saving ? " disabled" : ""}><span>Cancel ${action}${icon("cancel")}</span></button></div>`
    : `<h3>Cancel lessons</h3><p class="cx-date">${when}</p>${options}${subject}
      <label class="addlbl">Reason (optional)<textarea id="cxReason">${esc(draft.reason)}</textarea></label>
      <label class="chk cx-email"><input type="checkbox" id="cxEmail"${draft.email ? " checked" : ""}> Email the parents</label>${failure}
      <button type="button" class="bigbtn cx-review" data-act="cxreview"${selected ? "" : " disabled"}>Review cancellation</button>`}</div>`;
}
function sheetView(): string {
  if (!sheet || !teacher) return "";
  if (sheet.kind === "cancel") return cancellationSheet(teacher, sheet.draft);
  if (sheet.kind === "add") return `<div class="scrim on" data-act="close"></div><div class="sheet on" role="dialog"><button type="button" class="sheetx" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>Add a lesson &middot; ${esc(longDate(teacher.date))}</h3>
      <label class="addlbl">Pupil (your own pupils) <select class="subj" id="addPupil">${teacher.pupils.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select></label>
      <div class="addrow"><label>Starts <input class="subj" id="addStart" type="time" value="09:00"></label>
        <label>Length <select class="subj" id="addLen"><option value="30">30 min</option><option value="45" selected>45 min</option><option value="60">60 min</option></select></label></div>
      <button class="bigbtn cta-r" style="width:100%;margin:0" data-act="addgo"><span>Add lesson${icon("plus")}</span></button></div>`;
  const sl = teacher.slots.find((s) => s.slotId === sheet!.slotId);
  if (!sl) return "";
  let body = "";
  if (sheet.kind === "status") {
    body = `<h3>${esc(sl.title)} &middot; ${esc(sl.time)}</h3>${STATUSES.map((s) => s.id === "cancelled" ? `<button class="opt" data-act="cancellesson" data-id="${sl.slotId}">Cancelled&hellip;</button>` : `<button class="opt" data-act="set" data-id="${sl.slotId}" data-status="${s.id}">${esc(s.label)}</button>`).join("")}`;
  } else if (sheet.kind === "note") {
    const cls = !!sheet.group && !!sl.group, ex = cls ? teacher.classNotes[sl.group!] : sl.note;
    const on = ex ? ex.shared : true;
    body = `<h3>${cls ? `Class note for ${esc((sl.group ?? "").replace(/ \(.*\)$/, ""))}, ${esc(longDate(teacher.date))}` : `Child note for ${esc(sl.title)}, ${esc(longDate(teacher.date))}`}</h3>
      <textarea id="noteText" placeholder="${cls ? "What did the class cover? What should everyone practise?" : "What did you cover? What should they practise?"}">${esc(ex?.text ?? "")}</textarea>
      <button type="button" role="switch" aria-checked="${on ? "true" : "false"}" class="toggle${on ? " on" : ""}" id="shareToggle" data-act="toggle"><span class="tk"></span><span>${cls ? "Visible to all parents in the class" : "Visible to parents in their portal"}</span></button>
      ${nDelAsk ? '<div class="note-meta dz">Delete this note for good? The office keeps a log that it was deleted, not the words.</div>' : ""}
      <button class="bigbtn" style="width:100%;margin:0 0 8px" data-act="savenote" data-id="${sl.slotId}"${cls ? ' data-whole="1"' : ""}>${ex ? "Save changes" : "Save note"}</button>
      ${ex ? (nDelAsk ? `<div class="del-row"><button class="bigbtn ghostbtn" data-act="notedelno" data-keep="1">Keep it</button><button class="bigbtn danger" data-act="notedelyes" data-id="${esc(ex.id)}">Yes, delete it</button></div>` : `<button class="bigbtn ghostbtn cta-r" style="width:100%;margin:0" data-act="notedelask"><span>Delete note${icon("trash")}</span></button>`) : ""}`;
  } else {
    const to = sheet.group ? `${(sl.group ?? "").replace(/ \(.*\)$/, "")} parents (whole class)` : `${sl.title}'s parents`;
    body = `<h3>${GUEST ? "Message parents" : "Email parents"} &middot; ${esc(sheet.group ? (sl.group ?? "") : sl.title)}</h3>
      <div class="emailto">To: <span class="tochip">${esc(to)}</span>${GUEST ? "" : ` <span class="ghost" style="font-size:11px">sent individually, nobody sees another family's address</span>`}</div>
      <input class="subj" id="emailSubj" placeholder="Subject">
      ${editorHtml("emailBody", "Message")}
      ${GUEST ? "" : `<div class="attach"><input type="file" id="attInput" multiple hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"><button type="button" class="attbtn" data-att="pick"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l9-9a3.7 3.7 0 015.2 5.2l-9 9a1.8 1.8 0 01-2.6-2.6l8.3-8.3"/></svg>Attach files</button><span class="atthint">PDF, Word, Excel, JPG or PNG. Up to 5 files, 10 MB in total.</span></div>
      <div id="attList">${attListHtml()}</div><div class="linkerr" id="attErr" role="alert"></div>`}
      <div class="emailmeta">${GUEST ? "Saving does not send an email." : "The office can see every email you send to parents."}</div>
      <button class="bigbtn cta-r" style="width:100%;margin:0" data-act="sendemail" data-id="${sl.slotId}"><span>${GUEST ? "Save message" : "Send email"}${icon("mail")}</span></button>`;
  }
  return `<div class="scrim on" data-act="close"></div><div class="sheet on${sheet.kind === "email" ? " sheet-lg" : ""}" role="dialog"><button type="button" class="sheetx" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${body}</div>`;
}

async function renderCore() {
  if (GUEST_CHOOSER) { root.innerHTML = header(true) + guestEntryHtml(true); return; }
  if (joinToken) {
    const info = await store.inviteInfo(joinToken);
    if (info.state === "pending") joinInfo = info;
    root.innerHTML = header(true) + joinView(joinStage === "done" && joinInfo ? joinInfo : info, joinStage, joinErr, "staff"); return;
  }
  const s = store.session();
  const financeAccount = officeFinanceAccount();
  const finance = financeModule ? await financeModule : null;
  finance?.setAccount(financeAccount);
  const rkey = s ? `${s.role}:${s.userId}` : "";
  if (rkey !== messageOwner) { resetCompose(); resetReply(); tmNew.clear(); colleagueThreads = []; tColleagues = []; messageOwner = rkey; }
  if (rkey !== routedFor) { routedFor = rkey; if (rkey) applyUrl(); }
  notices = s?.role === "teacher" ? await store.notices() : [];
  if (s && profileOpen) { const pr = await store.profile(); root.innerHTML = header() + profileView(pr, { saved: pfSaved, err: pfErr, pwOk: pfPwOk, pwErr: pfPwErr, name: pfName || pr.name, phone: pfPhone || pr.phone, demoNote: SHOW_SWITCH, tab: pfTab, displayName: pfShown ?? pr.displayName, prefs: pr.prefs, prefsSaved: pfPrefsSaved }); return; }
  if (!s && GUEST) { root.innerHTML = header() + guestEntryHtml(); return; }
  if (!s) { root.innerHTML = header() + (forgot.on ? forgotView(forgot.sent, forgot.email) : signInView()); return; }
  try {
    if (finance && financeAccount && oTab === "finance" && !officeEdit) {
      officeFinanceHelp = finance.guideDestination();
      root.innerHTML = header() + `<div class="wrap"><div class="content"><div class="wide">${officeTabs()}<div id="office-finance"></div></div></div></div>`;
      finance.mount(root.querySelector<HTMLElement>("#office-finance")!, officeFinanceAccount, false, () => {
        officeFinanceHelp = finance.guideDestination();
        setHeaderGuideContext(officeFinanceHelp);
      });
      return;
    }
    if (s.role === "teacher") { tThreads = await store.teacherThreads(); colleagueThreads = store.colleagueThreads(); hdDay = await store.teacherDay(); if (tView === "messages") { tAud = await store.messageAudience(); tColleagues = store.colleagueRecipients(); } }
    if (s.role === "office") { offThreads = await store.officeThreads(); tAud = await store.messageAudience(); }
    { const un = [...tThreads.flatMap((t) => t.families.filter((f) => f.unread).map((f) => `${t.id}|${f.familyId}`)), ...colleagueThreads.filter(t => t.unread).map(t => `colleague|${t.id}`)]; un.forEach((k) => tmNew.add(k)); if (tView !== "messages") for (const k of [...tmNew]) if (!un.includes(k)) tmNew.delete(k); }
    if (s.role === 'teacher' || s.role === 'office') {
      const directory = store.directorySearch();
      visiblePupilNames = directory.pupils;
      visibleTeacherNames = s.role === 'office' ? directory.teachers : [...store.teacherContacts(),{id:s.userId,name:s.name}];
    }
    if (person && (s.role === "teacher" || s.role === "office")) {
      pp = person.kind === "pupil" ? await store.pupilPage(person.id).catch(() => null) : null;
      tp = person.kind === "teacher" ? await store.teacherPage(person.id).catch(() => null) : null;
      root.innerHTML = header() + personView();
    }
    else if (s.role === "teacher" && tView === "messages") { const snap = tThreads; root.innerHTML = `<div class="teacher-messages">${header()}${messagesView()}</div>`; for (const t of snap) if (t.families.some((f) => f.unread)) void store.markThreadRead(t.id); const unread = colleagueThreads.filter(t => t.unread).map(t => t.id); if (unread.length) store.markColleagueThreadsRead(unread); }
    else if (s.role === "teacher" && tView === "home") { root.innerHTML = header() + homeView(hdDay ?? await store.teacherDay(), await store.teacherTimetable(), await store.teacherAbsences()); }
    else if (s.role === "teacher" && tView === "notes") { nItems = await store.allNotes(); tRep = await store.teacherReports();
      if (sheet?.kind === "noteadd") {
        const tt = await store.teacherTimetable();
        nAddDates = tt.dates.filter((x) => x.when !== "future" && x.state !== "cancelled").reverse().map((x) => ({ iso: x.iso, label: x.label }));
        if (!nAddDates.some((x) => x.iso === nAdd.date)) nAdd.date = nAddDates[0]?.iso ?? "";
        nAddDay = nAdd.date ? await store.teacherDay(nAdd.date) : null;
        const keys = nAddDay ? [...nAddDay.slots.filter((x) => x.kind === "group").map((x) => "class:" + (x.group ?? "Group lesson")), ...nAddDay.slots.map((x) => x.slotId)] : [];
        if (noteFor) { const sl = nAddDay?.slots.find((x) => x.pupilId === noteFor); if (sl) nAdd.key = sl.slotId; noteFor = ""; }
        if (!keys.includes(nAdd.key)) nAdd.key = keys[0] ?? "";
      }
      if (rpFor) { rpOpen = tRep.items.find((i) => i.pupilId === rpFor)?.key ?? ""; rpFor = ""; }
      root.innerHTML = header() + notesView(); }
    else if (s.role === "teacher" && tView === "timetable") { root.innerHTML = header() + timetableView(await store.teacherTimetable()); }
    else if (s.role === "teacher" || (s.role === "office" && officeEdit)) { teacher = await store.teacherDay(viewDate || undefined); viewDate = teacher.date; root.innerHTML = header() + teacherView(teacher) + sheetView(); }
    else if (s.role === "office") { invites = await store.invites(); pupils = await store.invitePupils(); onb = await store.onboarding(); offRep = await store.reportsOverview(); offList = await store.officeReportList(); if (oTab === "notes") nItems = await store.allNotes(); if (oTab === "people") { people = await store.staffRoles(); if (GUEST_PEOPLE) localPeopleRows = await store.localPeopleDirectory(); } roomWeek = await store.rooms(rDate || undefined); rDate = roomWeek.date; overview = await store.overview(oTab === "registers" ? { teacherId: fTeacher || undefined, dept: fDept || undefined, status: fStatus } : {}); root.innerHTML = header() + officeView(overview); }
    else { store.signOut(); root.innerHTML = header() + signInView(); }
  } catch (e) { root.innerHTML = header() + `<div class="wrap"><div class="content"><div class="alertrow">${esc((e as Error).message)}</div></div></div>`; }
}

let dlgOpen = false, lastTrig: { act: string; id?: string; key?: string } | null = null;
document.addEventListener("click", (e) => {
  if (root.querySelector('.sheet[role="dialog"]')) return;
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (t) lastTrig = { act: t.dataset.act!, id: t.dataset.id, key: t.dataset.key };
}, true);
let renderChain: Promise<void> = Promise.resolve();
function render(): Promise<void> { renderChain = renderChain.then(doRender, doRender); return renderChain; }
async function doRender() {
  await renderCore();
  termFocusResize?.disconnect();
  const termForm = root.querySelector("#term-lesson-form");
  if (termForm) termFocusResize?.observe(termForm);
  tcSyncAllTeachers();
  syncUrl();
  const d = root.querySelector<HTMLElement>('.sheet[role="dialog"]');
  if (registerReceipt && (!root.querySelector(".reglist") || (registerReceiptContext && registerReceiptContext !== registerReceiptKey()) || (registerReceiptAnchor && !registerReceiptAnchor.isConnected))) clearRegisterReceipt();
  if (!d) {
    if (dlgOpen) {
      dlgOpen = false;
      const t = lastTrig; lastTrig = null;
      if (t) {
        const el = root.querySelector<HTMLElement>(`[data-act="${t.act}"]${t.id ? `[data-id="${CSS.escape(t.id)}"]` : ""}`);
        if (registerReceiptContext) {
          el?.focus({ preventScroll: true });
          // The dialog's body scroll lock releases via MutationObserver. Put the
          // receipt up after that restoration, not during its scroll events.
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (registerReceiptContext && el?.isConnected) showRegisterReceipt(el);
          }));
        } else el?.focus();
      }
    }
    return;
  }
  const h = d.querySelector("h3");
  d.setAttribute("aria-modal", "true");
  if (h) { h.id = "dlgTitle"; d.setAttribute("aria-labelledby", "dlgTitle"); }
  if (dlgOpen && h && h.textContent !== lastDlgTitle) { d.tabIndex = -1; focusQuiet(d.querySelector<HTMLElement>("[data-cx-focus]") ?? d.querySelector<HTMLElement>("#emailSubj, textarea") ?? d.querySelector<HTMLElement>(".opt, .field, .bigbtn, select"), d); }
  lastDlgTitle = h?.textContent ?? "";
  if (!dlgOpen) { dlgOpen = true; d.tabIndex = -1; focusQuiet(d.querySelector<HTMLElement>("[data-cx-focus]") ?? d.querySelector<HTMLElement>("#emailSubj, textarea") ?? d.querySelector<HTMLElement>(".opt, .field, .bigbtn"), d); }
  else if (nDelAsk) d.querySelector<HTMLElement>('[data-keep="1"]')?.focus();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && iEditId && !root.querySelector('.sheet[role="dialog"]')) { const id = iEditId; iEditId = ""; iEditErr = ""; void render().then(() => document.querySelector<HTMLElement>(`[data-act="invemail"][data-id="${CSS.escape(id)}"]`)?.focus()); return; }
  if (e.key === "Escape" && invCancelAsk) { e.preventDefault(); invCancelAsk = ""; void render(); return; }
  const d = root.querySelector<HTMLElement>('.sheet[role="dialog"]');
  if (!d) return;
  if (e.key === "Escape") { e.preventDefault(); if (sheet?.kind === "cancel" && sheet.draft.saving) return; if (nDelAsk) { nDelAsk = false; void render(); } else { sheet = null; emailFiles = []; void render(); } return; }
  if (e.key !== "Tab") return;
  const f = Array.from(d.querySelectorAll<HTMLElement>('button, textarea, input, select, [tabindex]:not([tabindex="-1"])')).filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1], a = document.activeElement;
  if (e.shiftKey && (a === first || !d.contains(a))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (a === last || !d.contains(a))) { e.preventDefault(); first.focus(); }
});
const setFlash = (m: string) => { flash = m; };
root.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target as HTMLFormElement);
  const fid = (e.target as HTMLElement).id;
  if (GUEST && ["signin", "joinform", "profileform", "pwform", "forgotform"].includes(fid)) return;
  if (fid === "teacher-sample-invoice") {
    const session = store.session();
    if (!GUEST_PEOPLE || session?.role !== "teacher") return;
    const receipt = document.getElementById("teacherInvoiceStatus");
    const period = String(f.get("period") ?? "");
    if (!receipt || !period) return;
    try { receipt.textContent = submitTeacherSampleInvoice({id:session.userId,name:session.name}, period); }
    catch { receipt.textContent = "This browser could not save the invoice."; }
    receipt.hidden = false; return;
  }
  if (fid === "term-lesson-form") {
    if (!GUEST_PEOPLE || store.session()?.role !== "teacher" || tView !== "timetable" || !termOpen) return;
    termInput = readTermForm(f); termError = termNotice = "";
    try {
      if (termPreview && termReviewedInput === JSON.stringify(termInput)) {
        const count = store.saveTermLesson(termInput, termPreview);
        termSaved = `Recurring lesson updated on ${count} ${count === 1 ? "date" : "dates"}. No email sent.`;
        termOpen = false; termPreview = null;
      } else { termPreview = store.previewTermLesson(termInput); termReviewedInput = JSON.stringify(termInput); }
    } catch (error) {
      termPreview = null;
      const message = (error as Error).message;
      if (message === "Those dates already have this lesson time.") termNotice = termNoChange;
      else termError = message;
    }
    if (termOpen) {
      const form = document.getElementById("term-lesson-form");
      if (form) updateTermSummary(form, true);
    } else { await render(); focusQuiet(document.getElementById("termSaved")); }
    return;
  }
  if (fid === "local-person-form") {
    if (!GUEST_PEOPLE || store.session()?.role !== "office" || oTab !== "people" || !addPerson) return;
    const name = String(f.get("name") ?? "");
    try {
      const result = store.addLocalPerson(addPerson === "teacher" ? {kind: addPerson, name, department: String(f.get("department") ?? ""), room: String(f.get("room") ?? "")} : {kind: addPerson, name, teacherId: String(f.get("teacherId") ?? "")});
      personSaved = `${result.name} added.`;
      addPerson = "";
      await render(); focusQuiet(document.getElementById("localPersonSaved"));
    } catch (error) {
      const msg = document.getElementById("localPersonError");
      if (msg) {
        msg.hidden = false; msg.textContent = (error as Error).message;
        const fieldId = /department/.test(msg.textContent) ? "localPersonDept" : /Choose a teacher/.test(msg.textContent) ? "localPersonTeacher" : /room name/.test(msg.textContent) ? "localPersonRoom" : /a name/.test(msg.textContent) ? "localPersonName" : "";
        const field = fieldId && document.getElementById(fieldId);
        if (field) { field.setAttribute("aria-invalid","true"); field.setAttribute("aria-describedby",msg.id); field.insertAdjacentElement("afterend",msg); }
        focusQuiet(field || msg);
      }
    }
    return;
  }

  if (fid === "joinform") {
    const pw = String(f.get("password")), cf = String(f.get("confirm"));
    if (pw !== cf) joinErr = "The two passwords do not match.";
    else { try { await store.acceptInvite(joinToken, pw); joinErr = ""; joinStage = "done"; } catch (x) { joinErr = (x as Error).message; } }
    await render(); return;
  }
  if (fid === "profileform") {
    pfName = String(f.get("name")); pfPhone = String(f.get("phone")); pfShown = String(f.get("displayName") ?? ""); pfSaved = ""; pfErr = "";
    try { await store.updateProfile({ name: pfName, phone: pfPhone, displayName: pfShown }); pfSaved = "Saved."; pfName = ""; pfPhone = ""; pfShown = undefined; } catch (x) { pfErr = (x as Error).message; }
    await render(); return;
  }
  if (fid === "pwform") {
    pfPwOk = ""; pfPwErr = "";
    const nx = String(f.get("next")), n2 = String(f.get("next2"));
    if (nx !== n2) pfPwErr = "The two new passwords do not match.";
    else { try { await store.changePassword(String(f.get("cur")), nx); pfPwOk = "Password changed."; } catch (x) { pfPwErr = (x as Error).message; } }
    await render(); return;
  }
  if (fid === "forgotform") { store.logResetRequest(String(f.get("email"))); forgot = { on: true, sent: true, email: String(f.get("email")) }; await render(); return; }
  const r = await store.signIn(String(f.get("email")), String(f.get("password")));
  signInError = r ? "" : "That email and password did not match a staff account.";
  if (r && store.session()?.role !== signInRole) {
    const other = signInRole === "office" ? "a teacher" : "an office";
    store.signOut();
    signInError = `That is ${other} account. Use the ${signInRole === "office" ? "Teacher" : "Office"} tab to sign in.`;
  }
  await render();
  if (r && store.session() && wantTour) beginStaffTour();
});

// Google sign-in is hidden for now. Set to true to bring the button back (it needs a Google OAuth client first).
const SHOW_GOOGLE = false;
// Test site only: a link to the other app. The real build (staff. and parents. hostnames) leaves it out.
const SHOW_SWITCH = (import.meta.env.MODE === "demo" || GUEST);

// Show/hide password. Toggles the input type in place so nothing re-renders.
root.addEventListener("click", (e) => {
  const th = (e.target as HTMLElement).closest<HTMLElement>('[data-act="theme"]');
  if (th) { e.stopPropagation(); toggleHeaderTheme(root); return; }
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act="togglepw"]');
  if (!b) return;
  e.stopPropagation();
  const input = b.parentElement!.querySelector<HTMLInputElement>("input")!;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  b.textContent = show ? "Hide" : "Show";
  b.setAttribute("aria-pressed", String(show));
  b.setAttribute("aria-label", show ? "Hide password" : "Show password");
}, true);

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (menuOpen || noticesOpen)) { menuOpen = false; noticesOpen = false; void render(); } else if (e.key === "Escape" && tcToOpen && !root.querySelector('.sheet[role="dialog"]')) { tcToOpen = false; void render().then(() => root.querySelector<HTMLElement>('[data-act="tcto"]')?.focus()); } });
/* The picker needs no Done button: moving into Subject or the message body collapses it, keeping the selection and search. */
document.addEventListener("focusin", (e) => {
  if (!tcToOpen) return;
  const t = e.target as HTMLElement;
  if (t.id !== "tcSubj" && t.id !== "tcBody" && !t.closest("#tcBody")) return;
  tcToOpen = false;
  const p = document.getElementById("tcPicker"); if (p) p.hidden = true;
  const to = root.querySelector<HTMLElement>('[data-act="tcto"]');
  to?.setAttribute("aria-expanded", "false");
  to?.closest(".tc-compose")?.classList.remove("tc-picker-open");
});
root.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-att]"); if (!el) return;
  if (el.dataset.att === "pick") document.getElementById("attInput")?.click();
  else if (el.dataset.att === "rm") { emailFiles.splice(Number(el.dataset.i), 1); attRefresh(); }
});
root.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement; if (t.id !== "attInput") return;
  let err = "";
  for (const f of Array.from(t.files ?? [])) {
    const ext = (f.name.split(".").pop() ?? "").toLowerCase();
    if (!ATT_EXT.includes(ext)) { err = `${f.name} is not allowed. Use PDF, Word, Excel, JPG or PNG.`; continue; }
    if (emailFiles.length >= ATT_MAX_FILES) { err = "You can attach up to 5 files."; break; }
    if (emailFiles.reduce((a, x) => a + x.size, 0) + f.size > ATT_MAX_BYTES) { err = `${f.name} would take the total over 10 MB.`; continue; }
    emailFiles.push(f);
  }
  t.value = ""; attRefresh(err);
});
root.addEventListener("change", (e) => { const t = e.target as HTMLInputElement; if (t.name === "held" && t.value === "parent") { const f = document.querySelector<HTMLElement>(".pkids"); if (f) f.hidden = !t.checked; } });
root.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (tcLane === "teachers" && t.dataset.tcall) {
    tcAuds = t.checked ? tColleagues.map(c => `colleague:${c.id}`) : []; tcPick = [];
    t.indeterminate = false;
    root.querySelectorAll<HTMLInputElement>("[data-tcteacher]").forEach(input => { input.checked = t.checked; });
    tcSyncSum(); saveCompose(); return;
  }
  if (tcLane === "teachers" && t.dataset.tcteacher && tColleagues.some(c => c.id === t.dataset.tcteacher)) {
    const k = `colleague:${t.dataset.tcteacher}`;
    tcAuds = t.checked ? [...tcAuds.filter((x) => x !== k), k] : tcAuds.filter((x) => x !== k); tcPick = [];
    tcSyncAllTeachers();
    tcSyncSum(); saveCompose(); return;
  }
  if ((t.dataset.tcpick || t.dataset.tcaud) && t.checked && tcColleaguesPicked().length) {
    tcAuds = tcAuds.filter((x) => !x.startsWith("colleague:")); root.querySelectorAll<HTMLInputElement>("[data-tcteacher], [data-tcall]").forEach(input => { input.checked = false; });
  }
  if (t.dataset.tcpick) { tcPick = t.checked ? [...tcPick.filter((x) => x !== t.dataset.tcpick), t.dataset.tcpick] : tcPick.filter((x) => x !== t.dataset.tcpick); tcSyncSum(); saveCompose(); }
  else if (t.dataset.tcaud) {
    const k = t.dataset.tcaud;
    tcAuds = t.checked ? [...tcAuds.filter((x) => x !== k), k] : tcAuds.filter((x) => x !== k);
    const list = document.getElementById("tcPupilPicker");
    const picked = tcSelection();
    if (list) list.innerHTML = pupilPickerHtml(picked.audiences, picked.pupils);
    tcSyncSum(); saveCompose();
  }
});
root.addEventListener("input", (e) => {
  const field = e.target as HTMLInputElement;
  if (field.id === "teacherInvoicePeriod") {
    const shown = document.getElementById("teacherInvoicePeriodFull");
    const action = document.querySelector<HTMLButtonElement>("#teacherInvoiceAction");
    if (shown) { shown.textContent = field.value; shown.hidden = !field.value; }
    if (action) action.disabled = !field.value;
  }
  const people = field.closest<HTMLFormElement>("#local-person-form");
  const error = people?.querySelector<HTMLElement>("#localPersonError");
  if (error) { error.hidden = true; error.textContent = ""; }
  if (people) for (const input of Array.from(people.querySelectorAll('[aria-invalid]'))) { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
  if (field.id === "localPersonTeacher" && field instanceof HTMLSelectElement) {
    const chosen = people?.querySelector<HTMLElement>("#localPersonTeacherSelected");
    if (chosen) { chosen.hidden = !field.value; chosen.textContent = field.value ? field.selectedOptions[0]?.textContent ?? "" : ""; }
  }
  const form = field.closest<HTMLFormElement>("#term-lesson-form");
  if (!form || !termOpen || !termInput) return;
  const previous = termInput.slotId;
  termInput = readTermForm(new FormData(form));
  if (termInput.slotId !== previous) {
    const p = store.termLessonOptions().patterns.find(x => x.id === termInput!.slotId);
    if (p) { [termInput.start,termInput.end] = p.time.split(" - "); termInput.instrument = p.instrument; }
    termPreview = null; termError = termNotice = ""; void render().then(focusTermEntry); return;
  }
  termPreview = null; termError = termNotice = "";
  updateTermSummary(form);
  const chosen = form.querySelector("#termChosenDate");
  if (chosen && termInput.from) {
    const term = store.termLessonOptions().terms.find(t => t.id === termInput!.termId);
    chosen.textContent = term ? `${term.label} · ${longDate(termInput.from)}` : longDate(termInput.from);
  }
});
root.addEventListener("input", (e) => { const t = e.target as HTMLInputElement;
  if (t.id === "tcSubj") { tcSubj = t.value; tcSyncSum(); saveCompose(); return; }
  if (t.id === "tcBody") { tcBody = readEditor("tcBody"); tcSyncSum(); saveCompose(); return; }
  if (t.id === "tmText" && tmReply) { tmDraft = readEditor("tmText"); const saved = drafts.write(draftOwner(), tmKey(), { ...emptyDraft(), body: tmDraft }); tmSaved = hasDraftContent("", tmDraft, true) ? saved : null; showDraftStatus("tmSaved", tmSaved); return; }
  if (t.id === "tcQ") { tcQuery = t.value; const q = tcQuery.trim().toLowerCase(); const rows = Array.from(root.querySelectorAll<HTMLElement>(".tcl [data-n]")); rows.forEach(l => { l.hidden = !!q && !(l.dataset.n ?? "").includes(q); }); const empty = document.getElementById("tcNoPupils"); if (empty) empty.hidden = rows.some(row => !row.hidden); return; }
  if (t.id === "kidQ") { const q = t.value.trim().toLowerCase(); document.querySelectorAll<HTMLElement>(".pkidlist [data-n]").forEach((l) => { l.hidden = !!q && !(l.dataset.n ?? "").includes(q); }); return; } if (t.id === "invName") iName = t.value; else if (t.id === "invFirst") iFirst = t.value; else if (t.id === "invEmail") iEmail = t.value; else if (t.id === "rpQ") { rpQ = t.value; rpShown = 25; const l = document.getElementById("rpList"); if (l) l.innerHTML = rpListHtml(); } else if (t.id === "obQ") { obQ = t.value; obShown = 25; const l = document.getElementById("obList"); if (l) l.innerHTML = onboardList(); } else if (t.id === "auQ") { aQ = t.value; aShown = AU_PAGE; void store.overview().then((o) => { const l = document.getElementById("auList"); if (l) l.innerHTML = auditList(o.audit); }); } else if (t.id === "invSearch") { iQuery = t.value; let n = 0; root.querySelectorAll<HTMLElement>(".kp-row").forEach((r) => { const ok = !iQuery.trim() || (r.dataset.s ?? "").includes(iQuery.trim().toLowerCase()); r.hidden = !ok; if (ok) n++; }); const c = document.getElementById("kidCount"); if (c) c.textContent = `${n} of ${pupils.length} children`; const em = document.getElementById("kidEmpty"); if (em) em.hidden = n > 0; } });
root.addEventListener("change", async (e) => { const t = e.target as HTMLInputElement; if (t.dataset.kid) { const id = t.dataset.kid; iKids = t.checked ? [...iKids.filter((x) => x !== id), id] : iKids.filter((x) => x !== id); const top = root.querySelector(".kp-list")?.scrollTop ?? 0; await render(); const l = root.querySelector(".kp-list"); if (l) l.scrollTop = top; } });
function staffSearchItems(): HeaderSearchItem[] {
  const s = store.session();
  if (!s) return [];
  const open = (change: () => void) => () => {
    if (store.session()?.userId !== s.userId || store.session()?.role !== s.role) return;
    profileOpen = false; person = null; sheet = null;
    if (officeEdit) { store.openAsOffice(null); officeEdit = false; }
    change(); window.scrollTo(0, 0);
    void render().then(() => {
      const heading = root.querySelector<HTMLElement>('.pagetitle, main h1, .dash-head h2')
        ?? root.querySelector<HTMLElement>('.section-announcement');
      if (heading) { heading.tabIndex = -1; heading.focus(); }
    });
  };
  const openPersonFromSearch = (ref: PersonRef) => (trigger: HTMLElement, resume: (trigger:HTMLElement)=>void, source: SearchLocation) => {
    if (store.session()?.userId !== s.userId || store.session()?.role !== s.role) return;
    if (person?.kind === ref.kind && person.id === ref.id) { resume(trigger); return; }
    tcIncludedOpen = root.querySelector<HTMLDetailsElement>('.tc-included details')?.open ?? tcIncludedOpen;
    profileTrail.open(trigger, ownerKey(), {person,tab:oTab,view:tView,date:viewDate}, resume);
    if (s.role === 'teacher' && ref.kind === 'teacher' && teacherContactsAvailable()) {
      nextTeacherSearchFrom = ownerKey();
      history.replaceState({...history.state,[teacherSearchOrigin]:{owner:nextTeacherSearchFrom,source}}, '');
    }
    profileOpen = false; person = ref; sheet = null; menuOpen = false;
    if (officeEdit) { store.openAsOffice(null); officeEdit = false; }
    void render().then(() => profileTrail.heading());
  };
  const directory = store.directorySearch();
  const officePages: [OfficeTab, string][] = [["home", "Home"], ["registers", "Registers"], ["activity", "Activity"], ["people", "People"], ...(!GUEST ? [["onboarding", "Onboarding"] as [OfficeTab, string]] : []), ["rooms", "Rooms"], ["notes", "Notes"]];
  if (officeFinanceAccount()) officePages.push(["finance", "Finance"]);
  const teacherPages: [typeof tView, string][] = [["home", "Home"], ["day", "Register"], ["timetable", "Timetable"], ["notes", "Notes"]];
  const pages = s.role === "office" ? officePages.map(([id, label]) => ({ id, label, hint: "Page", suggest: id !== "home", open: open(() => { oTab = id; }) }))
    : teacherPages.map(([id, label]) => ({ id, label, hint: "Page", suggest: id !== "home", open: open(() => { tView = id; regOpen.clear(); viewDate = ""; }) }));
  return [...pages, ...directory.pupils.map(({ id, name }) => ({ id: `pupil:${id}`, label: name, hint: "Pupil", openFromSearch: openPersonFromSearch({kind:"pupil",id}) })),
    ...directory.teachers.map(({ id, name }) => ({ id: `teacher:${id}`, label: name, hint: "Teacher", openFromSearch: openPersonFromSearch({kind:"teacher",id}) }))];
}
const keepSel = (el: HTMLElement): string => el.closest(".ptabs,.seg,.dates,.roletabs,.picker") ? "[data-act=\"" + el.dataset.act + "\"]" + Object.entries(el.dataset).filter(([k]) => k !== "act").map(([k, v]) => "[data-" + k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()) + "=\"" + String(v).replace(/"/g, "") + "\"]").join("") : "";
root.addEventListener("click", async (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el) return;
  const keep = keepSel(el);
  const act = el.dataset.act, id = el.dataset.id ?? "";
  if (el.matches('a.person-link')) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
  }
  if (GUEST && act && (/^(?:inv|obinvite|peopleedit|peoplesave)/.test(act) || ["profile", "pftab", "forgot", "signout"].includes(act) || (act === "otab" && el.dataset.tab === "onboarding"))) return;
  if (act === "termopen" || act === "termcancel") {
    if (!GUEST_PEOPLE || store.session()?.role !== "teacher" || tView !== "timetable") return;
    termOpen = act === "termopen"; termSaved = termError = termReviewedInput = termNotice = ""; termPreview = null;
    if (termOpen) {
      const {patterns,terms} = store.termLessonOptions(); const p = patterns[0], t = terms[0];
      if (!p || !t) { termOpen = false; return; }
      const [start,end] = p.time.split(" - ");
      termInput = {slotId:p.id,termId:t.id,from:termWeekStart(t.dates[0]),weekday:6,start,end,instrument:p.instrument};
    }
    await render(); if (termOpen) focusTermEntry(); else focusQuiet(root.querySelector<HTMLElement>('[data-act="termopen"]')); return;
  }
  if (act === "localpersonopen" || act === "localpersoncancel") {
    if (!GUEST_PEOPLE || store.session()?.role !== "office" || oTab !== "people") return;
    const prev = addPerson;
    addPerson = act === "localpersonopen" ? (el.dataset.kind === "teacher" ? "teacher" : "pupil") : "";
    personSaved = "";
    await render();
    if (addPerson) {
      const name = root.querySelector<HTMLInputElement>("#localPersonName");
      // A semantic activation (keyboard or assistive tech) should reach the field
      // even with a coarse pointer. A tap can land on the heading without opening the keyboard.
      if (e.detail === 0) name?.focus();
      else focusQuiet(name, root.querySelector<HTMLElement>("#localPersonTitle"));
    } else focusQuiet(root.querySelector<HTMLElement>(`[data-act="localpersonopen"][data-kind="${prev}"]`));
    return;
  }
  if (act === "searchclose") return;
  if (act === "search") {
    if (menuOpen || noticesOpen) { menuOpen = noticesOpen = false; await render(); }
    const trigger = root.querySelector<HTMLElement>('[data-act="search"]');
    if (trigger) toggleHeaderSearch(trigger, staffSearchItems);
    return;
  }
  if (officeEdit && ["note", "email", "emailgroup", "addlesson"].includes(act ?? "")) return;
  if (act === "profile") { menuOpen = false; profileOpen = true; person = null; pfTab = "details"; pfSaved = pfErr = pfPwOk = pfPwErr = ""; pfName = pfPhone = ""; window.scrollTo(0, 0); }
  else if (act === "profileback") profileOpen = false;
  else if (act === "pftab") { pfTab = el.dataset.tab === "password" ? "password" : el.dataset.tab === "notify" ? "notify" : "details"; pfSaved = pfErr = pfPwOk = pfPwErr = pfPrefsSaved = ""; }
  else if (act === "otab") { const tab = el.dataset.tab as OfficeTab; if (tab === "finance" && !officeFinanceAccount()) return; oTab = tab ?? "home"; if (oTab !== "people") { addPerson = ""; personSaved = ""; } person = null; roomDraft = {}; roomDraftDate = ""; window.scrollTo(0, 0); }
  else if (act === "home") { if (GUEST) { location.assign("/explore/"); return; } tView = "home"; oTab = "home"; profileOpen = false; menuOpen = false; noticesOpen = false; sheet = null; pick = ""; flash = ""; viewDate = ""; if (officeEdit) { store.openAsOffice(null); officeEdit = false; } window.scrollTo(0, 0); }
  else if (act === "menu") { menuOpen = !menuOpen; menuView = "main"; noticesOpen = false; }
  else if (act === "bell") { noticesOpen = !noticesOpen; menuOpen = false; }
  else if (act === "noticesread") await store.markNoticesRead();
  else if (act === 'pupilopen' || act === 'teacheropen' || act === 'parentopen') {
    const kind = act === 'pupilopen' ? 'pupil' : act === 'teacheropen' ? 'teacher' : 'parent';
    if (person?.kind === kind && person.id === id) return;
    tcIncludedOpen = root.querySelector<HTMLDetailsElement>('.tc-included details')?.open ?? tcIncludedOpen;
    profileTrail.open(el,ownerKey(),{person,tab:oTab,view:tView,date:viewDate});
    person = {kind,id}; sheet = null; menuOpen = false;
    await render(); profileTrail.heading(); return;
  }
  else if (act === 'personback') {
    if (profileTrail.returnToSource(ownerKey()) || backToTeacherSearch() || backToTeacherDirectory()) return;
    person = null;
  }
  else if (act === "pupilemail") { person = null; tView = "messages"; tcOpen = true; tcToOpen = false; tcLane = "families"; tcAuds = ["pupils"]; tcPick = [id]; tcQuery = ""; }
  else if (act === "pupilnote") { noteFor = id; person = null; tView = "notes"; sheet = { kind: "noteadd", slotId: "" }; nAdd = { key: "", date: "", text: "", shared: true }; }
  else if (act === "pupilreport") { rpFor = id; person = null; tView = "notes"; }
  else if (act === "tcto") { tcSubj = (document.getElementById("tcSubj") as HTMLInputElement).value; tcBody = readEditor("tcBody"); tcToOpen = !tcToOpen; }
  else if (act === "tclane") {
    const lane = el.dataset.lane;
    if (!tColleagues.length || (lane !== "families" && lane !== "teachers") || lane === tcLane) return;
    tcLane = lane; tcAuds = []; tcPick = []; tcErr = ""; saveCompose();
  }
  else if (act === "tcopen") { resetCompose(); tcOpen = true;
    const d = drafts.read(draftOwner(), tcKey); tcSubj = d.subject; tcBody = d.body;
    const options = tcOptsList(), pupilIds = new Set(tAud.pupils.map((p) => p.id));
    const savedColleagues = d.recipients.filter((k) => tColleagues.some(t => k === `colleague:${t.id}`));
    tcLane = savedColleagues.length ? "teachers" : "families";
    tcAuds = savedColleagues.length ? savedColleagues : d.recipients.filter((k) => options.some(([key]) => k === key)); tcPick = d.recipients.includes("pupils") ? d.pupils.filter((id) => pupilIds.has(id)) : [];
    tcSaved = hasDraftContent(tcSubj, tcBody, true) ? true : null; }
  else if (act === "tccancel") { if (tcSaved === false) { tcErr = "Could not save this draft. Copy it before closing."; } else resetCompose(); }
  else if (act === "tcsend") { tcSubj = (document.getElementById("tcSubj") as HTMLInputElement).value; tcBody = readEditor("tcBody"); const owner = draftOwner(), picked = tcSelection(); if (!picked.audiences.length || (el as HTMLButtonElement).disabled) return; (el as HTMLButtonElement).disabled = true; try { const colleagues = tcColleaguesPicked(); if (colleagues.length) { for (const colleague of colleagues) store.startColleagueThread(colleague.id, tcSubj, htmlToText(tcBody), tcBody); } else await store.teacherCompose({ subject: tcSubj, body: htmlToText(tcBody), bodyHtml: tcBody, audience: picked.audiences[0], audiences: picked.audiences, pupilIds: picked.pupils }); drafts.write(owner, tcKey, emptyDraft()); if (owner === draftOwner()) resetCompose(); } catch (x) { if (owner === draftOwner()) tcErr = (x as Error).message; } }
  else if (act === "tmopen") { tmReply = `${el.dataset.t}|${el.dataset.f}`; tmErr = ""; tmDraft = drafts.read(draftOwner(), tmKey()).body; tmSaved = tmDraft ? true : null; }
  else if (act === "tmcancel") { if (tmSaved === false) tmErr = "Couldn't save this draft. Copy it before closing."; else resetReply(); }
  else if (act === "tmsend") { tmDraft = readEditor("tmText"); const [tid, fid] = tmReply.split("|"); const owner = draftOwner(), key = tmKey(); if ((el as HTMLButtonElement).disabled) return; (el as HTMLButtonElement).disabled = true; try { if (tid === "colleague") store.replyToColleague(fid, htmlToText(tmDraft), tmDraft); else await store.teacherReply(tid, fid, htmlToText(tmDraft), tmDraft); drafts.write(owner, key, emptyDraft()); if (owner === draftOwner() && key === tmKey()) resetReply(); } catch (x) { if (owner === draftOwner() && key === tmKey()) tmErr = (x as Error).message; } }
  else if (act === "ttab") { if (el.dataset.tab !== "timetable") { termOpen = false; termPreview = null; termError = termSaved = termReviewedInput = termNotice = ""; } noticesOpen = false; menuOpen = false; person = null; tView = el.dataset.tab === "timetable" ? "timetable" : el.dataset.tab === "day" ? "day" : el.dataset.tab === "notes" ? "notes" : el.dataset.tab === "messages" ? "messages" : "home"; regOpen.clear(); window.scrollTo(0, 0); }
  else if (act === "ttopen") { tView = "day"; viewDate = el.dataset.d ?? ""; sheet = null; pick = ""; flash = ""; window.scrollTo(0, 0); }
  else if (act === "noticeopen") { tView = "day"; await store.markNoticesRead([id]); noticesOpen = false; profileOpen = false; sheet = null; pick = ""; if (el.dataset.date) viewDate = el.dataset.date; window.scrollTo(0, 0); }
  else if (act === "menuclose") { menuOpen = false; noticesOpen = false; }
  else if (act === "tour") { menuOpen = false; void render().then(beginStaffTour); }
  else if (act === "menuswitch") menuView = "switch";
  else if (act === "menuback") menuView = "main";
  else if (act === "viewas") { const want = el.dataset.as === "office" ? "office" : "teacher"; const a = store.demoAccounts().find((x) => x.role === want); if (a) { history.replaceState(null, "", BASE); tView = "home"; store.openAsOffice(null); officeEdit = false; store.demoSwitch(a.email); if (GUEST) rememberGuestRole(want); menuOpen = false; profileOpen = false; sheet = null; pick = ""; viewDate = ""; flash = ""; } }
  else if (act === "switchto") { history.replaceState(null, "", BASE); tView = "home"; store.openAsOffice(null); officeEdit = false; store.demoSwitch(el.dataset.email ?? ""); const role = store.session()?.role; if (GUEST && (role === "teacher" || role === "office")) rememberGuestRole(role); menuOpen = false; profileOpen = false; sheet = null; pick = ""; viewDate = ""; flash = ""; }
  else if (act === "joinsignin") { leaveJoin(); }
  else if (act === "joindone") { leaveJoin(); }
  else if (act === "forgot") forgot = { on: true, sent: false, email: "" };
  else if (act === "forgotback") forgot = { on: false, sent: false, email: "" };
  else if (act === "kidrm") { iKids = iKids.filter((x) => x !== id); }
  else if (act === "invrole") { iRole = el.dataset.role as "teacher" | "parent"; iErr = ""; }
  else if (act === "invitego") {
    try { lastInvite = await store.createInvite({ role: iRole, name: iName, email: iEmail, childIds: iKids, firstName: iFirst }); iName = ""; iFirst = ""; iEmail = ""; iKids = []; iQuery = ""; iErr = ""; copied = false; } catch (x) { iErr = (x as Error).message; }
  }
  else if (act === "invcopy" && lastInvite) { try { await navigator.clipboard.writeText(linkFor(lastInvite)); } catch { /* clipboard blocked: the link is shown on screen */ } copied = true; }
  else if (act === "invrevokeask") invCancelAsk = id;
  else if (act === "invrevokeno") invCancelAsk = "";
  else if (act === "invrevokeyes") { await store.revokeInvite(id); invCancelAsk = ""; if (lastInvite?.id === id) lastInvite = null; }
  else if (act === "obstatus") { obStatus = obStatus === el.dataset.v ? "" : el.dataset.v ?? ""; obShown = 25; }
  else if (act === "obmore") obShown += 25;
  else if (act === "obclear") { obStatus = ""; obRole = ""; obQ = ""; obShown = 25; }
  else if (act === "obinvite") { const r = onb.find((x) => x.key === el.dataset.key); if (r) { iRole = r.role; iName = r.name; iEmail = ""; iFirst = ""; iKids = [...r.childIds]; iErr = ""; lastInvite = null; setTimeout(() => document.getElementById("invName")?.scrollIntoView({ block: "center" }), 50); } }
  else if (act === "invnew") { const o = invites.find((x) => x.id === id); if (o) { try { lastInvite = await store.createInvite({ role: o.role, name: o.name, email: o.email, firstName: o.firstName, childIds: o.childIds }); copied = false; iErr = ""; } catch (x) { iErr = (x as Error).message; } } }
  else if (act === "openedit") { const first = (document.getElementById("eTeacher") as HTMLSelectElement); const dt = (document.getElementById("eDate") as HTMLSelectElement); store.openAsOffice(first.value); officeEdit = true; viewDate = dt.value; pick = ""; flash = ""; }
  else if (act === "officeback") { store.openAsOffice(null); officeEdit = false; viewDate = ""; pick = ""; sheet = null; flash = ""; }
  if (officeEdit && ["note", "email", "emailgroup", "addlesson"].includes(act ?? "")) return;
  if (act === "openedit") { const te = document.getElementById("eTeacher") as HTMLSelectElement; const dt = document.getElementById("eDate") as HTMLSelectElement; store.openAsOffice(te.value); officeEdit = true; viewDate = dt.value; pick = ""; flash = ""; }
  else if (act === "officeback") { store.openAsOffice(null); officeEdit = false; viewDate = ""; pick = ""; sheet = null; flash = ""; }
  else if (act === "fstatus") fStatus = el.dataset.v as typeof fStatus;
  else if (act === "fclear") { fTeacher = ""; fDept = ""; fStatus = "all"; }
  else if (act === "kgtoggle") { root.querySelectorAll<HTMLInputElement>("[data-room]").forEach((i) => { roomDraft[i.dataset.room!] = i.value; }); roomDraftDate = rDate; kgOpen = kgOpen === el.dataset.k ? "" : el.dataset.k ?? ""; }
  else if (act === "saverooms") { const m: Record<string, string> = {}; root.querySelectorAll<HTMLInputElement>("[data-room]").forEach((i) => { m[i.dataset.room!] = i.value; }); await store.setRooms(rDate, m); roomDraft = {}; roomDraftDate = ""; roomMsg = "Rooms saved. Nothing was sent."; }
  else if (act === "role") { signInRole = el.dataset.role as "teacher" | "office"; signInError = ""; }
  else if (act === "pick") { pick = el.dataset.key ?? ""; window.scrollTo(0, 0); }
  else if (act === "signout") { history.replaceState(null, "", BASE); routedFor = ""; tView = "home"; oTab = "home"; menuOpen = false; profileOpen = false; store.openAsOffice(null); officeEdit = false; store.signOut(); sheet = null; pick = ""; viewDate = ""; }
  else if (act === "reset") { menuOpen = false; store.reset(); sheet = null; flash = ""; viewDate = ""; }
  else if (act === "status") { if (!(e.target as HTMLElement).closest("button") && teacher && teacher.canEdit && !teacher.cancelled && !teacher.slots.find((x) => x.slotId === id)?.cancelled) sheet = { kind: "status", slotId: id }; }
  else if (act === "date") { viewDate = el.dataset.d ?? ""; pick = ""; flash = ""; regOpen.clear(); }
  else if (act === "regfold") { const k = el.dataset.k ?? ""; if (regOpen.has(k)) regOpen.delete(k); else regOpen.add(k); }
  else if (act === "cancelask" || act === "cancellesson") { if (teacher) sheet = openCancellation(teacher, act === "cancellesson" ? id : ""); }
  else if (act === "addlesson") sheet = { kind: "add", slotId: "" };
  else if (act === "cxreview" && sheet?.kind === "cancel" && teacher) {
    if (sheet.draft.review) return;
    readCancellationDetails(sheet.draft);
    sheet.draft.review = cancellationTarget(teacher, sheet.draft);
    if (!sheet.draft.review) return;
    sheet.draft.error = undefined;
  }
  else if (act === "cxedit" && sheet?.kind === "cancel") {
    if (sheet.draft.saving) return;
    sheet.draft.review = undefined;
    sheet.draft.error = undefined;
  }
  else if (act === "cancelgo" && sheet?.kind === "cancel") {
    const draft = sheet.draft;
    if (!draft.review || draft.saving || draft.date !== viewDate) return;
    draft.saving = true;
    root.querySelectorAll<HTMLButtonElement>(".cx-buttons button").forEach(button => { button.disabled = true; });
    try {
      const fresh = cancellationTarget(await store.teacherDay(draft.date), draft);
      if (!fresh || JSON.stringify(fresh.scope) !== JSON.stringify(draft.review.scope) || fresh.label !== draft.review.label) {
        draft.review = undefined;
        draft.error = "The register has changed. Check the scope and review the cancellation again.";
      } else {
        await store.cancelDate(draft.date, draft.reason, {scope:fresh.scope, emailParents:draft.email});
        if (sheet?.kind === "cancel" && sheet.draft === draft) sheet = null;
        setFlash(`${fresh.scope.kind === "day" ? "All lessons" : fresh.scope.kind === "class" ? "Class" : "Lesson"} cancelled`);
      }
    } catch {
      draft.error = "The cancellation could not be saved. Check the register before trying again.";
    } finally { draft.saving = false; }
  }
  else if (act === "uncx") { await store.restoreCancel(el.dataset.k ?? ""); setFlash("Cancellation undone"); }
  else if (act === "restore") { await store.restoreDate(viewDate); setFlash("Cancellation undone"); }
  else if (act === "addgo") {
    const v = (i: string) => (document.getElementById(i) as HTMLInputElement | null)?.value ?? "";
    const [h, m] = (v("addStart") || "09:00").split(":").map(Number); const end = h * 60 + m + Number(v("addLen"));
    const f = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
    if (v("addPupil")) { await store.addLesson({ date: viewDate, time: `${f(h * 60 + m)} - ${f(end)}`, pupilId: v("addPupil") }); sheet = null; setFlash("Lesson added"); }
  }

  else if (act === "note") { sheet = { kind: "note", slotId: id }; nDelAsk = false; }
  else if (act === "classnote") { sheet = { kind: "note", slotId: id, group: true }; nDelAsk = false; }
  else if (act === "noteadd") { nAdd = { date: "", key: "", text: "", shared: true }; sheet = { kind: "noteadd", slotId: "" }; nDelAsk = false; }
  else if (act === "noteaddsave") {
    const text = (document.getElementById("noteText") as HTMLTextAreaElement).value;
    if (!text.trim() || !nAdd.key) { focusQuiet(document.getElementById("noteText")); return; }
    const whole = nAdd.key.startsWith("class:");
    const slotId = whole ? (nAddDay?.slots.find((x) => x.kind === "group" && (x.group ?? "Group lesson") === nAdd.key.slice(6))?.slotId ?? "") : nAdd.key;
    await store.saveNote({ slotId, text, shared: document.getElementById("shareToggle")!.classList.contains("on"), wholeClass: whole });
    sheet = null; setFlash("Note saved");
  }
  else if (act === "pfprefsave") { await store.updatePrefs({ inApp: document.getElementById("prefInApp")!.classList.contains("on"), absenceEmail: document.getElementById("prefEmail")!.classList.contains("on") }); pfPrefsSaved = "Saved."; }
  else if (act === "invemail") { setTimeout(() => document.getElementById("invEditEmail")?.scrollIntoView({ block: "center" }), 80); iEditId = id; iEditEmail = invites.find((x) => x.id === id)?.email ?? ""; iEditErr = ""; }
  else if (act === "rpstage") { const v = el.dataset.v as ReportStage; if (v === "published" && offRep.stage !== "published") rpPublishAsk = true; else { rpPublishAsk = false; await store.setReportStage(v); } }
  else if (act === "rppublish") { rpPublishAsk = false; await store.setReportStage("published"); }
  else if (act === "rpread") { const k = el.dataset.key ?? ""; if (rpRead === k) { rpRead = ""; rpReadText = ""; } else { rpReadText = await store.readReport(k); rpRead = k; } }
  else if (act === "rpreadfold") { rpListOpen = !rpListOpen; if (!rpListOpen) { rpRead = ""; rpReadText = ""; } }
  else if (act === "rpfold") rpFold = !rpFold;
  else if (act === "rpmore") rpShown += 25;
  else if (act === "rpno") rpPublishAsk = false;
  else if (act === "rpopen") { rpOpen = el.dataset.key ?? ""; rpErr = ""; rpDelAsk = false; }
  else if (act === "rpclose") { rpOpen = ""; rpErr = ""; rpDelAsk = false; }
  else if (act === "rpsave") { try { await store.saveReport(el.dataset.key ?? "", (document.getElementById("rpText") as HTMLTextAreaElement).value); rpOpen = ""; rpErr = ""; } catch (x) { rpErr = (x as Error).message; } }
  else if (act === "rpdelask") rpDelAsk = true;
  else if (act === "rpdelno") rpDelAsk = false;
  else if (act === "rpdelyes") { try { await store.saveReport(el.dataset.key ?? "", ""); } catch (x) { rpErr = (x as Error).message; } rpOpen = ""; rpDelAsk = false; }
  else if (act === "invemailcancel") { iEditId = ""; iEditErr = ""; }
  else if (act === "invemailsave") { iEditEmail = (document.getElementById("invEditEmail") as HTMLInputElement).value; try { await store.changeInviteEmail(id, iEditEmail); iEditId = ""; iEditErr = ""; } catch (x) { iEditErr = (x as Error).message; } }
  else if (act === "noteopen") { sheet = { kind: "noteedit", slotId: id }; nDelAsk = false; }
  else if (act === "audates") auDates = !auDates && !(aFrom || aTo);
  else if (act === "aumore") aShown += AU_PAGE;
  else if (act === "auclear") { aCat = ""; aRole = ""; aQ = ""; aFrom = ""; aTo = ""; aShown = AU_PAGE; auDates = false; }
  else if (act === "nfilter") nFilter = (el.dataset.v as typeof nFilter) ?? "all";
  else if (act === "notedelask") nDelAsk = true;
  else if (act === "notedelno") nDelAsk = false;
  else if (act === "notedelyes") { await store.deleteNote(id); sheet = null; nDelAsk = false; setFlash("Note deleted"); }
  else if (act === "noteeditsave") { await store.updateNote(id, { text: (document.getElementById("noteText") as HTMLTextAreaElement).value, shared: document.getElementById("shareToggle")!.classList.contains("on") }); sheet = null; setFlash("Note saved"); }
  else if (act === "email") { emailFiles = []; sheet = { kind: "email", slotId: id }; }
  else if (act === "emailgroup") { emailFiles = []; sheet = { kind: "email", slotId: id, group: true }; }
  else if (act === "switchview") { const v = el.dataset.v === "office" ? "office" : el.dataset.v === "parent" ? "parent" : "teacher"; if (v === "parent") { store.switchView(v); location.href = GUEST ? guestRoleLinks.parent : "/parents/"; return; } history.replaceState(null, "", BASE); tView = "home"; oTab = "home"; store.openAsOffice(null); officeEdit = false; store.switchView(v); menuOpen = false; profileOpen = false; sheet = null; pick = ""; viewDate = ""; flash = ""; }
  else if (act === "peopleedit") { peopleEdit = el.dataset.id ?? ""; peopleErr = ""; peopleSaved = ""; peopleDraft = null; }
  else if (act === "peoplecancel") { peopleEdit = ""; peopleErr = ""; peopleDraft = null; }
  else if (act === "peoplesave") {
    const box = document.querySelector<HTMLElement>("[data-person]"); const held = Array.from(box?.querySelectorAll<HTMLInputElement>("input[name=held]:checked") ?? []).map((i) => i.value as HeldRole);
    const hodV = (document.getElementById("hodSel") as HTMLSelectElement | null)?.value ?? ""; const kids = Array.from(box?.querySelectorAll<HTMLInputElement>("input[name=kid]:checked") ?? []).map((i) => i.value); peopleDraft = { held, hod: hodV, children: kids };
    const r = await store.setStaffRoles(peopleEdit, held, hodV, kids);
    if (r.ok) { const nm = people.find((x) => x.id === peopleEdit)?.name ?? ""; peopleEdit = ""; peopleErr = ""; peopleDraft = null; peopleSaved = `Roles saved for ${nm.replace(/\.$/, "")}.`; } else peopleErr = r.error;
  }
  else if (act === "close") { if (sheet?.kind === "cancel" && sheet.draft.saving) return; sheet = null; emailFiles = []; nDelAsk = false; }
  else if (act === "toggle") { el.classList.toggle("on"); el.setAttribute("aria-checked", el.classList.contains("on") ? "true" : "false"); return; }
  else if (act === "set") { await store.setStatus(id, el.dataset.status as Status); sheet = null; setFlash("Saved"); }
  else if (act === "allgroup") { const n = await store.markAllPresent({ group: el.dataset.group! }, viewDate); setFlash(`${n} marked present`); }
  else if (act === "allday") { const n = await store.markAllPresent({ all: true }, viewDate); setFlash(`${n} marked present`); }
  else if (act === "savenote") {
    await store.saveNote({ slotId: id, text: (document.getElementById("noteText") as HTMLTextAreaElement).value, shared: document.getElementById("shareToggle")!.classList.contains("on"), wholeClass: el.dataset.whole === "1" });
    sheet = null; setFlash("Note saved");
  } else if (act === "sendemail") {
    await store.sendParentEmail({ slotId: id, toWholeGroup: sheet?.group, subject: (document.getElementById("emailSubj") as HTMLInputElement).value, body: htmlToText(emailEditorHtml()), bodyHtml: emailEditorHtml() });
    if (GUEST) { registerReceiptContext = registerReceiptKey(); flash = ""; }
    else setFlash("Email saved");
    sheet = null; emailFiles = [];
  }
  await render();
  if (el.hasAttribute("data-section-choice")) { focusSectionPage(root); return; }
  if (act === "sendemail" && localRegisterStatus && registerReceiptContext) {
    localRegisterStatus.textContent = "";
    requestAnimationFrame(() => requestAnimationFrame(() => { localRegisterStatus.textContent = localRegisterNotice; }));
  }
  if (act === "invemail") focusQuiet(document.getElementById("invEditEmail"));
  if (act === "tcto") root.querySelector<HTMLElement>('[data-act="tcto"]')?.focus();
  if (act === "tcopen") focusQuiet(root.querySelector<HTMLElement>('[data-act="tcto"]'));
  if (act === "tccancel" && !tcOpen) root.querySelector<HTMLElement>('[data-act="tcopen"]')?.focus();
  if (act === "rpopen") focusQuiet(document.getElementById("rpText"));
  if (act === "rpclose" || act === "rpsave" || act === "rpdelyes") document.querySelector<HTMLElement>(`[data-act="rpopen"][data-key="${CSS.escape(el.dataset.key ?? "")}"]`)?.focus();
  if (act === "invemailcancel" || (act === "invemailsave" && !iEditId)) document.querySelector<HTMLElement>(`[data-act="invemail"][data-id="${CSS.escape(id)}"]`)?.focus();
  if (keep) document.querySelector<HTMLElement>(keep)?.focus();
  if (act === "home") document.querySelector<HTMLElement>(".hd-logo")?.focus();
  if ((act === "cancelgo" && !sheet) || act === "uncx" || act === "restore") root.querySelector<HTMLElement>("[data-cx-result]")?.focus();
});
root.addEventListener("change", (e) => {
  const t = e.target as HTMLSelectElement;
  if (sheet?.kind === "cancel" && teacher && ["cxScope", "cxLesson", "cxClass"].includes(t.id)) {
    const draft = sheet.draft;
    readCancellationDetails(draft);
    if (t.id === "cxScope" && ["lesson", "class", "day"].includes(t.value)) {
      draft.scope = t.value as CancelDraft["scope"];
      draft.error = undefined;
      void render().then(() => focusQuiet(root.querySelector<HTMLElement>("#cxScope")));
    } else {
      draft.error = undefined;
      const selectedClass = root.querySelector<HTMLElement>("#cxClassName");
      if (selectedClass) { selectedClass.textContent = draft.className; selectedClass.hidden = !draft.className; }
      const next = root.querySelector<HTMLButtonElement>('[data-act="cxreview"]');
      if (next) next.disabled = !cancellationTarget(teacher, draft);
    }
    return;
  }
  if (t.id === "naDate" || t.id === "naSubj") {
    nAdd.text = (document.getElementById("noteText") as HTMLTextAreaElement | null)?.value ?? nAdd.text;
    nAdd.shared = document.getElementById("shareToggle")?.classList.contains("on") ?? nAdd.shared;
    if (t.id === "naDate") { nAdd.date = t.value; nAdd.key = ""; nAdd.text = ""; } else { nAdd.key = t.value; nAdd.text = ""; }
    void render(); return;
  }
  if (t.id === "rpTeacher") { rpTeacher = t.value; rpShown = 25; } else if (t.id === "obStatus") { obStatus = t.value; obShown = 25; } else if (t.id === "obRole") { obRole = t.value; obShown = 25; } else if (t.id === "auCat") { aCat = t.value; aShown = AU_PAGE; } else if (t.id === "auRole") { aRole = t.value; aShown = AU_PAGE; } else if (t.id === "auFrom" || t.id === "auTo") { if (t.id === "auFrom") aFrom = t.value; else aTo = t.value; aShown = AU_PAGE; } else if (t.id === "fTeacher") fTeacher = t.value; else if (t.id === "fDept") fDept = t.value; else if (t.id === "eTeacher") eTeacher = t.value; else if (t.id === "eDate") { eDate = t.value; return; } else if (t.id === "rDate") { rDate = t.value; roomMsg = ""; roomDraft = {}; roomDraftDate = ""; } else if (t.id === "nSubject") nSubject = t.value; else if (t.id === "nTeacher") { nTeacher = t.value; nSubject = ""; } else return;
  if (t.id === 'fTeacher' || t.id === 'eTeacher') {
    const focus = t.id;
    void render().then(() => root.querySelector<HTMLElement>(`#${focus}`)?.focus({preventScroll:true}));
  } else void render();
});
store.subscribe(() => { if (!sheet && !termOpen && !addPerson) void render(); });
window.addEventListener("popstate", () => {
  const restore = profileTrail.restore(ownerKey());
  const search = takeTeacherSearchOrigin();
  sheet = null; pick = ""; menuOpen = false;
  if (restore) { const v = restore.view; person = v.person; oTab = v.tab; tView = v.view; viewDate = v.date; }
  else routedFor = "";
  void render().then(() => {
    if (restore) restore.focus();
    else if (search) restoreTeacherSearch(search);
    else if (person) profileTrail.heading();
    else window.scrollTo(0,0);
  });
});
if (GUEST && !GUEST_CHOOSER) {
  const explicit = location.pathname === BASE && (guestChoice === 'teacher' || guestChoice === 'office') ? guestChoice : undefined;
  const current = store.session()?.role;
  const inferred = stagingDirectEntry() ? roleForStagingStaff(routeSegs(BASE, location.pathname)[0] ?? '', current) : undefined;
  const want = explicit ?? inferred;
  if (want) {
    if (explicit || want !== current) {
      const role = DEMO_ACCOUNTS.find(a => a.session.role === want);
      if (role) store.demoSwitch(role.email);
    }
    if (store.session()?.role === want) rememberGuestRole(want);
    if (explicit) history.replaceState(null, '', BASE);
  }
}
if (!GUEST && new URLSearchParams(location.search).get("as") === "office") {
  signInRole = "office";
  if (SHOW_SWITCH && store.session() && store.session()!.role !== "office") { const a = store.demoAccounts().find((x) => x.role === "office"); if (a) store.demoSwitch(a.email); }
  history.replaceState(null, "", BASE);
}
void render().then(() => {
  if (person && isFromTeacherDirectory()) profileTrail.heading();
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav?.type !== 'back_forward') return;
  const search = takeTeacherSearchOrigin();
  if (search) restoreTeacherSearch(search);
});
if (wantTour) void render().then(() => { if (store.session()) beginStaffTour(); });
