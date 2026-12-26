import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import { applyTheme, choseGuestParent, DEMO_ACCOUNTS, DemoMessageDrafts, emptyDraft, esc, focusQuiet, guestRoleLinks, hasDraftContent, headerHtml, icon, personLink, installHeaderNavigation, installMenuFocus, installScrollLock, MockStore, showDraftStatus, TEACHER_CONTACT_ROLES, teacherContactsHref, directoryProfileLinkSelector, fromTeacherDirectory, restoreTeacherDirectory, toggleHeaderSearch, toggleHeaderTheme, type HeaderDestination, type HeaderSearchItem, type TeacherContactRole } from '@cms/core';
import './teacherContacts.css';
import {officeTeacherDetails} from './officeTeacherDetails';

const root = document.getElementById('app')!;
const exits: Record<TeacherContactRole, string> = {
  office: '/explore/staff/people/', teacher: guestRoleLinks.teacher, parent: guestRoleLinks.parent,
  finance: '/explore/finance/', admissions: '/explore/admissions/',
};
const rawRole = new URLSearchParams(location.search).get('from');
const role = TEACHER_CONTACT_ROLES.find(r => r === rawRole);
const store = new MockStore(role === 'parent' ? 'parents' : 'staff', false, 'cms-portal-guest-v1', true, true);
const wantsTeacherMessage = location.hash === '#message' && role === 'teacher' && store.session()?.role === 'teacher';
// Private staff-record fields require the active Office view, entered via People and roles.
if ((role === 'teacher' || role === 'parent') && !store.session()) {
  const example = DEMO_ACCOUNTS.find(a => a.session.role === role);
  if (example) store.demoSwitch(example.email);
}
let menuOpen = false, menuView: 'main' | 'switch' = 'main';
let parentReportsAvailable = false;
const account = () => {
  if (role === 'admissions') return {userId:'',name:'Admissions',role:'admissions' as const,email:''};
  if (role === 'finance') return {userId:'finance:guest-fixture',name:'Finance',role:'finance' as const,email:''};
  const session = store.session();
  return session && session.role === role ? session : null;
};
const destinations = (): HeaderDestination[] => {
  if (!role || !account()) return [];
  const entries = (base: string, sections: [string,string][]) => sections.map(([suffix,label]) => ({href:base+suffix,label}));
  const sections = role === 'teacher' ? entries('/explore/staff/', [['register','Register'],['timetable','Timetable'],['notes','Notes'],['messages','Messages']])
    : role === 'office' ? entries('/explore/staff/', [['registers','Registers'],['activity','Activity'],['people','People'],['rooms','Rooms'],['notes','Notes']])
    : role === 'parent' ? entries('/explore/parents/', [['timetable','Timetable'],['register','Register'],...(parentReportsAvailable ? [['reports','Reports'] as [string,string]] : []),...(import.meta.env.VITE_PORTAL_PUBLIC_SAMPLE_INVOICES === '1' && choseGuestParent() && account()?.userId === 'parent-fixture' ? [['invoices','Invoices'] as [string,string]] : []),['messages','Messages']])
    : role === 'finance' ? entries('/explore/finance/', [['','Finance'],['extras/','Extras invoices'],['staff/','Staff invoices'],['bursary/','Bursary report'],['exceptions/','Payment exceptions'],['reminders/','Payment reminders'],['deposits/','Deposits']])
    : entries('/explore/admissions/', [['','Admissions']]);
  return [...sections,{href:teacherContactsHref(role),label:'Teachers'}];
};
const knownTeacherAccounts = () => role === 'teacher' && account() ? store.demoAccounts().filter(a=>a.role === 'teacher') : [];
const currentHeader = () => headerHtml({ logo, homeHref:'/explore/', destinations:destinations(), session:account(), open:menuOpen, view:menuView, demo:false, guest:true, search:!!account() && role !== 'admissions', accounts:knownTeacherAccounts(), admissionsExample:role==='admissions', guideContext: role === 'admissions' ? '/explore/admissions/guide/' : composing ? '/guide/getting-started#message-a-teacher' : role ? '/guide/getting-started#find-a-teacher' : undefined, guide:{label:'User guide'} });
const updateHeader = () => { const header = root.querySelector('#teacher-contact-header'); if (header) header.innerHTML = currentHeader(); };
function closeMenu() { menuOpen = false; menuView = 'main'; updateHeader(); }
const drafts = new DemoMessageDrafts(undefined, 'cms-portal-guest-v1:draft:');
const key = (id: string) => `contact:${id}`;
// The storage owner remains compatible with existing contact drafts, but the
// active sender and recipient must match the immutable pair captured on open.
const draftOwner = (role: TeacherContactRole, sender: string) => role === 'teacher' ? `directory:teacher:${sender}` : sender;
let composing: { role: TeacherContactRole; sender: string; senderName: string; recipient: string } | null = null;
const changed = 'Your Portal view or recipient changed. Close this message and reopen it.';
const selectedId = () => new URLSearchParams(location.search).get('teacher') || '';
const selected = () => store.teacherContacts(role === 'office').find(t => t.id === selectedId());
const heading = (text: string) => `<h1 class="pagetitle" id="teacher-contact-title" tabindex="-1">${esc(text)}</h1>`;
type Contact = ReturnType<MockStore['teacherContacts']>[number];
const filterParam = 'teaches';
const teachingAreas = (contacts: Contact[]) => [...new Set(contacts.flatMap(t => t.subjects))].sort((a, b) => a.localeCompare(b, 'en-GB'));
function activeFilter(areas: string[]) {
  const value = new URLSearchParams(location.search).get(filterParam) ?? '';
  return areas.includes(value) ? value : '';
}
function contactHref(id?: string, filter?: string) {
  if (!role) return '/explore/';
  const url = new URL(teacherContactsHref(role, id), location.origin);
  filter ??= activeFilter(teachingAreas(store.teacherContacts()));
  if (filter) url.searchParams.set(filterParam, filter);
  return url.pathname + url.search;
}
function composerTeacher(id: string, name: string, view: TeacherContactRole) {
  if (view === 'teacher') return personLink('/explore/staff', {kind:'teacher', id}, name);
  // The directory card is the profile available to all four other roles.
  return `<a class="plink person-link" href="${esc(contactHref(id))}" data-contact-act="open">${esc(name)}</a>`;
}
function contactRows(contacts: Contact[], filter: string) {
  const rows = filter ? contacts.filter(t => t.subjects.includes(filter)) : contacts;
  return {
    count: rows.length,
    html: rows.map(t => `<li><a class="teacher-contact-link" href="${esc(contactHref(t.id, filter))}" data-contact-act="open"><span><strong>${esc(t.name)}</strong>${t.subjects.length ? `<small>${esc(t.subjects.join(', '))}</small>` : ''}</span><span aria-hidden="true">›</span></a></li>`).join(''),
  };
}
const resultSummary = (count: number) => count ? `${count} ${count === 1 ? 'teacher' : 'teachers'}` : 'No teachers found.';
function directory() {
  const contacts = store.teacherContacts(), areas = teachingAreas(contacts), filter = activeFilter(areas);
  const rows = contactRows(contacts, filter);
  return `<div class="teacher-contact-filter"><label for="teacher-contact-filter">Instrument or class</label><div class="teacher-contact-select"><select id="teacher-contact-filter" name="${filterParam}"><option value="">All teachers</option>${areas.map(area => `<option value="${esc(area)}"${area === filter ? ' selected' : ''}>${esc(area)}</option>`).join('')}</select></div></div>
    <p id="teacher-contact-results" class="teacher-contact-results" role="status">${resultSummary(rows.count)}</p>
    <ul class="teacher-contact-list"${rows.count ? '' : ' hidden'}>${rows.html}</ul>`;
}
const back = (href: string, label: string, act = '') => `<a class="chg teacher-contact-back" href="${esc(href)}"${act ? ` data-contact-act="${act}"` : ''}><span aria-hidden="true">‹</span> ${esc(label)}</a>`;
function activateHeading() { focusQuiet(root.querySelector<HTMLElement>('#teacher-contact-title')); }
function focusComposer() {
  focusQuiet(root.querySelector<HTMLElement>('#teacher-contact-subject'), root.querySelector<HTMLElement>('#teacher-contact-title'));
}
function showError(text: string, focus = true) {
  const alert = root.querySelector<HTMLElement>('#teacher-contact-error');
  if (!alert) return;
  if (alert.textContent !== text) alert.textContent = text;
  alert.hidden = false;
  if (focus) focusQuiet(alert);
}
function currentComposer() {
  if (!composing || composing.recipient !== selectedId() || composing.role !== new URLSearchParams(location.search).get('from')) return null;
  return store.teacherContactSenderId(composing.role, composing.recipient) === composing.sender ? composing : null;
}
function searchItems(): HeaderSearchItem[] {
  if (!role || !account()) return [];
  const profiles = store.teacherContacts(role==='office');
  return [
    ...destinations().map(dest=>({id:dest.href,label:dest.label,hint:'Page',suggest:true,open:()=>location.assign(dest.href)})),
    ...profiles.map(t=>({id:`teacher:${t.id}`,label:t.name,hint:'Teacher',open:()=>{
      composing = null; history.pushState(null,'',contactHref(t.id)); render(); activateHeading();
    }})),
    ...(role==='office'||role==='teacher' ? store.directorySearch().pupils.map(p=>({id:`pupil:${p.id}`,label:p.name,hint:'Pupil',open:()=>location.assign(`/explore/staff/pupils/${encodeURIComponent(p.id)}`)})) : []),
  ];
}
function render() {
  const t = selected();
  const sender = role && t ? store.teacherContactSenderId(role, t.id) : '';
  const display = composing ?? (role && t && sender ? { role, sender, recipient: t.id } : null);
  const draft = display ? drafts.read(draftOwner(display.role, display.sender), key(display.recipient)) : emptyDraft();
  const threads = t && role ? store.teacherContactMessages(role, t.id) : [];
  const body = t ? `${t.active ? back(contactHref(), 'Teachers', 'list') : back(exits.office,'People and roles')}${heading(t.name)}
    ${!composing && t.subjects.length ? `<p class="pagesub">${esc(t.subjects.join(', '))}</p>` : ''}
    ${!composing && t.email ? `<dl class="teacher-contact-facts teacher-contact-email"><div><dt>Email</dt><dd>${t.email.split(/(?=@)/u).map(part => `<span>${esc(part)}</span>`).join('')}</dd></div></dl>` : ''}
    ${role && store.session()?.role !== role && role !== 'finance' && role !== 'admissions' ? `<a class="chg" href="${esc(role === 'office' ? guestRoleLinks.office : exits[role])}">Open ${role === 'office' ? 'Office' : role === 'parent' ? 'Parent' : 'Teacher'} view</a>` : ''}
    ${sender && !composing ? `<button type="button" class="bigbtn teacher-contact-cta" data-contact-act="compose"><span>${hasDraftContent(draft.subject, draft.body) ? 'Resume draft' : 'Message teacher'}</span><span class="teacher-contact-cta-icon" aria-hidden="true">${icon('mail')}</span></button>` : ''}
    ${composing ? `<form id="teacher-contact-message" class="teacher-contact-form" novalidate autocomplete="off">
      <p class="teacher-contact-party"><strong>To:</strong> ${composerTeacher(t.id, t.name, composing.role)}</p>
      <p class="teacher-contact-party"><strong>From:</strong> ${composing.role === 'teacher' ? composerTeacher(composing.sender, composing.senderName, composing.role) : `<span>${esc(composing.senderName)}</span>`}</p>
      <label class="addlbl" for="teacher-contact-subject">Subject</label><input class="field" id="teacher-contact-subject" name="subject" required maxlength="120" value="${esc(draft.subject)}">
      <label class="addlbl" for="teacher-contact-body">Message</label><textarea class="field" id="teacher-contact-body" name="body" required rows="4" maxlength="5000">${esc(draft.body)}</textarea>
      <p id="teacher-contact-draft" class="draft-status" role="status"></p>
      <p id="teacher-contact-error" class="alertrow" role="alert" tabindex="-1" hidden></p>
      <div class="teacher-contact-actions"><button type="submit" class="bigbtn">Save message</button><button type="button" class="notebtn sec" data-contact-act="cancel">Close</button></div>
    </form>` : ''}
    <p id="teacher-contact-saved" class="alertrow ok" role="status" tabindex="-1" hidden>Message saved.</p>
    ${!composing ? officeTeacherDetails(role === 'office' ? store.teacherOfficeRecord(t.id) : null, p => `<a class="plink person-link" data-record-pupil href="/explore/staff/pupils/${encodeURIComponent(p.id)}">${esc(p.name)}</a>`) : ''}
    ${threads.length ? `<section aria-labelledby="teacher-contact-history"><h2 id="teacher-contact-history">Messages</h2>${threads.slice().reverse().map(th => `<article class="teacher-contact-thread"><h3>${esc(th.subject)}</h3>${th.messages.map(m => `<div><p class="teacher-contact-meta">${m.mine ? 'You' : esc(t.name)} · ${esc(m.at)}</p><p class="msg-body">${esc(m.text)}</p></div>`).join('')}</article>`).join('')}</section>` : ''}`
    : `${back(role ? exits[role] : '/explore/', role === 'office' ? 'People and roles' : 'Back')}${heading('Teachers')}
       ${selectedId() ? '<p role="status">Teacher not found.</p>' : ''}
       ${role ? directory() : '<p>Choose a Portal view to open the teacher directory.</p><a class="chg" href="/explore/">Choose a view</a>'}`;
  root.innerHTML = `<div id="teacher-contact-header">${currentHeader()}</div><main class="wrap"><div class="content"><section class="card teacher-contact" aria-labelledby="teacher-contact-title">${body}</section></div></main>`;
}
function openComposer() {
  const recipient = selectedId();
  const sender = role && recipient ? store.teacherContactSender(role, recipient) : null;
  composing = role && sender ? { role, sender: sender.id, senderName: sender.name, recipient } : null;
}
applyTheme();
installHeaderNavigation(); installMenuFocus(); installScrollLock();
if (location.hash === '#message') {
  history.replaceState(history.state, '', location.pathname + location.search);
  if (wantsTeacherMessage) openComposer();
}
render();
if (composing) focusComposer();
if (role === 'parent' && account()) void store.parentReports().then(reports=>{
  if (reports.length) { parentReportsAvailable = true; updateHeader(); }
}).catch(()=>{});
root.addEventListener('click', event=>{
  const trigger = (event.target as HTMLElement).closest<HTMLElement>('[data-act]');
  switch (trigger?.dataset.act) {
    case 'theme': toggleHeaderTheme(root); return;
    case 'menu': menuOpen = !menuOpen; menuView = 'main'; updateHeader(); return;
    case 'menuswitch': menuView = 'switch'; updateHeader(); return;
    case 'menuback': menuView = 'main'; updateHeader(); return;
    case 'menuclose': closeMenu(); return;
    case 'profile': location.assign('/explore/admissions/'); return;
    case 'search': if (trigger) toggleHeaderSearch(trigger,searchItems); return;
    case 'switchto': {
      const teacher = knownTeacherAccounts().find(a=>a.email === trigger?.dataset.email);
      if (!teacher) return;
      store.demoSwitch(teacher.email); menuOpen = false; menuView = 'main'; composing = null;
      location.assign(teacherContactsHref('teacher')); return;
    }
  }
});
document.addEventListener('keydown', event=>{ if (event.key==='Escape' && menuOpen) closeMenu(); });
root.addEventListener('click', event => {
  const el = (event.target as HTMLElement).closest<HTMLElement>('[data-contact-act]');
  if (!el || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (el instanceof HTMLAnchorElement) {
    event.preventDefault();
    const before = selectedId();
    composing = null;
    history.pushState(null, '', el.href);
    render();
    if (before && !selectedId()) {
      const row = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-contact-act="open"]')).find(a => new URL(a.href).searchParams.get('teacher') === before);
      if (row) { focusQuiet(row); return; }
    }
    activateHeading();
  } else if (el.dataset.contactAct === 'compose' || el.dataset.contactAct === 'cancel') {
    if (el.dataset.contactAct === 'compose') openComposer();
    else composing = null;
    render();
    if (composing) focusComposer();
    else focusQuiet(root.querySelector<HTMLElement>('[data-contact-act="compose"]'));
  }
});
root.addEventListener('change', event => {
  if (!(event.target instanceof HTMLSelectElement) || event.target.id !== 'teacher-contact-filter') return;
  const url = new URL(location.href);
  const contacts = store.teacherContacts(), areas = teachingAreas(contacts);
  const value = areas.includes(event.target.value) ? event.target.value : '';
  if (value) url.searchParams.set(filterParam, value); else url.searchParams.delete(filterParam);
  history.replaceState(null, '', url);
  const rows = contactRows(contacts, value);
  const list = root.querySelector<HTMLUListElement>('.teacher-contact-list')!;
  list.innerHTML = rows.html;
  list.hidden = !rows.count;
  root.querySelector('#teacher-contact-results')!.textContent = resultSummary(rows.count);
});
// Clear rendered Office-only details if another tab changes the active Staff view.
window.addEventListener('storage', event => {
  if (role && (event.key === null || event.key === `cms-portal-guest-v1-session-${role === 'parent' ? 'parents' : 'staff'}`)) {
    if (composing) updateHeader(); else render();
  }
});
root.addEventListener('input', event => {
  const form = (event.target as HTMLElement).closest<HTMLFormElement>('#teacher-contact-message');
  if (!form) return;
  const compose = currentComposer();
  if (!compose) { showError(changed, false); return; }
  const data = new FormData(form);
  const subject = String(data.get('subject') || ''), body = String(data.get('body') || '');
  const saved = drafts.write(draftOwner(compose.role, compose.sender), key(compose.recipient), { subject, body, recipients: [compose.recipient], pupils: [] });
  showDraftStatus('teacher-contact-draft', hasDraftContent(subject, body) ? saved : null);
  const alert = root.querySelector<HTMLElement>('#teacher-contact-error');
  if (alert && subject.trim() && body.trim()) alert.hidden = true;
});
root.addEventListener('submit', event => {
  if (!(event.target instanceof HTMLFormElement) || event.target.id !== 'teacher-contact-message') return;
  event.preventDefault();
  const compose = currentComposer();
  if (!compose) { showError(changed); return; }
  const data = new FormData(event.target);
  try {
    store.startTeacherContactMessage(compose.role, compose.sender, compose.recipient, String(data.get('subject') || ''), String(data.get('body') || ''));
    drafts.write(draftOwner(compose.role, compose.sender), key(compose.recipient), emptyDraft());
    composing = null;
    render();
    const receipt = root.querySelector<HTMLElement>('#teacher-contact-saved')!;
    receipt.hidden = false;
    focusQuiet(receipt);
  } catch (error) {
    showError(error instanceof Error ? error.message : 'The message was not saved.');
  }
});
window.addEventListener('popstate', () => { composing = null; menuOpen = false; menuView = 'main'; render(); activateHeading(); });

root.addEventListener('click', event => {
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>(directoryProfileLinkSelector);
  if (link && !event.defaultPrevented && !event.button && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) fromTeacherDirectory(link);
});
window.addEventListener('pageshow', () => restoreTeacherDirectory(root));
restoreTeacherDirectory(root);
