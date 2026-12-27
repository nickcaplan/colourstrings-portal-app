import { financePersonLink, financePupilNames, installFinanceSuggestionProfiles } from './financeProfiles';
import { stagingDirectEntry } from '@cms/core';
import { invoices as data, type Invoice, amount, paid, owed, invoiceLedger } from './financeFixtures';
import { tourReadOnly, draftStatusHtml, esc, focusQuiet, icon, installSuggest, showDraftStatus, sampleInvoicePdf } from '@cms/core';
import './paymentReminders.css';


const filename = (invoice: Invoice) => `${invoice.id}-invoice.pdf`;
const check = (on: boolean) => on ? ' checked' : '';
const disable = (on: boolean) => on ? ' disabled' : '';
function pdf(invoice: Invoice): string {
  const [lead, next] = invoice.pupils.split(' and '), half = next ? Math.round(invoice.tuition / 2) : invoice.tuition;
  const lines = [{ student: lead, item: 'Package - Tuition', pence: half }, ...(next ? [{ student: next, item: 'Package - Tuition', pence: invoice.tuition - half }] : [])];
  if (invoice.total > invoice.tuition) lines.push({ student: lead, item: 'Extra - Lesson resources', pence: invoice.total - invoice.tuition });
  const adjustments = invoice.id === 'EX-104' ? [{ student: lead, item: 'Bursary', pence: -5400 }] : [];
  if (adjustments.length) lines[0].pence -= adjustments[0].pence;
  const ledger = invoiceLedger(invoice.id);
  const schedule = ledger.length ? ledger.map(row => `${row.date}: ${amount(row.pence)} (${row.state})`) : invoice.id === 'EX-104' ? ['Six instalments. See Family balances for the amount due now.'] : ['Payment timing is shown separately in Family balances.'];
  return sampleInvoicePdf({ id: invoice.id, issued: '07-Sep-2026', recipient: invoice.family, lines, adjustments, schedule });
}

interface Draft { subject: string; body: string; contacts: string[]; attach: boolean; saved: boolean | null }
interface Simulation { invoice: string; subject: string; contacts: Invoice['contacts']; attachment: string | null }

/** A Portal-only mock flow. No mail client, finance adapter or write to the school's data. */
export class PaymentReminders {
  constructor(private prefix = "cms:example-reminder:v1") {}
  private key(invoice: Invoice) { return `${this.prefix}:${encodeURIComponent(this.account)}:${invoice.id}`; }
  private account = '';
  private invoiceId = data[0].id;
  private drafts = new Map<string, Draft>();
  private announced = false;
  private saveError = false;

  setAccount(officeAccount: string): void {
    if (officeAccount === this.account) return;
    this.account = officeAccount;
    this.invoiceId = data[0].id;
    this.drafts.clear();
    this.announced = false;
    this.saveError = false;
  }
  selectInvoice(id: string): void {
    if (this.account && data.some(x => x.id === id)) { this.invoiceId = id; this.announced = false; this.saveError = false; }
  }
  private get invoice(): Invoice { return data.find(x => x.id === this.invoiceId) ?? data[0]; }
  private get canPrepare(): boolean { return !!this.account && this.invoice.dueNow > 0 && this.invoice.dueNow <= owed(this.invoice); }
  private receipt(invoice: Invoice): Simulation | undefined {
    if (!this.account) return undefined;
    try {
      const record = JSON.parse(localStorage.getItem(this.key(invoice)) ?? 'null');
      if (record?.state !== 'simulated' || typeof record.subject !== 'string' || !Array.isArray(record.contacts) || typeof record.attach !== 'boolean') return undefined;
      const contacts = invoice.contacts.filter(c => record.contacts.includes(c.id));
      if (!contacts.length || !record.subject.trim()) return undefined;
      return { invoice: invoice.id, subject: record.subject.slice(0, 120), contacts, attachment: record.attach ? filename(invoice) : null };
    } catch { return undefined; }
  }
  private get draft(): Draft | undefined {
    if (!this.canPrepare || this.receipt(this.invoice)) return undefined;
    const invoice = this.invoice;
    const cached = this.drafts.get(invoice.id);
    if (cached) return cached;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.key(invoice)) ?? 'null');
      if (!saved || typeof saved !== 'object' || !('subject' in saved) || typeof saved.subject !== 'string' || !('body' in saved) || typeof saved.body !== 'string' || !('contacts' in saved) || !Array.isArray(saved.contacts) || !('attach' in saved) || typeof saved.attach !== 'boolean') return undefined;
      const contacts = saved.contacts;
      const draft = { subject: saved.subject.slice(0, 120), body: saved.body.slice(0, 2000), contacts: invoice.contacts.filter(c => contacts.includes(c.id)).map(c => c.id), attach: saved.attach, saved: true };
      this.drafts.set(invoice.id, draft);
      return draft;
    } catch { return undefined; }
  }
  private save(draft: Draft): void {
    if (tourReadOnly()) return;
    const { subject, body, contacts, attach } = draft;
    try { localStorage.setItem(this.key(this.invoice), JSON.stringify({ subject, body, contacts, attach })); draft.saved = true; }
    catch { draft.saved = false; }
  }
  private get canSimulate(): boolean {
    const draft = this.draft;
    return this.canPrepare && !!draft?.subject.trim() && !!draft.body.trim() && this.invoice.contacts.some(c => draft.contacts.includes(c.id)) && !this.receipt(this.invoice);
  }
  private validation(draft: Draft): string {
    return !draft.contacts.length ? 'Choose at least one recipient.' : !draft.subject.trim() ? 'Add a subject.' : !draft.body.trim() ? 'Write the reminder message.' : '';
  }
  private view(): string {
    const invoice = this.invoice, draft = this.draft, simulated = data.flatMap(i => this.receipt(i) ?? []);
    const finished = !!this.receipt(invoice);
    const ledger = invoiceLedger(invoice.id);
    return `<div class="pr-layout"><section class="card pr-card" aria-labelledby="pr-account"><h2 id="pr-account">Family account</h2>
      <label for="pr-family">Find family or invoice</label><div class="sg-wrap"><input class="field" id="pr-family" type="search" placeholder="Search for family" maxlength="80" autocomplete="off"><div class="sg-box" id="pr-family-options" hidden></div></div><p class="pr-date" id="pr-family-match" role="status"></p><p><strong>${financePersonLink('family', invoice.familyId, invoice.family)}</strong></p>
      <dl><div><dt>Pupils</dt><dd>${financePupilNames(invoice)}</dd></div>${[['Invoice', invoice.id], ['Total', amount(invoice.total)], ['Paid to date', amount(paid(invoice))], [owed(invoice) < 0 ? 'Credit balance' : 'Outstanding in total', amount(Math.abs(owed(invoice)))], ['Due now', amount(invoice.dueNow)]].map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
      <div class="pr-actions"><a class="notebtn sec"${stagingDirectEntry() ? ' data-finance-pdf' : ''} download="${filename(invoice)}" href="${pdf(invoice)}">${stagingDirectEntry() ? 'Preview invoice PDF' : 'Invoice PDF'} ${esc(invoice.id)}</a>${this.canPrepare && !draft && !finished ? `<button class="bigbtn cta-r" type="button" data-reminder="prepare"><span>Prepare reminder${icon("mail")}</span></button>` : ''}</div>${ledger.length ? `<details class="pr-ledger"><summary>Instalments and matched payments</summary><ul>${ledger.map(row => `<li><div><strong>${esc(row.date)}</strong><span>${amount(row.pence)} · ${esc(row.state)}</span></div>${row.matched ? `<span class="pr-date">Bank match: ${esc(row.matched)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}</section>
      <section class="card pr-card" aria-labelledby="pr-reminder"><h2 id="pr-reminder" tabindex="-1">Reminder</h2>
      <p class="pr-invoice-context"><strong>${financePersonLink('family', invoice.familyId, invoice.family)}</strong> <span>${esc(invoice.id)} · ${amount(invoice.dueNow)} due now</span></p>
      ${draft && !finished ? `<fieldset><legend>To</legend>${invoice.contacts.map(c => `<div class="pr-choice"><label class="pr-recipient-toggle"><input type="checkbox" aria-label="${esc(c.name)}" name="pr-contact" value="${esc(c.id)}"${check(draft.contacts.includes(c.id))}></label> ${financePersonLink('parent',c.id,c.name)}</div>`).join('')}</fieldset>
      <label for="pr-subject">Subject</label><textarea class="field" id="pr-subject" rows="1" maxlength="120">${esc(draft.subject)}</textarea>
      <label for="pr-message">Message</label><textarea class="field" id="pr-message" rows="5" maxlength="2000">${esc(draft.body)}</textarea>
      <label class="pr-choice"><input type="checkbox" id="pr-attach"${check(draft.attach)}> <span>Attach invoice <span class="pr-ref">${invoice.id}</span></span></label>
      ${draftStatusHtml('pr-saved', draft.saved)}<p id="pr-action-hint" role="status">${esc(this.validation(draft))}</p><button class="bigbtn" aria-describedby="pr-action-hint" type="button" data-reminder="simulate"${disable(!this.canSimulate)}>Save reminder</button>` : this.announced && finished ? '' : `<p>${finished ? 'Reminder saved. Not sent.' : owed(invoice) < 0 ? 'This family has a credit balance. No reminder is needed.' : owed(invoice) === 0 ? 'This invoice is paid.' : !this.canPrepare ? 'There is no amount due now.' : 'No reminder prepared.'}</p>`}
      ${this.saveError ? '<p class="alertrow" role="alert">Could not save the reminder. Your draft is still open.</p>' : ''}
      <p class="pr-result" role="status"${this.announced ? '' : ' hidden'}>${this.announced ? 'Reminder saved. Not sent.' : ''}</p>
      ${simulated.length ? `<div class="pr-history"><h3 id="pr-confirm" tabindex="-1">Reminder history</h3><ul>${simulated.map(s => `<li><strong>${esc(s.subject)}</strong><span>${esc(s.invoice)} · To: ${s.contacts.map(c => financePersonLink('parent', c.id, c.name)).join(', ')}</span><span>${esc(s.attachment ?? 'No attachment')}</span></li>`).join('')}</ul></div>` : ''}</section></div>`;
  }
  mount(target: HTMLElement, officeAccount: () => string): void {
    const allowed = () => !!this.account && this.account === officeAccount();
    if (!allowed()) return;
    const paint = () => {
      target.innerHTML = this.view();
      const input = target.querySelector<HTMLInputElement>('#pr-family')!;
      const list = target.querySelector<HTMLElement>('#pr-family-options')!;
      const status = target.querySelector<HTMLElement>('#pr-family-match')!;
      installSuggest(input, list, () => data.map(x => ({ id: x.id, label: x.family, hint: `${x.pupils} · ${x.id}` })), item => {
        if (!allowed()) return;
        this.selectInvoice(item.id);
        paint();
        focusQuiet(target.querySelector<HTMLElement>('#pr-reminder'));
      }, {boundedOverlay: true, onMatch: count => { status.textContent = input.value.trim() && !count ? 'No matching families or invoices.' : ''; }});
      installFinanceSuggestionProfiles(list);
    };
    paint();
    target.addEventListener('input', e => {
      if (tourReadOnly() || !allowed()) return;
      const node = e.target, draft = this.draft;
      if (!draft || this.receipt(this.invoice)) return;
      if (node instanceof HTMLTextAreaElement && node.id === 'pr-subject') draft.subject = node.value.slice(0, 120);
      else if (node instanceof HTMLTextAreaElement && node.id === 'pr-message') draft.body = node.value.slice(0, 2000);
      else if (node instanceof HTMLInputElement && node.id === 'pr-attach') draft.attach = node.checked;
      else if (node instanceof HTMLInputElement && node.name === 'pr-contact' && this.invoice.contacts.some(c => c.id === node.value)) draft.contacts = [...new Set([...draft.contacts.filter(id => id !== node.value), ...(node.checked ? [node.value] : [])])];
      else return;
      this.save(draft);
      showDraftStatus('pr-saved', draft.saved);
      const btn = target.querySelector<HTMLButtonElement>('[data-reminder=simulate]'); if (btn) btn.disabled = !this.canSimulate; const hint = target.querySelector<HTMLElement>('#pr-action-hint'); const reason = this.validation(draft); if (hint && hint.textContent !== reason) hint.textContent = reason;
    });
    target.addEventListener('click', e => {
      if (tourReadOnly() || !allowed() || !(e.target instanceof HTMLElement)) return;
      const act = e.target.closest<HTMLElement>('[data-reminder]')?.dataset.reminder, invoice = this.invoice;
      if (act === 'prepare' && this.canPrepare && !this.draft && !this.receipt(invoice)) {
        const draft = { subject: `Payment reminder: ${invoice.id}`, body: `Hello,\n\nA reminder that ${amount(invoice.dueNow)} is due on invoice ${invoice.id} for ${invoice.pupils}. If you have already paid, thank you.\n\nColourstrings Finance`, contacts: [], attach: true, saved: null };
        this.drafts.set(invoice.id, draft); this.save(draft); this.announced = false; this.saveError = false; paint();
        target.querySelector<HTMLElement>('#pr-reminder')?.focus();
      } else if (act === 'simulate') {
        if (this.receipt(invoice)) { paint(); return; }
        if (!this.canSimulate) return;
        const draft = this.draft!;
        try {
          // Replace the draft in one write; a failed write leaves it untouched.
          localStorage.setItem(this.key(invoice), JSON.stringify({ state: 'simulated', subject: draft.subject.trim(), contacts: draft.contacts, attach: draft.attach }));
        } catch {
          this.announced = false; this.saveError = true; paint();
          target.querySelector<HTMLElement>('[data-reminder="simulate"]')?.focus();
          return;
        }
        this.drafts.delete(invoice.id);
        this.saveError = false; this.announced = true; paint(); target.querySelector<HTMLElement>('#pr-confirm')?.focus();
      }
    });
  }
}
