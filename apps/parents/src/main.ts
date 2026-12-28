import {PersonTrail, personLink, icon, type PersonRef} from "@cms/core";
import { toggleHeaderTheme } from "@cms/core";
import { stagingDirectEntry, teacherContactsAvailable, teacherContactsHref } from "@cms/core";
import "@cms/core/styles.css";
import logo from "@cms/core/logo.jpg";
import { messageHtml, sampleInvoicePdf, DemoMessageDrafts, emptyDraft, hasDraftContent, draftPreviewHtml, draftStatusHtml, showDraftStatus, DEMO_ACCOUNTS, MockStore, guestEntryHtml, guestRoleLinks, rememberGuestRole, choseGuestParent, toggleHeaderSearch, type HeaderSearchItem, startTour, type TourStep, parseParentRoute, parentSegs, routeSegs, joinPath, joinNames, fmtDate, dayWord, ordSup, applyTheme, installMenuFocus, installStripCentre, installDropdowns, navHtml, installNav, installHeaderNavigation, syncHeaderLocation, focusSectionPage, installScrollLock, esc, statusInfo, themeLabel, type PortalView, type Thread, type MessageTarget, type ParentNote, type ParentReport, type TimetableView, type RegisterView, type RegisterTerm, type Status, type InviteInfo, type JoinStage, joinView, forgotView, profileView, headerHtml, config } from "@cms/core";

const GUEST = import.meta.env.MODE === "portal-guest" && location.pathname.startsWith("/explore/");
const guestChoice = GUEST ? new URLSearchParams(location.search).get("role") : null;
// Data comes from MockStore (fictional, in-browser). Swap for a Supabase store when a project exists.
const sampleBilling = (import.meta.env.MODE === "demo" || GUEST);
const store = new MockStore("parents", sampleBilling, GUEST ? "cms-portal-guest-v1" : undefined, GUEST && import.meta.env.VITE_PORTAL_GUEST_TARGET === "staging");
const drafts = new DemoMessageDrafts(undefined, GUEST ? "cms-portal-guest-v1:draft:" : undefined);
const draftOwner = (): string => { const s = store.session(); return s ? `${s.role}:${s.userId}` : ""; };
// Test site only: a link to the other app. The real build (staff. and parents. hostnames) leaves it out.
const SHOW_SWITCH = (import.meta.env.MODE === "demo" || GUEST);
const root = document.getElementById("app")!;
applyTheme();
installDropdowns();
installNav(); installHeaderNavigation();
installScrollLock();
installMenuFocus(); installStripCentre();
let sheetOpen = false;
let pReports: ParentReport[] = [];
let picked: string[] = [];
let pickedKids: string[] = [];
let reasonText = "";
let signInError = "";
let joinToken = GUEST ? "" : new URLSearchParams(location.search).get("join") ?? "";
let joinStage: JoinStage = "set", joinErr = "", joinInfo: InviteInfo | null = null;
let forgot = { on: false, sent: false, email: "" };
const leaveJoin = () => { joinToken = ""; joinStage = "set"; joinErr = ""; joinInfo = null; history.replaceState(null, "", location.pathname); };
let editId: string | null = null, editDates: string[] = [], editOrig = "", editReason = "", editKid = "", editErr = "", confirming = false;
let removeDates: string[] = [];

let pfTab: "details" | "password" = "details", profileOpen = false, pfSaved = "", pfErr = "", pfPwOk = "", pfPwErr = "", pfName = "", pfPhone = "", pfFirst: string | undefined = undefined;
let menuView: "main" | "switch" = "main";
let menuOpen = false;
type Tab = "home" | "timetable" | "register" | "reports" | "messages" | "invoices";
let pTeachers: MessageTarget[] = [], pRecipients: MessageTarget[] = [], invoiceId = "", pnOpen = false, pnTeacher = "", pnSubj = "", pnBody = "", pnErr = "";
let pMsgs: Thread[] = [], msgReply = "", msgErr = "", msgDraft = "";
const newIds = new Set<string>();
const msgUnread = (): number => pMsgs.filter((t) => t.unread).length;
let tab = "home" as Tab;
let teacherId = "", ptc: import("@cms/core").ParentTeacherCard | null = null;
let person: PersonRef | null = null;
let children: {id:string;name:string}[] = [];
const profileLink = (kind:PersonRef['kind'],id:string|undefined,name:string) => id && name ? personLink(BASE,{kind,id},name) : esc(name);
const childLink = (name: string,id?:string) => {
  const matches = children.filter(p => p.name === name || p.name.split(' ')[0] === name);
  return profileLink('pupil',id ?? (matches.length === 1 ? matches[0].id : undefined),name);
};
/** Resolve names only within the family's visible roster; ambiguity stays plain text. */
const teacherLink = (name: string,id?:string) => {
  const matches = pTeachers.filter(t => t.name === name);
  return profileLink('teacher',id ?? (matches.length === 1 ? matches[0].teacherId : undefined),name);
};
const recipientProfile = (id:string) => {
  const recipient = pRecipients.find(t => t.teacherId === id && pTeachers.some(teacher => teacher.teacherId === id));
  return recipient ? teacherLink('Profile: ' + recipient.name, recipient.teacherId) : '';
};
const contactLink = (name:string,id?:string) => profileLink('parent',id && store.parentPerson(id) ? id : undefined,name);
const personBack = `<button type="button" class="pf-back" data-act="tcback"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</button>`;
function familyProfile() {
  const pupil = person?.kind === 'pupil' ? store.familyPupilPerson(person.id) : null;
  const parent = person?.kind === 'parent' ? store.parentPerson(person.id) : null;
  const heading = pupil?.name ?? parent?.name ?? 'Profile unavailable';
  const section = (title:string, items:string[]) => items.length ? `<section class="pp-sec"><h2 class="group-title">${esc(title)}</h2><ul class="profile-name-list${title === 'Pupils' ? ' profile-columns' : ''}">${items.map(item=>`<li>${item}</li>`).join('')}</ul></section>` : '';
  return `<div class="wrap"><div class="content"><div class="phone"><div class="card family-profile"><div class="profile-title">${personBack}<h1 class="pagetitle" data-person-heading tabindex="-1">${esc(heading)}</h1></div>
    <div class="profile-columns">${pupil ? section('Teachers',pupil.teachers.map(t=>teacherLink(t.name,t.id)))+section('Lessons',pupil.lessons.map(esc)) : ''}${parent ? section('Pupils',parent.pupils.map(p=>childLink(p.name,p.id))) : ''}</div>
    </div></div></div></div>`;
}
function teacherCardView(): string {
  const t = ptc!;
  const kids = t.children.length ? `<div class="pp-sec"><div class="group-title">Your children with ${esc(t.name)}</div><div class="pp-row">${t.children.map(name=>childLink(name)).join(", ")}</div></div>` : "";
  const classes = t.classes.length ? `<div class="pp-sec"><div class="group-title">Classes</div>${t.classes.map((c) => `<div class="pp-row">${esc(c)}</div>`).join("")}</div>` : "";
  return `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}<div class="card">
    <div class="profile-title">${personBack}<h1 class="pagetitle" data-person-heading tabindex="-1">${esc(t.name)}</h1>${t.former ? `<div class="pagesub">Former teacher</div>` : ""}</div>
    <div class="btns person-actions"><button type="button" class="chg profile-action-icon" data-act="ptcmsg" data-id="${esc(t.id)}"><span>Message teacher${icon('message')}</span></button>${teacherContactsAvailable() ? `<a class="chg profile-action-icon" href="${esc(teacherContactsHref('parent', t.id))}"><span>Contact details${icon('contact')}</span></a>` : ""}</div>
    <div class="profile-columns">${kids}${classes}</div>
  </div></div></div></div>`;
}
const BASE = import.meta.env.BASE_URL;
const profileTrail = new PersonTrail<{person:PersonRef|null;teacherId:string;tab:Tab;kid:string;notes:boolean;invoice:string;sheet:boolean;edit:string|null}>(root);
let routedFor = "", urlApplied = false;
function applyUrl() {
  if (!store.session()) return;
  const r = parseParentRoute(routeSegs(BASE, location.pathname));
  resetCompose(); tab = r.tab === "invoices" && !sampleBilling ? "home" : r.tab; invoiceId = sampleBilling ? r.invoiceId ?? "" : ""; profileOpen = !GUEST && r.profile; teacherId = r.teacherId; person = r.person ?? null; notesPage = false; urlApplied = true;
  kidFilter = new URLSearchParams(location.search).get("kid") ?? "";
}
function syncUrl() {
  if (!store.session() || joinToken) return;
  const want = joinPath(BASE, parentSegs({ tab, profile: profileOpen, teacherId, invoiceId, person })) + (kidFilter ? "?kid=" + encodeURIComponent(kidFilter) : "");
  if (want !== location.pathname + location.search) { if (urlApplied) history.replaceState(null, "", want); else history.pushState(profileTrail.routeState(), "", want); }
  urlApplied = false;
  syncHeaderLocation();
}
let regTerm = "aut26";
let notesPage = false, notesKid = "";
let kidFilter = "";
/** ?kid= may carry an id or a first name. Anything that matches no child falls back to All children. */
const fixKid = (kids: { id: string; name: string }[]) => { if (!kidFilter) return; const k = kids.find((c) => c.id === kidFilter) ?? kids.find((c) => c.name.split(" ")[0].toLowerCase() === kidFilter.toLowerCase()); kidFilter = k ? k.id : ""; };
const selectedChildProfile = (kids:{id:string;name:string}[],id:string) => {
  const child = kids.find(p => p.id === id);
  return child ? `<div class="person-selector-link">${childLink('Profile: '+child.name,child.id)}</div>` : '';
};
const kidBar = (kids: { id: string; name: string }[], flush = false) => kids.length > 1 ? `<div class="filters${flush ? " kidf" : ""}"><div class="seg" aria-label="Child"><button class="${kidFilter ? "" : "on"}" data-act="kid" data-id="">All children</button>${kids.map((c) => `<button class="${kidFilter === c.id ? "on" : ""}" data-act="kid" data-id="${esc(c.id)}">${esc(c.name.split(" ")[0])}</button>`).join("")}</div>${selectedChildProfile(kids,kidFilter)}</div>` : "";
const openNotes = new Set<string>();
const tabsHtml = () => navHtml(([["home", "Home"], ["timetable", "Timetable"], ["register", "Register"], ["reports", "Reports"], ["invoices", "Invoices"]] as [Tab, string][]).filter(([k]) => k !== "invoices" || (sampleBilling && maySeeGuestInvoices())).filter(([k]) => k !== "reports" || pReports.length > 0).map(([key, l]) => ({ key, label: l, act: "tab" })), tab, "ptabs", "Sections");
const CAL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
let messageOwner = "";
let pnSaved: boolean | null = null, msgSaved: boolean | null = null, financeSaved = false;
const pnKey = () => tab === "invoices" && invoiceId ? `parent:invoice:${invoiceId}` : "parent:new";
const msgKey = (id = msgReply) => `parent:reply:${id}`;
const invoiceSubject = (id: string) => `Question about invoice ${id}`;
function hasParentDraft(subject: string, body: string, invoice = false): boolean {
  return hasDraftContent(invoice && subject.trim() === invoiceSubject(invoiceId) ? "" : subject, body);
}
function saveCompose(): void {
  const keep = hasParentDraft(pnSubj, pnBody, tab === "invoices" && !!invoiceId);
  const saved = drafts.write(draftOwner(), pnKey(), keep ? { subject: pnSubj, body: pnBody, recipients: pnTeacher ? [pnTeacher] : [], pupils: [] } : emptyDraft());
  pnSaved = keep ? saved : null;
  showDraftStatus("pnSaved", pnSaved);
}
function resetCompose(): void { pnOpen = false; pnErr = pnSubj = pnBody = pnTeacher = ""; pnSaved = null; }
function resetReply(): void { msgReply = msgDraft = msgErr = ""; msgSaved = null; }
function newMsgCard(invoice = false): string {
  if (!pRecipients.length) return "";
  const saved = drafts.read(draftOwner(), pnKey()), resumable = hasParentDraft(saved.subject, saved.body, invoice);
  const recipient = invoice ? "Finance" : pRecipients.find(t => t.teacherId === saved.recipients[0])?.name ?? "";
  if (!pnOpen) return `<div class="${invoice ? "invoice-ask" : "compose-entry"}">${resumable ? draftPreviewHtml(saved, recipient) : ""}<button type="button" class="bigbtn" data-act="pnopen">${resumable ? "Resume draft" : invoice ? "Ask Finance" : "New message"}</button></div>`;
  const cur = invoice ? "finance" : pRecipients.some((t) => t.teacherId === pnTeacher) ? pnTeacher : "";
  const to = invoice ? `<h3 id="invoice-question-title" tabindex="-1">Ask Finance</h3><p class="invoice-reference">Invoice ${esc(invoiceId)}</p>` : `<label class="addlbl" for="pnTeacher">To</label><select class="field" id="pnTeacher"><option value=""${cur === "" ? " selected" : ""}>Choose a recipient</option>${pRecipients.map((t) => `<option value="${esc(t.teacherId)}"${t.teacherId === cur ? " selected" : ""}>${esc(t.name)}${t.children.length ? ` (${t.children.map(esc).join(", ")}${t.former ? ", former teacher" : ""})` : ""}</option>`).join("")}</select><div class="person-selector-link" id="pnTeacherProfile">${recipientProfile(cur)}</div>`;
  return `<div class="msg-card">${to}
    <label class="addlbl" for="pnSubj">Subject</label>${invoice ? `<textarea class="field invoice-subject" id="pnSubj" rows="2" maxlength="120" autocomplete="off">${esc(pnSubj)}</textarea>` : `<input class="field" id="pnSubj" maxlength="120" autocomplete="off" value="${esc(pnSubj)}">`}
    <label class="addlbl" for="pnBody">Message</label><textarea class="field" id="pnBody" rows="5" maxlength="2000" autocomplete="off">${esc(pnBody)}</textarea>
    ${invoice && GUEST ? '<p class="invoice-local-note">Finance is not notified when you save.</p>' : ""}${draftStatusHtml("pnSaved", pnSaved)}${pnErr ? `<div class="alertrow" style="margin:8px 0 0">${esc(pnErr)}</div>` : ""}<div class="pbtns"><button type="button" class="bigbtn" data-act="pnsend"${cur ? "" : " disabled"}>${GUEST ? "Save message" : "Send"}</button><button type="button" class="nc-btn" data-act="pncancel">Close</button></div></div>`;
}
function messagesView(): string {
  const card = (t: Thread): string => `<div class="msg-card"><div class="msg-h"><strong>${esc(t.subject)}</strong>${newIds.has(t.id) ? '<span class="chip Present">New</span>' : ""}</div><div class="msg-to">${t.msgs[0]?.from === "parent" && !t.body ? "To" : "From"} ${t.teacher === "Finance" ? "Finance" : teacherLink(t.teacher)} &middot; ${esc(t.at)}${t.invoiceId ? ` &middot; Invoice ${esc(t.invoiceId)}` : ""}${t.childNames.length ? ` &middot; about ${t.childNames.map(name=>childLink(name)).join(", ")}` : ""}${t.localOnly && t.teacher !== "Finance" ? " · Not delivered" : ""}</div>${t.body ? `<div class="msg-body">${messageHtml(t.body, t.bodyHtml)}</div>` : ""}
    ${t.msgs.map((m) => `<div class="msg-b ${m.from}"><div class="msg-w">${m.from === "teacher" ? teacherLink(m.name) : m.mine !== false ? "You" : contactLink(m.name,m.by)} &middot; ${esc(m.at)}${m.localOnly && t.teacher !== "Finance" ? " · Not delivered" : ""}</div><div class="msg-t">${messageHtml(m.text, m.textHtml)}</div></div>`).join("")}
    ${msgReply === t.id ? `<label class="addlbl" for="msgText">Your reply to ${esc(t.teacher)}</label><textarea class="field" id="msgText" rows="4" maxlength="2000" autocomplete="off">${esc(msgDraft)}</textarea>${draftStatusHtml("msgSaved", msgDraft ? msgSaved : null)}${msgErr ? `<div class="alertrow" style="margin:8px 0 0">${esc(msgErr)}</div>` : ""}<div class="pbtns"><button type="button" class="bigbtn" data-act="msgsend">${GUEST ? "Save message" : "Send reply"}</button><button type="button" class="nc-btn" data-act="msgcancel">Close</button></div>` : `<button type="button" class="nc-btn" data-act="msgopen" data-id="${esc(t.id)}">${drafts.read(draftOwner(), msgKey(t.id)).body ? "Resume reply" : "Reply"}</button>`}</div>`;
  return `<div class="card"><div style="padding:12px 16px 4px"><h2 class="pagetitle">Messages</h2></div>${financeSaved ? '<p class="invoice-local-note" role="status">Message saved. Finance was not notified.</p>' : ""}${newMsgCard()}${pMsgs.length ? pMsgs.map(card).join("") : '<div class="note-meta" style="padding:8px 16px 16px">No messages yet.</div>'}</div>`;
}
const invoiceMoney = new Intl.NumberFormat('en-GB', {style:'currency',currency:'GBP'});
const gbp = (pence: number) => invoiceMoney.format(pence / 100);
const invoiceStatus = (i: { total: number; paid: number; dueNow: number }): string =>
  i.paid >= i.total ? "Paid" : i.dueNow > 0 ? `<span>${gbp(i.dueNow)}</span> <span class="invoice-due-label">due now</span>` : "Nothing due now";
let invoiceDetailsOpen: boolean | undefined;
let lastInvoiceRow = "";
function invoicesView(): string {
  const rank = (i: { total: number; paid: number; dueNow: number }) => i.paid >= i.total ? 2 : i.dueNow > 0 ? 0 : 1;
  const items = store.parentInvoices().sort((a, b) => rank(a) - rank(b));
  const invoice = invoiceId ? store.parentInvoice(invoiceId) : undefined;
  if (invoiceId) {
    const back = '<button type="button" class="notebtn sec tall" data-act="invoicelist">Back to invoices</button>';
    if (!invoice) return `<section class="card parent-invoices">${back}<h2 class="pagetitle">Invoice not found</h2></section>`;
    const outstanding = invoice.total - invoice.paid;
    const detailsOpen = invoiceDetailsOpen ?? matchMedia("(min-width: 850px)").matches;
    return `<section class="card parent-invoices">${back}<div class="invoice-detail${pnOpen ? " invoice-question-open" : ""}"><div class="invoice-summary"><h2 class="pagetitle">${esc(invoice.description)}</h2>
      <p class="invoice-reference">Invoice ${esc(invoice.id)} · ${esc(invoice.issued)}</p><p class="invoice-amount">${invoiceStatus(invoice)}</p>
      ${outstanding > invoice.dueNow ? `<p class="invoice-outstanding">${gbp(outstanding)} outstanding in total</p>` : ""}
      ${invoice.timingNote ? `<p class="invoice-outstanding">${esc(invoice.timingNote)}</p>` : ""}
      <details class="invoice-breakdown"${detailsOpen ? " open" : ""}><summary>Details</summary><dl><div><dt>Invoice total</dt><dd>${gbp(invoice.total)}</dd></div><div><dt>Paid to date</dt><dd>${gbp(invoice.paid)}</dd></div></dl>${GUEST ? `<a class="notebtn sec" download="${esc(invoice.id)}-invoice.pdf" href="${sampleInvoicePdf({ id: invoice.id, issued: invoice.issued, recipient: store.session()?.name ?? "Family", lines: [{ student: store.session()?.userId === "parent-fixture" ? "Milo Alderby" : "Pupil", item: `Package - ${invoice.description}`, pence: invoice.total }], termOnly: true, schedule: invoice.id === "FAM-204" ? ["Three monthly payments, September to November 2026.", "Amount of each monthly payment: £162.00."] : invoice.timingNote ? ["Nothing due now.", invoice.timingNote] : [] })}">Invoice PDF ${esc(invoice.id)}</a>` : ""}</details>
      </div><div class="invoice-question">${newMsgCard(true)}</div></div></section>`;
  }
  return `<section class="card parent-invoices"><h2 class="pagetitle">Invoices</h2>${items.length ? `<ul>${items.map(i=>`<li><a class="invoice-row" href="${esc(joinPath(BASE, ['invoices', encodeURIComponent(i.id)]))}" data-act="invoiceopen" data-id="${esc(i.id)}"><span class="invoice-row-title"><strong>${esc(i.description)}</strong><span class="invoice-reference">${esc(i.id)} · ${esc(i.issued)}</span></span><span class="invoice-row-status">${invoiceStatus(i)}</span></a></li>`).join('')}</ul>` : '<p>No invoices yet.</p>'}</section>`;
}
function reportsView(kids: { id: string; name: string }[]): string {
  fixKid(kids);
  const name = kids.find((c) => c.id === kidFilter)?.name;
  const reps = pReports.filter((r) => !name || r.child === name);
  const years = [...new Set(reps.map((r) => r.year))].sort((a, b) => b - a);
  const body = years.length ? years.map((y) => `<div class="group-title">${y}</div>${reps.filter((r) => r.year === y).map((r) => `<div class="rp-card"><div class="rp-for">${childLink(r.child)} &middot; ${esc(r.label)} &middot; ${teacherLink(r.teacher)}</div><div class="rp-body">${esc(r.text)}</div></div>`).join("")}`).join("") : `<div class="note-meta" style="padding:8px 16px 16px">No reports yet${name ? ` for ${esc(name.split(" ")[0])}` : ""}.</div>`;
  return `<div class="card"><div style="padding:12px 16px 4px"><h2 class="pagetitle">Reports</h2></div>${kidBar(kids)}${body}</div>`;
}
function timetableView(v: TimetableView): string {
  fixKid(v.children);
  if (kidFilter) v = { ...v, lessons: v.lessons.filter((l) => l.childId === kidFilter) };
  const first = v.lessons[0];
  const rows = (kid: string) => v.lessons.filter((l) => l.childId === kid).map((l) => {
    const dt = new Date(l.iso + "T12:00:00Z"); const dd = ordSup(dt.getUTCDate()), mm = dt.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    const chip = l.state === "cancelled" ? '<span class="chip Cancelled">No lesson</span>' : l.state === "absence" ? '<span class="chip Late">Absence reported</span>' : l.when === "today" ? `<span class="chip Present">${dayWord(l.iso)}</span>` : "";
    return `<div class="tt-row${l.state === "cancelled" ? " cx" : ""}"><div class="tt-date" aria-hidden="true"><span>${esc(dt.toLocaleDateString("en-GB", {weekday:"short", timeZone:"UTC"}))}</span><strong>${dd}</strong><span>${esc(mm)}</span></div>
      <div class="tt-main"><div class="tt-what"><strong>${esc(l.what)}</strong> &middot; ${esc(l.time)}</div><div class="tt-sub"><span class="tt-t">${teacherLink(l.teacher)}</span><span class="tt-dot"> &middot; </span><span class="tt-r">${l.roomKind === "usual" ? `${esc(l.room)} (expected)` : esc(l.room)}</span></div>${l.reason && l.state !== "on" ? `<div class="tt-why">${esc(l.reason)}</div>` : ""}<span class="sr-only">${esc(l.date)}</span></div><span class="tt-st">${chip}</span></div>`;
  }).join("");
  return `${kidBar(v.children, true)}<div class="card ttcard"><div style="padding:12px 16px 4px"><h2 class="pagetitle">Timetable</h2>
    <div class="pagesub">${v.children.length > 1 ? "" : first ? `${esc(first.day)}s, ${esc(first.time)} with ${teacherLink(first.teacher)}.` : "No lessons found."}</div></div>
    <div class="tt-kids">${(kidFilter ? v.children.filter((c) => c.id === kidFilter) : v.children).map((c) => `${v.children.length > 1 ? `<div class="group-title">${childLink(c.name,c.id)}</div>` : ""}<div class="tt-list"><div class="tt-head" aria-hidden="true"><span class="tt-hd">Date</span><div class="tt-main"><span>Lesson</span><span>Teacher</span><span>Room</span></div><span class="tt-st">Status</span></div>${rows(c.id) || '<div class="tt-empty">No upcoming lessons.</div>'}</div>`).join("")}</div></div>`;
}
function registerView(vs: RegisterView[]): string {
  const bar = kidBar(vs.filter((v, i, all) => all.findIndex((o) => o.childId === v.childId) === i).map((v) => ({ id: v.childId, name: v.child })), true);
  fixKid(vs.map((v) => ({ id: v.childId, name: v.child })));
  if (kidFilter) vs = vs.filter((v) => v.childId === kidFilter);
  const v0 = vs[0];
  const picker = v0 ? `<div class="card pickcard" style="margin-bottom:12px"><div class="filters" style="border:0"><div class="frow"><label>Term <select id="regTerm">${[...v0.terms.map((t) => [t.id, t.label]), ["year", "Whole year (Sep 2026 to Jul 2027)"]].map(([id, l]) => `<option value="${id}"${id === regTerm ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label></div></div></div>` : "";
  return bar + picker + `<div class="rg-cards${vs.length === 1 ? " one" : ""}">` + vs.map((v) => {
    const term: RegisterTerm = regTerm === "year" ? { id: "year", label: "Whole year", from: v.terms[0].from, to: v.terms[v.terms.length - 1].to } : v.terms.find((t) => t.id === regTerm) ?? v.terms[0];
    const rows = v.rows.filter((r) => r.iso >= term.from && r.iso <= term.to).sort((a, b) => (a.iso < b.iso ? 1 : -1));
    const counted = rows.filter((r) => r.status && statusInfo(r.status).meaning !== "informational");
    const attended = counted.filter((r) => statusInfo(r.status!).meaning === "counts_as_attended");
    const n = (s: Status) => rows.filter((r) => r.status === s).length;
    const pct = counted.length ? Math.round((attended.length / counted.length) * 100) : null;
    const come = regTerm === "year" ? Object.values(v.toCome).reduce((a, b) => a + b, 0) : v.toCome[term.id] ?? 0;
    const tile = (k: string, val: string) => `<div class="rg-t"><strong>${esc(val)}</strong><span>${esc(k)}</span></div>`;
    const body = rows.length ? rows.map((r) => `<div class="row"><span class="d">${esc(r.date)}</span>${r.status ? `<span class="chip ${statusInfo(r.status).chip}" style="flex:none">${esc(statusInfo(r.status).label)}</span>` : '<span class="chip NA" style="flex:none">Pending</span>'}<span>${esc(r.note || (r.status ? "" : "Register not confirmed yet."))}</span></div>`).join("") : `<div class="tt-empty">No lessons recorded yet for ${esc(term.label)}.</div>`;
    return `<div class="card rg-card"><div class="rg-title" style="padding:12px 16px 4px"><h2 class="pagetitle">${childLink(v.child,v.childId)}'s register</h2>${vs.some((o) => o !== v && o.childId === v.childId) ? `<div class="nc-for" style="margin-top:2px">${esc(v.lesson)}</div>` : ""}</div>
      <div class="rg-sum">${tile("Lessons", String(counted.length))}${tile("Attended", String(attended.length))}${tile("Late", String(n("late")))}${tile("Absent", String(n("absent")))}${tile("Attendance", pct === null ? "-" : pct + "%")}</div>
      <div class="note-meta rg-note" style="padding:0 16px 8px">${come ? `${come} lesson${come === 1 ? "" : "s"} still to come.` : ""}</div>
      <div class="hist" style="border-top:1px solid var(--line)">${body}</div></div>`;
  }).join("") + "</div>";
}
/** Wide-screen header context: the current lesson day. */

function parentTourSteps(): TourStep[] {
  return [
    { title: "Take a tour", body: "A quick look at what you can do here. Nothing you press on the tour sends a message or changes a record. Skip it any time and come back from your menu." },
    { target: ".ptabs", title: "Sections", body: "Home shows the week ahead. Timetable, Register and Reports show each child's lessons, attendance and reports.", tryIt: "Try it: press Timetable, then press Home to come back." },
    { target: ".absence", title: "Report an absence", body: GUEST ? "Save an absence report. The school is not notified." : "Tell us when your child cannot come to a lesson. The teacher and office see it straight away.", tryIt: "Try it: open the form, then close it without saving." },
    { target: ".hd-avatar", title: "Your menu", body: GUEST ? "Switch view or open the User guide here. Choose Take a tour to run this tour again." : "Your profile and sign out live here, and you can run this tour again from Take a tour.", tryIt: "Try it: press your name to open the menu, then press it again to close." },
    { target: stagingDirectEntry() && matchMedia("(max-width:699px)").matches ? ".hd-avatar" : "[data-act=theme]", title: "Light and dark", body: stagingDirectEntry() && matchMedia("(max-width:699px)").matches ? "The Portal follows your device. To switch between light and dark on your phone, open your account menu." : "The Portal follows your device. Use this to choose light or dark yourself.", tryIt: "Paused during the tour, like all settings. Try it once the tour ends." },
    { title: "That is the tour", body: "You can run it again any time from your menu: choose Take a tour." },
  ];
}
function beginParentTour(): void {
  if (!store.session()) return;
  startTour(parentTourSteps(), () => document.querySelector<HTMLElement>(".hd-avatar")?.focus());
  if (new URLSearchParams(location.search).has("tour")) history.replaceState(null, "", location.pathname);
}
/** /parents/?tour opens Take a tour once signed in. */
const wantTour = new URLSearchParams(location.search).has("tour");
function parentDestinations() {
  return [...[["timetable", "Timetable"], ["register", "Register"],
    ...(pReports.length ? [["reports", "Reports"]] : []),
    ...(sampleBilling && maySeeGuestInvoices() ? [["invoices", "Invoices"]] : []), ["messages", "Messages"]]
    .map(([route,label]) => ({href:joinPath(BASE,[route]),label})),
    ...(teacherContactsAvailable() ? [{href:teacherContactsHref('parent'),label:'Teachers'}] : [])];
}
function header(forceOut = false): string {
  return headerHtml({ messages: forceOut ? undefined : { unread: msgUnread(), active: tab === "messages", act: "tab" }, tour: !forceOut && !!store.session(), search: !forceOut,
    homeHref: GUEST ? "/explore/" : BASE, destinations: parentDestinations(), guide: { label: "User guide", note: "Covers the current Portal" }, logo, session: forceOut ? null : store.session(), open: menuOpen, view: menuView, demo: SHOW_SWITCH, guest: GUEST, other: { current: "parents", staffHref: GUEST ? guestRoleLinks.teacher : "/staff/", parentsHref: GUEST ? guestRoleLinks.parent : "/parents/", officeHref: GUEST ? guestRoleLinks.office : "/staff/?as=office" }, views: { current: "parent", options: store.views().map((v) => ({ role: v, label: v === "office" ? "Office" : v === "parent" ? "Parent" : "Teacher" })) } });
}
function signIn(): string {
  return `<div class="wrap"><div class="content"><div class="signin-card"><div class="card">
    <h2 class="signin-title">Parent sign in</h2><div class="signin-sub">Colourstrings Music School &middot; your child's lessons</div>
    <form id="signin">
      <input class="field" name="email" type="email" autocomplete="username" placeholder="Email address">
      <div class="pwrow"><input class="field" name="password" type="password" autocomplete="current-password" placeholder="Password"><button type="button" class="pwtoggle" data-act="togglepw" aria-label="Show password" aria-pressed="false">Show</button></div>
      <button class="bigbtn" style="width:100%;margin:2px 0 0" type="submit">Sign in</button></form>
    ${signInError ? `<div class="alertrow" style="margin:12px 0 0">${esc(signInError)}</div>` : ""}
    <div class="stay"><button type="button" class="reset" data-act="forgot">Forgot password?</button></div>
  </div></div></div></div>`;
}
function portal(v: PortalView): string {
  fixKid(v.children);
  if (kidFilter) v = { ...v, nextLessons: v.nextLessons.filter((n) => n.childId === kidFilter), upcoming: v.upcoming.filter((u) => !u.childId || u.childId === kidFilter), noteList: v.noteList.filter((n) => n.childIds.includes(kidFilter)) };
  const hist = v.history.map((h) => {
    const chip = h.status ? `<span class="chip ${statusInfo(h.status).chip}" style="flex:none">${esc(statusInfo(h.status).label)}</span>` : `<span class="chip NA" style="flex:none">Pending</span>`;
    return `<div class="row"><span class="d">${esc(h.date)}</span>${chip}<span>${esc(h.note)}</span></div>`;
  }).join("");
  const multi = v.children.length > 1;
  const noteCard = (n: ParentNote, clamp: boolean) => { const long = n.text.length > 110, open = openNotes.has(n.id);
    return `<div class="note-card"><div class="who">${esc(n.date)} &middot; ${teacherLink(n.teacher)}</div>${n.kind === "class" ? `<div class="nc-for">Class note &middot; ${esc(n.label)}</div>` : multi ? `<div class="nc-for">${childLink(n.childNames[0],n.childIds[0])}</div>` : ""}<div class="nc-text${clamp && !open ? " clamp" : ""}">${esc(n.text)}</div>${clamp && long ? `<button type="button" class="nc-more" data-act="notemore" data-id="${esc(n.id)}" aria-expanded="${open}">${open ? "Show less" : "Read more"}</button>` : ""}</div>`; };
  const latest = v.children.map((c) => v.noteList.find((n) => n.childIds.includes(c.id))).filter((n, i, a): n is ParentNote => !!n && a.findIndex((x) => x?.id === n.id) === i);
  const notesCard = latest.length ? `<div class="group-title">Latest notes</div>${latest.map((n) => noteCard(n, true)).join("")}${v.noteList.length > latest.length ? `<div style="padding:4px 16px 14px"><button type="button" class="nc-btn" data-act="allnotes">All notes (${v.noteList.length})</button></div>` : ""}` : "";
  const reps = pReports.filter((r) => !r.past).filter((r) => !kidFilter || v.children.find((c) => c.id === kidFilter)?.name === r.child);
  const reportsCard = reps.length ? `<div class="group-title">End of year reports ${reps[0].year}</div>${reps.map((r) => `<div class="rp-card"><div class="rp-for">${childLink(r.child)} &middot; ${esc(r.label)} &middot; ${teacherLink(r.teacher)}</div><div class="rp-body">${esc(r.text)}</div></div>`).join("")}` : "";
  const shownAll = v.noteList.filter((n) => !notesKid || n.childIds.includes(notesKid));
  let lastM = "";
  const allNotesPage = `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}<div class="card"><div style="padding:12px 16px 4px"><button type="button" class="nc-btn" data-act="notesback">&larr; Back to Home</button><h2 class="pagetitle" style="margin-top:10px">All notes</h2></div>
    ${multi ? `<div class="filters"><div class="seg" aria-label="Child"><button class="${notesKid ? "" : "on"}" data-act="notekid" data-id="">All</button>${v.children.map((c) => `<button class="${notesKid === c.id ? "on" : ""}" data-act="notekid" data-id="${esc(c.id)}">${esc(c.name.split(" ")[0])}</button>`).join("")}</div>${selectedChildProfile(v.children,notesKid)}</div>` : ""}
    ${shownAll.map((n) => { const m = new Date(n.iso + "T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }); const h = m !== lastM ? `<div class="nl-month">${esc(m)}</div>` : ""; lastM = m; return h + noteCard(n, false); }).join("") || '<div class="note-meta" style="padding:8px 16px 16px">No notes yet.</div>'}</div></div></div></div>`;
  const sheet = sheetOpen ? `<div class="scrim on" data-act="close"></div><div class="sheet on" role="dialog"><button type="button" class="sheetx" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>Report an absence</h3>
    ${v.children.length > 1 ? `<div class="note-meta" style="margin:0 0 6px">Who is away</div>${v.children.map((c) => `<button class="optdates${pickedKids.includes(c.id) ? " sel" : ""}" role="checkbox" aria-checked="${pickedKids.includes(c.id)}" data-act="pickkid" data-k="${esc(c.id)}"><span class="tick">${pickedKids.includes(c.id) ? "&#10003;" : ""}</span>${esc(c.name)}</button>${pickedKids.includes(c.id) ? selectedChildProfile(v.children,c.id) : ""}`).join("")}` : ""}
    <div class="note-meta" style="margin:0 0 6px">Tick every date they will miss</div>
    ${v.futureDates.filter((d) => !v.cancelledDates.some((c) => c.date === d)).map((d) => { const done = v.reportedDates.includes(d); const rep = v.reports.find((r) => r.date === d); const on = picked.includes(d); const rm = rep && removeDates.includes(d); const multiRep = !!rep && v.children.length > 1; const ticked = multiRep ? false : rep ? !rm : on; return `<button class="optdates${ticked ? " sel" : ""}" role="checkbox" aria-checked="${ticked}" ${rep ? (v.children.length > 1 ? `data-act="edit" data-id="${esc(rep.id)}"` : `data-act="unpick" data-d="${esc(d)}"`) : `data-act="pick" data-d="${esc(d)}"`}><span class="tick">${ticked || (done && !rep && !multiRep) ? "&#10003;" : ""}</span>${esc(d)}${rep ? (rm ? " (will be removed on save)" : v.children.length > 1 ? " &middot; reported" : " (reported)") : done ? " (already reported)" : ""}</button>`; }).join("")}
    <textarea id="reason" placeholder="Reason (optional)">${esc(reasonText)}</textarea>
    <button class="bigbtn" style="width:100%;margin:0" data-act="send" ${(picked.length || removeDates.length) && (v.children.length < 2 || pickedKids.length) ? "" : "disabled"}>${removeDates.length && !picked.length ? "Save changes" : GUEST ? "Save absence report" : picked.length > 1 ? `Send absence report (${picked.length} dates)` : "Send absence report"}</button></div>` : "";
  const er = editId ? v.reports.find((r) => r.id === editId) : undefined;
  const esheet = er ? `<div class="scrim on" data-act="closeedit"></div><div class="sheet on" role="dialog"><button type="button" class="sheetx" data-act="closeedit" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h3>Change absence report</h3>
    <div class="note-meta" style="margin:0 0 6px">${childLink(er.child,er.pupilId)} &middot; tick every date they will miss</div>
    ${er.moveTo.map((d) => { const on = editDates.includes(d); return `<button class="optdates${on ? " sel" : ""}" role="checkbox" aria-checked="${on}" data-act="editdate" data-d="${esc(d)}"><span class="tick">${on ? "&#10003;" : ""}</span>${esc(d)}</button>`; }).join("")}
    <textarea id="editreason" placeholder="Reason (optional)">${esc(editReason)}</textarea>
    ${editErr ? `<div class="alertrow" style="margin:0 0 8px">${esc(editErr)}</div>` : ""}
    ${confirming ? `<div class="note-meta" style="margin:4px 0 6px">Remove this absence report for ${esc(er.date)}? ${GUEST ? "The school is not notified." : "The teacher and office will no longer see it."}</div><button class="bigbtn dangerfill" style="width:100%;margin:0 0 8px" data-act="withdrawyes">Yes, remove it</button><button class="bigbtn ghostbtn" style="width:100%;margin:0" data-act="withdrawno">Keep it</button>` : `<button class="bigbtn" style="width:100%;margin:0" data-act="saveedit">${editDates.length ? "Save changes" : "Remove report"}</button>`}</div>` : "";
  if (notesPage) return allNotesPage;
  return `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}${kidBar(v.children, true)}<div class="card">
    <div style="padding:12px 16px 4px"><h2 class="pagetitle">${contactLink(v.family,store.session()?.userId)}</h2><div class="pagesub">${joinNames(v.children.map(c => childLink(c.name, c.id)))}${v.nextLessons.length === 1 ? ` &middot; ${esc(v.nextLessons[0].what)} with ${teacherLink(v.nextLessons[0].teacher)}` : ""}</div></div>
    <div class="pcols"><div class="pc-l"><div class="portal-next"><div class="label">Next lesson${v.nextLessons.length > 1 ? "s" : ""}</div>${v.nextLessons.length ? "" : '<div class="what">No more lessons this term</div>'}${v.nextLessons.map((n) => `${v.nextLessons.length > 1 ? `<div class="when" style="font-weight:700;margin-top:6px">${childLink(n.child,n.childId)}</div>` : ""}<div class="what">${esc(n.what)} &middot; ${esc(n.when)}</div><div class="when">${esc(n.where)}</div>`).join("")}
      ${v.cancelledDates.map((c) => `<div class="cxnote"><strong>${esc(c.date)}: no lesson.</strong>${c.reason ? ` ${esc(c.reason)}.` : ""}</div>`).join("")}
      <button class="absence cta-r" data-act="open"><span>${v.absenceReported ? "Report another absence" : "Report an absence"}${icon("calendar")}</span></button></div>
    ${reportsCard}${notesCard}</div><div class="pc-r"><div class="group-title">Coming up</div><div class="upc">${v.upcoming.length ? v.upcoming.map((u) => `<div class="upr k-${u.kind}"><div class="upd">${esc(u.date)}</div><div class="ups">${u.kind === "cancelled" ? "No lesson" : "Absence reported"}</div>${u.kind === "absence" || u.reason ? `<div class="upn">${u.kind === "absence" ? childLink(u.child,u.childId) + (u.reason ? " &middot; " : "") : ""}${esc(u.reason)}</div>` : ""}${u.kind === "absence" && u.id ? `<div class="upn upact">${u.changedAt ? `Updated ${esc(u.changedAt)}` : ""}<button type="button" class="nc-btn" data-act="edit" data-id="${esc(u.id)}" aria-label="Change or remove the absence report for ${esc(u.child)}">Change or remove</button></div>` : ""}</div>`).join("") : '<div class="upn" style="padding:10px 16px">No absences reported and no cancelled lessons.</div>'}</div>
    ${v.children.length > 1 ? '' : `<div class="group-title">This term</div><div class="hist" style="border-top:none">${hist}</div>`}
</div></div></div></div></div></div>${sheet}${esheet}`;
}
let renderChain: Promise<void> = Promise.resolve();
const isGuestInvoicePath = () => GUEST && /^\/explore\/parents\/invoices(?:\/|$)/.test(location.pathname);
const maySeeGuestInvoices = () => !GUEST || (choseGuestParent() && store.session()?.role === "parent" && store.session()?.userId === "parent-fixture");
async function doRender() {
  if (isGuestInvoicePath() && !maySeeGuestInvoices()) {
    root.innerHTML = `<main class="wrap"><div class="content"><h1 class="pagetitle">Choose the Parent view to see invoices</h1><a class="notebtn sec" href="/explore/">Choose a role</a></div></main>`;
    return;
  }
  await renderCore(); syncUrl();
}
function render(): Promise<void> { renderChain = renderChain.then(doRender, doRender); return renderChain; }
async function renderCore() {
  if (joinToken) {
    const info = await store.inviteInfo(joinToken);
    if (info.state === "pending") joinInfo = info;
    root.innerHTML = header(true) + joinView(joinStage === "done" && joinInfo ? joinInfo : info, joinStage, joinErr, "parents"); return;
  }
  const s = store.session();
  const rkey = s ? `${s.role}:${s.userId}` : "";
  if (rkey !== messageOwner) { financeSaved = false; resetCompose(); resetReply(); messageOwner = rkey; }
  if (rkey !== routedFor) { routedFor = rkey; if (rkey) applyUrl(); }
  if (s && profileOpen) { const pr = await store.profile(); root.innerHTML = header() + profileView(pr, { saved: pfSaved, err: pfErr, pwOk: pfPwOk, pwErr: pfPwErr, name: pfName || pr.name, phone: pfPhone || pr.phone, firstName: pfFirst ?? pr.firstName, demoNote: SHOW_SWITCH, tab: pfTab }); return; }
  if (s) children = store.familyPupilNames();
  if (s && person) { root.innerHTML = header() + familyProfile(); return; }
  if (s && teacherId) {
    pTeachers = await store.parentTeachers();
    ptc = await store.parentTeacherCard(teacherId).catch(() => null);
    root.innerHTML = header() + (ptc ? teacherCardView() : familyProfile()); return;
  }
  if (!s && GUEST) { root.innerHTML = header() + guestEntryHtml(); return; }
  if (!s) { root.innerHTML = header() + (forgot.on ? forgotView(forgot.sent, forgot.email) : signIn()); return; }
  pReports = await store.parentReports();
  pMsgs = await store.parentMessages();
  pTeachers = await store.parentTeachers();
  pRecipients = await store.parentRecipients();
  const snapMsgs = pMsgs.filter((t) => t.unread);
  for (const t of snapMsgs) newIds.add(t.id);
  if (tab !== "messages") for (const id of [...newIds]) if (!snapMsgs.some((t) => t.id === id)) newIds.delete(id);
  if (tab === "reports" && !pReports.length) tab = "home";
  const body = tab === "timetable" ? `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}${timetableView(await store.timetable())}</div></div></div>`
    : tab === "register" ? `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}${registerView(await store.register())}</div></div></div>`
    : tab === "messages" ? `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}${messagesView()}</div></div></div>`
    : tab === "invoices" && sampleBilling ? `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}${invoicesView()}</div></div></div>`
    : tab === "reports" ? `<div class="wrap"><div class="content"><div class="phone">${tabsHtml()}${reportsView((await store.timetable()).children)}</div></div></div>`
    : portal(await store.portal());
  root.innerHTML = header() + body;
  if (tab === "messages") for (const t of snapMsgs) void store.markMessagesRead(t.id);
}
root.addEventListener("change", async (e) => { const t = e.target as HTMLSelectElement; if (t.id === "regTerm") { regTerm = t.value; await render(); document.getElementById("regTerm")?.focus(); } });
root.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "pnSubj") { pnSubj = t.value; saveCompose(); }
  else if (t.id === "pnBody") { pnBody = t.value; saveCompose(); }
  else if (t.id === "msgText" && msgReply) { msgDraft = t.value; const saved = drafts.write(draftOwner(), msgKey(), { ...emptyDraft(), body: msgDraft }); msgSaved = hasDraftContent("", msgDraft) ? saved : null; showDraftStatus("msgSaved", msgSaved); }
});
root.addEventListener("change", (e) => { const t = e.target as HTMLSelectElement; if (t.id === "pnTeacher") {
  pnTeacher = t.value; saveCompose();
  const profile = root.querySelector("#pnTeacherProfile");
  if (profile) profile.innerHTML = recipientProfile(pnTeacher);
  const send = root.querySelector<HTMLButtonElement>('[data-act="pnsend"]');
  if (send) send.disabled = !pnTeacher;
} });
root.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target as HTMLFormElement);
  const fid = (e.target as HTMLElement).id;
  if (GUEST && ["signin", "joinform", "profileform", "pwform", "forgotform"].includes(fid)) return;
  if (fid === "joinform") {
    const pw = String(f.get("password")), cf = String(f.get("confirm"));
    if (pw !== cf) joinErr = "The two passwords do not match.";
    else { try { await store.acceptInvite(joinToken, pw); joinErr = ""; joinStage = "done"; } catch (x) { joinErr = (x as Error).message; } }
    await render(); return;
  }
  if (fid === "profileform") {
    pfName = String(f.get("name")); pfPhone = String(f.get("phone")); pfFirst = String(f.get("firstName") ?? ""); pfSaved = ""; pfErr = "";
    try { await store.updateProfile({ name: pfName, phone: pfPhone, firstName: pfFirst }); pfSaved = "Saved."; pfName = ""; pfPhone = ""; pfFirst = undefined; } catch (x) { pfErr = (x as Error).message; }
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
  signInError = r ? "" : "That email and password did not match the parent account.";
  await render();
  if (r && store.session() && wantTour) beginParentTour();
});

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

const readEdit = () => { const r = document.getElementById("editreason") as HTMLTextAreaElement | null; if (r) editReason = r.value; };
async function parentSearchItems(): Promise<HeaderSearchItem[]> {
  const s = store.session();
  if (!s) return [];
  const open = (change: () => void) => () => {
    if (store.session()?.userId !== s.userId) return;
    profileOpen = false; notesPage = false; person = null; teacherId = ""; sheetOpen = false; editId = null;
    change(); window.scrollTo(0, 0);
    void render().then(() => {
      const heading = root.querySelector<HTMLElement>('.pagetitle, main h1, .dash-head h2')
        ?? root.querySelector<HTMLElement>('.section-announcement');
      if (heading) { heading.tabIndex = -1; heading.focus(); }
    });
  };
  const pages: [Tab, string][] = [["home", "Home"], ["timetable", "Timetable"], ["register", "Register"]];
  if (pReports.length) pages.push(["reports", "Reports"]);
  if (sampleBilling) pages.push(["invoices", "Invoices"]);
  const openPersonFromSearch = (kind:"pupil"|"teacher", id:string) => (trigger:HTMLElement, resume:(trigger:HTMLElement)=>void) => {
    if (store.session()?.userId !== s.userId) return;
    if (kind === "pupil" && !store.familyPupilPerson(id)) return;
    if (kind === "teacher" ? teacherId === id : person?.kind === kind && person.id === id) { resume(trigger); return; }
    profileTrail.open(trigger,draftOwner(),{person,teacherId,tab,kid:kidFilter,notes:notesPage,invoice:invoiceId,sheet:sheetOpen,edit:editId},resume);
    const reason = root.querySelector<HTMLTextAreaElement>('#reason');
    if (sheetOpen && reason) reasonText = reason.value;
    readEdit();
    profileOpen = false; notesPage = false; person = kind === "pupil" ? {kind,id} : null; teacherId = kind === "teacher" ? id : ""; sheetOpen = false; editId = null; menuOpen = false;
    void render().then(() => profileTrail.heading());
  };
  const teachers = await store.parentTeachers();
  return [...pages.map(([id, label]) => ({ id, label, hint: "Page", suggest: id !== "home", open: open(() => { tab = id; invoiceId = ""; resetCompose(); }) })),
    ...store.familyPupilNames().map(({ id, name }) => ({ id: `pupil:${id}`, label: name, hint: "Pupil", openFromSearch: openPersonFromSearch("pupil",id) })),
    ...teachers.map(({ teacherId: id, name }) => ({ id: `teacher:${id}`, label: name, hint: "Teacher", openFromSearch: openPersonFromSearch("teacher",id) }))];
}
const keepSel = (el: HTMLElement): string => el.closest(".ptabs,.seg,.dates,.roletabs,.picker") ? "[data-act=\"" + el.dataset.act + "\"]" + Object.entries(el.dataset).filter(([k]) => k !== "act").map(([k, v]) => "[data-" + k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()) + "=\"" + String(v).replace(/"/g, "") + "\"]").join("") : "";
root.addEventListener("click", async (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el) return;
  const keep = keepSel(el);
  const act = el.dataset.act;
  if (el.matches('a.person-link')) {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
  }
  if (GUEST && act && ["profile", "pftab", "forgot", "signout"].includes(act)) return;
  if (act === "searchclose") return;
  if (act === "search") {
    if (menuOpen) { menuOpen = false; await render(); }
    const trigger = root.querySelector<HTMLElement>('[data-act="search"]');
    if (trigger) toggleHeaderSearch(trigger, parentSearchItems);
    return;
  }
  if (act === "profile") { menuOpen = false; profileOpen = true; teacherId = ""; person = null; pfTab = "details"; pfSaved = pfErr = pfPwOk = pfPwErr = ""; pfName = pfPhone = ""; pfFirst = undefined; window.scrollTo(0, 0); }
  else if (act === 'teacheropen' || act === 'pupilopen' || act === 'parentopen') {
    const id = el.dataset.id ?? '';
    const kind = act === 'teacheropen' ? 'teacher' : act === 'pupilopen' ? 'pupil' : 'parent';
    if (!id || (kind === 'teacher' && teacherId === id) || (person?.kind === kind && person.id === id)) return;
    const reason = root.querySelector<HTMLTextAreaElement>('#reason');
    if (sheetOpen && reason) reasonText = reason.value;
    readEdit();
    profileTrail.open(el,draftOwner(),{person,teacherId,tab,kid:kidFilter,notes:notesPage,invoice:invoiceId,sheet:sheetOpen,edit:editId});
    sheetOpen = false; editId = null;
    teacherId = kind === 'teacher' ? id : '';
    person = kind === 'teacher' ? null : {kind,id};
    menuOpen = false;
    await render(); profileTrail.heading(); return;
  }
  else if (act === 'tcback') {
    if (profileTrail.returnToSource(draftOwner())) return;
    person = null; teacherId = '';
  }
  else if (act === "ptcmsg") { const id = el.dataset.id ?? ""; teacherId = ""; tab = "messages"; resetCompose(); pnOpen = true; pnTeacher = pTeachers.some((t) => t.teacherId === id) ? id : ""; }
  else if (act === "profileback") profileOpen = false;
  else if (act === "pftab") { pfTab = el.dataset.tab === "password" ? "password" : "details"; pfSaved = pfErr = pfPwOk = pfPwErr = ""; }
  else if (act === "home") { if (GUEST) { location.assign("/explore/"); return; } tab = "home"; notesPage = false; profileOpen = false; person = null; teacherId = ""; menuOpen = false; sheetOpen = false; editId = null; window.scrollTo(0, 0); }
  else if (act === "allnotes") { notesPage = true; notesKid = ""; window.scrollTo(0, 0); }
  else if (act === "notesback") { notesPage = false; window.scrollTo(0, 0); }
  else if (act === "notekid") notesKid = el.dataset.id ?? "";
  else if (act === "kid") { kidFilter = el.dataset.id ?? ""; window.scrollTo(0, 0); }
  else if (act === "notemore") { const i = el.dataset.id ?? ""; if (openNotes.has(i)) openNotes.delete(i); else openNotes.add(i); }
  else if (act === "tab") { if (el.dataset.tab === "invoices" && (!sampleBilling || !maySeeGuestInvoices())) return; resetCompose(); invoiceId = ""; tab = el.dataset.tab as Tab; teacherId = ""; person = null; notesPage = false; menuOpen = false; window.scrollTo(0, 0); }
  else if (act === "menu") { menuOpen = !menuOpen; menuView = "main"; }
  else if (act === "menuswitch" && GUEST) menuView = "switch";
  else if (act === "menuback") menuView = "main";
  else if (act === "menuclose") menuOpen = false;
  else if (act === "tour") { menuOpen = false; void render().then(beginParentTour); }
  else if (act === "reset") { menuOpen = false; store.reset(); sheetOpen = false; editId = null; }
  else if (act === "joinsignin" || act === "joindone") leaveJoin();
  else if (act === "forgot") forgot = { on: true, sent: false, email: "" };
  else if (act === "forgotback") forgot = { on: false, sent: false, email: "" };
  else if (act === "edit") { const r = (await store.portal()).reports.find((x) => x.id === el.dataset.id); if (r) { editId = r.id; editDates = [r.date]; editOrig = r.date; editReason = r.reason; editKid = r.pupilId; editErr = ""; confirming = false; sheetOpen = false; } }
  else if (act === "closeedit") editId = null;
  else if (act === "editdate") { readEdit(); const d = el.dataset.d!; editDates = editDates.includes(d) ? editDates.filter((x) => x !== d) : [...editDates, d]; confirming = false; }
  else if (act === "withdraw") { readEdit(); confirming = true; }
  else if (act === "withdrawno") { confirming = false; editDates = [editOrig]; }
  else if (act === "withdrawyes") { try { await store.withdrawAbsence(editId!); editId = null; } catch (x) { editErr = (x as Error).message; confirming = false; } }
  else if (act === "saveedit") {
    readEdit();
    if (!editDates.length) { confirming = true; }
    else try {
      if (editDates.includes(editOrig)) await store.updateAbsence(editId!, { reason: editReason, pupilId: editKid });
      else await store.withdrawAbsence(editId!);
      const add = editDates.filter((d) => d !== editOrig);
      if (add.length) await store.reportAbsence(add, editReason, [editKid]);
      editId = null;
    } catch (x) { editErr = (x as Error).message; }
  }
  else if (act === "switchview") { const v = el.dataset.v === "office" ? "office" : el.dataset.v === "teacher" ? "teacher" : "parent"; if (v !== "parent" && store.switchView(v)) { location.href = GUEST ? guestRoleLinks.teacher : "/staff/"; return; } menuOpen = false; }
  else if (act === "invoiceopen" || act === "invoicelist") { if (!sampleBilling || !maySeeGuestInvoices() || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; e.preventDefault(); lastInvoiceRow = act === "invoiceopen" ? el.dataset.id ?? "" : invoiceId; invoiceId = act === "invoiceopen" ? lastInvoiceRow : ""; invoiceDetailsOpen = undefined; tab = "invoices"; resetCompose(); window.scrollTo(0, 0); }
  else if (act === "pnopen") { resetCompose(); pnOpen = true; const d = drafts.read(draftOwner(), pnKey()); const invoice = tab === "invoices" && invoiceId ? store.parentInvoice(invoiceId) : undefined; const keep = hasParentDraft(d.subject, d.body, !!invoice); pnSubj = keep ? d.subject : invoice ? invoiceSubject(invoice.id) : ""; pnBody = keep ? d.body : ""; pnTeacher = invoice ? "finance" : keep && pRecipients.some((t) => t.teacherId === d.recipients[0]) ? d.recipients[0] : ""; pnSaved = keep ? true : null; }
  else if (act === "pncancel") { if (pnSaved === false) pnErr = "Couldn't save this draft. Copy it before closing."; else resetCompose(); }
  else if (act === "pnsend") {
    if ((el as HTMLButtonElement).disabled) return;
    const subject = (document.getElementById("pnSubj") as HTMLInputElement).value;
    const body = (document.getElementById("pnBody") as HTMLTextAreaElement).value;
    const owner = draftOwner(), key = pnKey(), invoice = tab === "invoices" ? invoiceId : "";
    const recipient = invoice ? "finance" : (document.getElementById("pnTeacher") as HTMLSelectElement).value;
    pnSubj = subject; pnBody = body;
    (el as HTMLButtonElement).disabled = true;
    try {
      await store.parentStart(recipient, subject, body, invoice || undefined);
      drafts.write(owner, key, emptyDraft());
      if (owner === draftOwner() && key === pnKey()) { resetCompose(); if (recipient === "finance") financeSaved = GUEST; if (invoice) { tab = "messages"; invoiceId = ""; } }
    } catch (x) { if (owner === draftOwner() && key === pnKey()) pnErr = (x as Error).message; }
  }
  else if (act === "msgopen") { msgReply = el.dataset.id ?? ""; msgErr = ""; msgDraft = drafts.read(draftOwner(), msgKey()).body; msgSaved = msgDraft ? true : null; }
  else if (act === "msgcancel") { if (msgSaved === false) msgErr = "Couldn't save this draft. Copy it before closing."; else resetReply(); }
  else if (act === "msgsend") { msgDraft = (document.getElementById("msgText") as HTMLTextAreaElement).value; const owner = draftOwner(), key = msgKey(); if ((el as HTMLButtonElement).disabled) return; (el as HTMLButtonElement).disabled = true; try { await store.parentReply(msgReply, msgDraft); drafts.write(owner, key, emptyDraft()); if (owner === draftOwner() && key === msgKey()) resetReply(); } catch (x) { if (owner === draftOwner() && key === msgKey()) msgErr = (x as Error).message; } }
  else if (act === "signout") { history.replaceState(null, "", BASE); routedFor = ""; tab = "home"; menuOpen = false; profileOpen = false; store.signOut(); }
  else if (act === "open") { sheetOpen = true; picked = []; removeDates = []; reasonText = ""; { const ch = (await store.portal()).children; pickedKids = ch.length > 1 ? [] : ch.map((c) => c.id); } }
  else if (act === "close") sheetOpen = false;
  else if (act === "pick") { reasonText = (document.getElementById("reason") as HTMLTextAreaElement).value; const d = el.dataset.d!; picked = picked.includes(d) ? picked.filter((x) => x !== d) : [...picked, d]; }
  else if (act === "unpick") { reasonText = (document.getElementById("reason") as HTMLTextAreaElement).value; const d = el.dataset.d!; removeDates = removeDates.includes(d) ? removeDates.filter((x) => x !== d) : [...removeDates, d]; }
  else if (act === "pickkid") { reasonText = (document.getElementById("reason") as HTMLTextAreaElement).value; const k = el.dataset.k!; pickedKids = pickedKids.includes(k) ? pickedKids.filter((x) => x !== k) : [...pickedKids, k]; }
  else if (act === "send") {
    const reason = (document.getElementById("reason") as HTMLTextAreaElement).value;
    if (removeDates.length) { const rs = (await store.portal()).reports; for (const d of removeDates) { const r = rs.find((x) => x.date === d); if (r) await store.withdrawAbsence(r.id); } }
    await store.reportAbsence(picked, reason, pickedKids); sheetOpen = false; picked = []; removeDates = [];
  }
  await render();
  if (el.hasAttribute("data-section-choice")) { focusSectionPage(root); return; }
  if (keep) document.querySelector<HTMLElement>(keep)?.focus();
  if (act === "tab") document.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus();
  if (act === "pnopen") root.querySelector<HTMLElement>(tab === "invoices" ? "#invoice-question-title" : "#pnSubj")?.focus();
  if (act === "pncancel") root.querySelector<HTMLElement>('[data-act="pnopen"]')?.focus();
  if (act === "invoiceopen" || act === "invoicelist") {
    const row = act === "invoicelist" && Array.from(root.querySelectorAll<HTMLElement>(".invoice-row")).find(x => x.dataset.id === lastInvoiceRow);
    if (row) row.focus(); else { const h = root.querySelector<HTMLElement>(".parent-invoices h2"); if (h) { h.tabIndex = -1; h.focus(); } }
  }
  if (act === "home") document.querySelector<HTMLElement>(".hd-logo")?.focus();
});
root.addEventListener("toggle", e => { const detail = e.target; if (detail instanceof HTMLDetailsElement && detail.matches(".invoice-breakdown")) invoiceDetailsOpen = detail.open; }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuOpen) { menuOpen = false; void render(); } else if (e.key === "Escape" && (sheetOpen || editId)) { sheetOpen = false; editId = null; void render().then(() => document.querySelector<HTMLElement>(".absence")?.focus()); } });
store.subscribe(() => { if (!sheetOpen && !editId) void render(); });
window.addEventListener("popstate", () => {
  const restore = profileTrail.restore(draftOwner());
  sheetOpen = false; editId = null; menuOpen = false;
  if (restore) { const v = restore.view; person = v.person; teacherId = v.teacherId; tab = v.tab; kidFilter = v.kid; notesPage = v.notes; invoiceId = v.invoice; sheetOpen = v.sheet; editId = v.edit; }
  else routedFor = "";
  void render().then(() => restore ? restore.focus() : person || teacherId ? profileTrail.heading() : window.scrollTo(0,0));
});
// Preserve the explicit Parent selection requirement for invoice links, including ?role=parent.
const explicitParent = GUEST && guestChoice === "parent" && location.pathname === BASE;
const directParent = GUEST && stagingDirectEntry() && !isGuestInvoicePath() &&
  ['', 'register', 'timetable', 'reports', 'messages', 'teachers', 'pupils', 'carers'].includes(routeSegs(BASE, location.pathname)[0] ?? '');
if (explicitParent || directParent) {
  const role = DEMO_ACCOUNTS.find(a => a.session.role === "parent" && a.session.userId === "parent-fixture");
  if (role && (explicitParent || !store.session())) store.demoSwitch(role.email);
  if (explicitParent && store.session()?.userId === role?.session.userId) rememberGuestRole("parent");
  if (explicitParent) history.replaceState(null, "", BASE);
}
void render();
if (wantTour) void render().then(() => { if (store.session()) beginParentTour(); });
