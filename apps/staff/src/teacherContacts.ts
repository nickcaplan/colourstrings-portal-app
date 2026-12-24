import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import logoDark from '../../../packages/core/src/logo-dark.svg';
import { applyTheme, DEMO_ACCOUNTS, DemoMessageDrafts, emptyDraft, esc, focusQuiet, guestRoleLinks, hasDraftContent, MockStore, showDraftStatus, TEACHER_CONTACT_ROLES, teacherContactsHref, type TeacherContactRole } from '@cms/core';
import './teacherContacts.css';

const root = document.getElementById('app')!;
const exits: Record<TeacherContactRole, string> = {
  office: '/explore/staff/people/', teacher: guestRoleLinks.teacher, parent: guestRoleLinks.parent,
  finance: '/explore/finance/', admissions: '/explore/admissions/',
};
const rawRole = new URLSearchParams(location.search).get('from');
const role = TEACHER_CONTACT_ROLES.find(r => r === rawRole);
const store = new MockStore(role === 'parent' ? 'parents' : 'staff', false, 'cms-portal-guest-v1', true, true);
if ((role === 'office' || role === 'teacher' || role === 'parent') && !store.session()) {
  const example = DEMO_ACCOUNTS.find(a => a.session.role === role);
  if (example) store.demoSwitch(example.email);
}
const drafts = new DemoMessageDrafts(undefined, 'cms-portal-guest-v1:draft:');
const key = (id: string) => `contact:${id}`;
const draftOwner = () => role === 'finance' || role === 'admissions' ? `directory:${role}` : role && store.session()?.role === role ? `directory:${role}:${store.session()?.userId}` : '';
let composing = false;
const selectedId = () => new URLSearchParams(location.search).get('teacher') || '';
const selected = () => store.teacherContacts().find(t => t.id === selectedId());
const heading = (text: string) => `<h1 class="pagetitle" id="teacher-contact-title" tabindex="-1">${esc(text)}</h1>`;
const contactHref = (id?: string) => role ? teacherContactsHref(role, id) : '/explore/';
const back = (href: string, label: string, act = '') => `<a class="chg teacher-contact-back" href="${esc(href)}"${act ? ` data-contact-act="${act}"` : ''}><span aria-hidden="true">‹</span> ${esc(label)}</a>`;
function activateHeading() { focusQuiet(root.querySelector<HTMLElement>('#teacher-contact-title')); }
function render() {
  const t = selected();
  const canMessage = !!(role && t && store.teacherContactCanMessage(role, t.id));
  const draft = t && canMessage ? drafts.read(draftOwner(), key(t.id)) : emptyDraft();
  const threads = t && role ? store.teacherContactMessages(role, t.id) : [];
  const body = t ? `${back(contactHref(), 'Teachers', 'list')}${heading(t.name)}
    ${!composing && t.department ? `<p class="pagesub">${esc(t.department)}</p>` : ''}
    ${!composing && t.email ? `<dl class="teacher-contact-facts"><div><dt>Work email</dt><dd>${esc(t.email)}</dd></div></dl>` : ''}
    ${role && store.session()?.role !== role && role !== 'finance' && role !== 'admissions' ? `<a class="chg" href="${esc(role === 'office' ? guestRoleLinks.office : exits[role])}">Open ${role === 'office' ? 'Office' : role === 'parent' ? 'Parent' : 'Teacher'} view</a>` : ''}
    ${canMessage && !composing ? `<button type="button" class="bigbtn" data-contact-act="compose">${hasDraftContent(draft.subject, draft.body) ? 'Resume draft' : 'Message teacher'}</button>` : ''}
    ${canMessage && composing ? `<form id="teacher-contact-message" class="teacher-contact-form" novalidate autocomplete="off">
      <p><strong>To:</strong> ${esc(t.name)}</p>
      <label class="addlbl" for="teacher-contact-subject">Subject</label><input class="field" id="teacher-contact-subject" name="subject" required maxlength="120" value="${esc(draft.subject)}">
      <label class="addlbl" for="teacher-contact-body">Message</label><textarea class="field" id="teacher-contact-body" name="body" required rows="4" maxlength="5000">${esc(draft.body)}</textarea>
      <p id="teacher-contact-draft" class="draft-status" role="status"></p>
      <p id="teacher-contact-error" class="alertrow" role="alert" tabindex="-1" hidden></p>
      <div class="teacher-contact-actions"><button type="submit" class="bigbtn">Save message</button><button type="button" class="notebtn sec" data-contact-act="cancel">Close</button></div>
    </form>` : ''}
    <p id="teacher-contact-saved" class="alertrow ok" role="status" tabindex="-1" hidden>Message saved on this device. Nothing was sent.</p>
    ${threads.length ? `<section aria-labelledby="teacher-contact-history"><h2 id="teacher-contact-history">Messages</h2>${threads.slice().reverse().map(th => `<article class="teacher-contact-thread"><h3>${esc(th.subject)}</h3>${th.messages.map(m => `<div><p class="teacher-contact-meta">${m.mine ? 'You' : esc(t.name)} · ${esc(m.at)}</p><p class="msg-body">${esc(m.text)}</p></div>`).join('')}</article>`).join('')}</section>` : ''}`
    : `${back(role ? exits[role] : '/explore/', role === 'office' ? 'People and roles' : 'Back')}${heading('Teachers')}
       ${selectedId() ? '<p role="status">Teacher not found.</p>' : ''}
       ${role ? `<ul class="teacher-contact-list">${store.teacherContacts().map(x => `<li><a class="teacher-contact-link" href="${esc(contactHref(x.id))}" data-contact-act="open"><span><strong>${esc(x.name)}</strong>${x.department ? `<small>${esc(x.department)}</small>` : ''}</span><span aria-hidden="true">›</span></a></li>`).join('')}</ul>` : '<p>Choose a Portal view to open the teacher directory.</p><a class="chg" href="/explore/">Choose a view</a>'}`;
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
    composing = false;
    history.pushState(null, '', el.href);
    render();
    if (before && !selectedId()) {
      const row = Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-contact-act="open"]')).find(a => new URL(a.href).searchParams.get('teacher') === before);
      if (row) { focusQuiet(row); return; }
    }
    activateHeading();
  } else if (el.dataset.contactAct === 'compose' || el.dataset.contactAct === 'cancel') {
    composing = el.dataset.contactAct === 'compose';
    render();
    focusQuiet(root.querySelector<HTMLElement>(composing ? '#teacher-contact-subject' : '[data-contact-act="compose"]'));
  }
});
root.addEventListener('input', event => {
  const form = (event.target as HTMLElement).closest<HTMLFormElement>('#teacher-contact-message');
  const t = selected(); if (!form || !t || !role || !store.teacherContactCanMessage(role, t.id)) return;
  const data = new FormData(form);
  const subject = String(data.get('subject') || ''), body = String(data.get('body') || '');
  const saved = drafts.write(draftOwner(), key(t.id), { subject, body, recipients: [t.id], pupils: [] });
  showDraftStatus('teacher-contact-draft', hasDraftContent(subject, body) ? saved : null);
  const alert = root.querySelector<HTMLElement>('#teacher-contact-error');
  if (alert && subject.trim() && body.trim()) alert.hidden = true;
});
root.addEventListener('submit', event => {
  if (!(event.target instanceof HTMLFormElement) || event.target.id !== 'teacher-contact-message') return;
  event.preventDefault();
  const t = selected(); if (!t || !role) return;
  const data = new FormData(event.target);
  try {
    store.startTeacherContactMessage(role, t.id, String(data.get('subject') || ''), String(data.get('body') || ''));
    drafts.write(draftOwner(), key(t.id), emptyDraft());
    composing = false;
    render();
    const receipt = root.querySelector<HTMLElement>('#teacher-contact-saved')!;
    receipt.hidden = false;
    focusQuiet(receipt);
  } catch (error) {
    const alert = root.querySelector<HTMLElement>('#teacher-contact-error')!;
    alert.textContent = error instanceof Error ? error.message : 'The message was not saved.';
    alert.hidden = false;
    focusQuiet(alert);
  }
});
window.addEventListener('popstate', () => { composing = false; render(); activateHeading(); });
