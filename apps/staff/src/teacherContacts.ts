import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import logoDark from '../../../packages/core/src/logo-dark.svg';
import { applyTheme, DEMO_ACCOUNTS, DemoMessageDrafts, emptyDraft, esc, fmtDate, focusQuiet, guestRoleLinks, hasDraftContent, MockStore, showDraftStatus, TEACHER_CONTACT_ROLES, teacherContactsHref, type TeacherContactRole } from '@cms/core';
import './teacherContacts.css';

const root = document.getElementById('app')!;
const exits: Record<TeacherContactRole, string> = {
  office: '/explore/staff/people/', teacher: guestRoleLinks.teacher, parent: guestRoleLinks.parent,
  finance: '/explore/finance/', admissions: '/explore/admissions/',
};
const rawRole = new URLSearchParams(location.search).get('from');
const role = TEACHER_CONTACT_ROLES.find(r => r === rawRole);
const store = new MockStore(role === 'parent' ? 'parents' : 'staff', false, 'cms-portal-guest-v1', true, true);
// Private staff-record fields require the active Office view, entered via People and roles.
if ((role === 'teacher' || role === 'parent') && !store.session()) {
  const example = DEMO_ACCOUNTS.find(a => a.session.role === role);
  if (example) store.demoSwitch(example.email);
}
const drafts = new DemoMessageDrafts(undefined, 'cms-portal-guest-v1:draft:');
const key = (id: string) => `contact:${id}`;
// The storage owner remains compatible with existing contact drafts, but the
// active sender and recipient must match the immutable pair captured on open.
const draftOwner = (role: TeacherContactRole, sender: string) => role === 'teacher' ? `directory:teacher:${sender}` : sender;
let composing: { role: TeacherContactRole; sender: string; recipient: string } | null = null;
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
function officeDetails(t: Contact) {
  const record = role === 'office' ? store.teacherOfficeRecord(t.id) : null;
  if (!record) return '';
  const date = (iso: string) => `<time datetime="${esc(iso)}">${esc(fmtDate(iso, { year: true }))}</time>`;
  const fact = (label: string, value?: string) => `<div><dt>${esc(label)}</dt><dd>${value || 'Not recorded'}</dd></div>`;
  const text = (value?: string) => value ? esc(value) : '';
  const address = record.address ? [...record.address.lines, record.address.town, record.address.county, record.address.postcode].filter(Boolean).map(esc).join('<br>') : '';
  return `<section class="teacher-contact-section" aria-labelledby="teacher-office-record"><h2 id="teacher-office-record">Staff record</h2>
    <dl class="teacher-contact-facts teacher-contact-grid">
      ${fact('Staff status', record.active ? 'Active' : 'Inactive')}
      ${fact('Started', record.started ? date(record.started) : undefined)}
      ${fact('Usual room', text(record.room))}
      ${fact('Roles', text(record.roles.join(', ')))}
      ${fact('DBS status', text(record.dbs.status))}
      ${fact('DBS check date', record.dbs.checked ? date(record.dbs.checked) : undefined)}
    </dl></section>
    <section class="teacher-contact-section" aria-labelledby="teacher-office-contact"><h2 id="teacher-office-contact">Personal details</h2>
      <dl class="teacher-contact-facts teacher-contact-grid">
        ${fact('Date of birth', record.dob ? date(record.dob) : undefined)}
        ${fact('Mobile', text(record.mobile))}
        ${fact('Address', address)}
        ${fact('Emergency contact', record.emergency ? [record.emergency.name, record.emergency.relationship, record.emergency.phone].map(esc).join('<br>') : undefined)}
      </dl></section>
    <section class="teacher-contact-section" aria-labelledby="teacher-office-parking"><h2 id="teacher-office-parking">Parking</h2>
      <dl class="teacher-contact-facts teacher-contact-grid">${fact('Registration', text(record.car?.registration))}${fact('Make', text(record.car?.make))}${fact('Model', text(record.car?.model))}${fact('Colour', text(record.car?.colour))}</dl>
    </section>
    <section class="teacher-contact-section" aria-labelledby="teacher-office-pupils"><h2 id="teacher-office-pupils">Current pupils</h2>
      ${record.pupils.length ? `<ul>${record.pupils.map(name => `<li>${esc(name)}</li>`).join('')}</ul>` : '<p>No current pupils.</p>'}
    </section>`;
}
const back = (href: string, label: string, act = '') => `<a class="chg teacher-contact-back" href="${esc(href)}"${act ? ` data-contact-act="${act}"` : ''}><span aria-hidden="true">‹</span> ${esc(label)}</a>`;
function activateHeading() { focusQuiet(root.querySelector<HTMLElement>('#teacher-contact-title')); }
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
    ${sender && !composing ? `<button type="button" class="bigbtn" data-contact-act="compose">${hasDraftContent(draft.subject, draft.body) ? 'Resume draft' : 'Message teacher'}</button>` : ''}
    ${composing ? `<form id="teacher-contact-message" class="teacher-contact-form" novalidate autocomplete="off">
      <p><strong>To:</strong> ${esc(t.name)}</p>
      <label class="addlbl" for="teacher-contact-subject">Subject</label><input class="field" id="teacher-contact-subject" name="subject" required maxlength="120" value="${esc(draft.subject)}">
      <label class="addlbl" for="teacher-contact-body">Message</label><textarea class="field" id="teacher-contact-body" name="body" required rows="4" maxlength="5000">${esc(draft.body)}</textarea>
      <p id="teacher-contact-draft" class="draft-status" role="status"></p>
      <p id="teacher-contact-error" class="alertrow" role="alert" tabindex="-1" hidden></p>
      <div class="teacher-contact-actions"><button type="submit" class="bigbtn">Save message</button><button type="button" class="notebtn sec" data-contact-act="cancel">Close</button></div>
    </form>` : ''}
    <p id="teacher-contact-saved" class="alertrow ok" role="status" tabindex="-1" hidden>Message saved.</p>
    ${!composing ? officeDetails(t) : ''}
    ${threads.length ? `<section aria-labelledby="teacher-contact-history"><h2 id="teacher-contact-history">Messages</h2>${threads.slice().reverse().map(th => `<article class="teacher-contact-thread"><h3>${esc(th.subject)}</h3>${th.messages.map(m => `<div><p class="teacher-contact-meta">${m.mine ? 'You' : esc(t.name)} · ${esc(m.at)}</p><p class="msg-body">${esc(m.text)}</p></div>`).join('')}</article>`).join('')}</section>` : ''}`
    : `${back(role ? exits[role] : '/explore/', role === 'office' ? 'People and roles' : 'Back')}${heading('Teachers')}
       ${selectedId() ? '<p role="status">Teacher not found.</p>' : ''}
       ${role ? directory() : '<p>Choose a Portal view to open the teacher directory.</p><a class="chg" href="/explore/">Choose a view</a>'}`;
  root.innerHTML = `<header class="teacher-contact-top"><a href="/explore/" aria-label="Explore Colourstrings"><img class="contact-logo-light" src="${esc(logo)}" alt=""><img class="contact-logo-dark" src="${esc(logoDark)}" alt=""></a></header><main class="wrap"><div class="content"><section class="card teacher-contact" aria-labelledby="teacher-contact-title">${body}</section></div></main>`;
}
applyTheme();
render();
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
    const recipient = selectedId();
    const sender = role && recipient && store.teacherContactSenderId(role, recipient);
    composing = el.dataset.contactAct === 'compose' && role && sender ? { role, sender, recipient } : null;
    render();
    focusQuiet(root.querySelector<HTMLElement>(composing ? '#teacher-contact-subject' : '[data-contact-act="compose"]'));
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
  if (role === 'office' && !composing && selectedId() && (event.key === null || event.key === 'cms-portal-guest-v1-session-staff')) render();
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
window.addEventListener('popstate', () => { composing = null; render(); activateHeading(); });
