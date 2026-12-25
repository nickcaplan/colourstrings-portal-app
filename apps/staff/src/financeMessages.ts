import { DemoMessageDrafts, draftStatusHtml, emptyDraft, esc, focusQuiet, showDraftStatus, type MockStore, type Notice } from '@cms/core';
import { closeFinanceProfile, financePersonLink, financeProfilePanel, openFinanceHouseholdProfile } from './financeProfiles';

const owner = 'finance:guest-fixture';
export class FinanceMessages {
  constructor(private store: MockStore) {}
  private drafts = new DemoMessageDrafts(undefined, 'cms-portal-guest-v1:draft:');
  private selected = '';
  private composing = false;
  private receipt = '';
  private get threads() { return this.store.financeInbox(); }
  get unread() { return this.threads.filter(t => t.unread).length; }
  get notices(): Notice[] { return this.threads.filter(t => t.unread).map(t => ({id:t.id, title:`Message from ${t.family}`, detail:t.subject, at:t.ts, kind:'new',read:false})); }
  open(id = '') { this.selected = id; this.composing = false; this.receipt = ''; if (id) this.store.financeRead(id); }
  readAll() { this.store.financeRead(); }
  mount(target: HTMLElement, onChange: () => void) {
    const paint = () => {
      const topics = this.threads;
      const current = topics.find(t => t.id === this.selected);
      const saved = current && this.drafts.read(owner, `reply:${current.id}`).body;
      target.innerHTML = `<section aria-labelledby="finance-messages-title"><h2 id="finance-messages-title" tabindex="-1">Messages</h2>
        ${this.receipt ? `<p class="invoice-local-note" role="status">${esc(this.receipt)}</p>` : ''}
        ${current ? `<div class="msg-card"><button class="notebtn sec" type="button" data-fin-msg="back">Back to messages</button><h3 id="finance-thread-title" tabindex="-1">${esc(current.subject)}</h3><p class="msg-to">${financePersonLink('family', current.familyId, current.family)}${current.invoice ? ` · Invoice ${esc(current.invoice)}` : ''}</p>
          ${current.messages.map(m => `<div class="msg-b ${m.from}"><div class="msg-w">${m.from === 'teacher' ? 'Finance' : financePersonLink('family', current.familyId, current.family)} · ${esc(m.at)}</div><div class="msg-t finance-msg-text">${esc(m.text)}</div></div>`).join('')}
          ${this.composing ? `<label class="addlbl" for="finance-reply">Reply to ${financePersonLink('family', current.familyId, current.family)}</label><textarea class="field" id="finance-reply" rows="4" maxlength="2000">${esc(saved ?? '')}</textarea>${draftStatusHtml('finance-draft-status', saved ? true : null)}<p id="finance-reply-error" role="alert" hidden></p><p class="note-meta">Saving does not send the reply.</p><div class="pbtns"><button class="bigbtn" type="button" data-fin-msg="save">Save reply</button><button class="notebtn sec" type="button" data-fin-msg="cancel">Close</button></div>` : `<button class="notebtn sec" type="button" data-fin-msg="reply">${saved ? 'Resume reply' : 'Reply'}</button>`}</div>` : topics.length ? `<ul class="pr-list finance-thread-list">${topics.map(t => `<li class="finance-thread-row"><button class="notebtn sec" type="button" data-fin-msg="open" data-id="${esc(t.id)}"><strong>${esc(t.subject)}</strong><span>${t.invoice ? `Invoice ${esc(t.invoice)}` : ''}${t.unread ? ' · New' : ''}</span></button>${financePersonLink('family', t.familyId, t.family)}</li>`).join('')}</ul>` : '<p>No messages yet.</p>'}</section>${financeProfilePanel}`;
    };
    target.oninput = e => {
      if (!(e.target instanceof HTMLTextAreaElement) || e.target.id !== 'finance-reply') return;
      const body = e.target.value;
      const saved = this.drafts.write(owner, `reply:${this.selected}`, {...emptyDraft(),body});
      showDraftStatus('finance-draft-status', body.trim() ? saved : null);
    };
    target.onclick = e => {
      if (!(e.target instanceof Element)) return;
      const back = e.target.closest<HTMLElement>('[data-role-profile-back]');
      if (back) { e.preventDefault(); closeFinanceProfile(target); return; }
      const profileLink = e.target.closest<HTMLAnchorElement>('a[data-finance-person]');
      if (profileLink) {
        const familyId = profileLink.dataset.personId;
        const threads = familyId ? this.threads.filter(thread=>thread.familyId===familyId) : [];
        if (threads.length) {
          e.preventDefault(); e.stopPropagation();
          openFinanceHouseholdProfile(target, profileLink, {
            name:threads[0].family,
            invoiceIds:[...new Set(threads.flatMap(thread=>thread.invoice?[thread.invoice]:[]))],
          });
        }
        return;
      }
      const action = (e.target as Element).closest<HTMLButtonElement>('[data-fin-msg]');
      if (!action) return;
      const kind = action.dataset.finMsg;
      if (kind === 'open') { this.open(action.dataset.id); paint(); onChange(); focusQuiet(target.querySelector<HTMLElement>('#finance-thread-title')); }
      else if (kind === 'back') { const last = this.selected; this.open(); paint(); focusQuiet(Array.from(target.querySelectorAll<HTMLElement>('[data-id]')).find(x => x.dataset.id === last)); }
      else if (kind === 'reply') { this.composing = true; paint(); focusQuiet(target.querySelector<HTMLElement>('#finance-reply')); }
      else if (kind === 'cancel') { this.composing = false; paint(); focusQuiet(target.querySelector<HTMLElement>('[data-fin-msg=reply]')); }
      else if (kind === 'save') {
        try {
          this.store.financeReply(this.selected, target.querySelector<HTMLTextAreaElement>('#finance-reply')!.value);
          this.drafts.write(owner, `reply:${this.selected}`, emptyDraft());
          this.composing = false; this.receipt = 'Reply saved. Not sent.'; paint(); onChange(); focusQuiet(target.querySelector<HTMLElement>('#finance-thread-title'));
        } catch (e) { const err = target.querySelector<HTMLElement>('#finance-reply-error')!; err.textContent = (e as Error).message; err.hidden = false; }
      }
    };
    paint();
  }
}
