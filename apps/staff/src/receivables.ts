import { financeListRow } from './financeListDisclosure';
import { financePersonLink, financePupilNames, installFinanceSuggestionProfiles } from './financeProfiles';
import { esc, icon, installSuggest } from '@cms/core';
import { amount, bankExceptions, invoices, owed, paid, type Invoice } from './financeFixtures';

const snapshot = '2026-12-11';
const columns = ['Snapshot', 'Family', 'Invoice', 'Total (GBP)', 'Tuition (GBP)', 'Paid to date (GBP)', 'Outstanding (GBP)', 'Due now (GBP)', 'Unpaid (%)'];
const pct = (x: Invoice) => x.total ? (100 * Math.max(0, owed(x)) / x.total).toFixed(1) : '0.0';
const decimal = (pence: number) => (pence / 100).toFixed(2);
const csv = (rows: Invoice[]) => [[...columns, 'Data source'], ...rows.map(x => [snapshot, x.family, x.id, decimal(x.total), decimal(x.tuition), decimal(paid(x)), decimal(owed(x)), decimal(x.dueNow), pct(x), 'Not from school records'])].map(row => row.map(field => `"${field.replaceAll('"', '""')}"`).join(',')).join('\r\n') + '\r\n';
const summary = (entries: [string, string][]) => `<dl>${entries.map(([key, val]) => `<div><dt>${esc(key)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>`;
const choices = [['all', 'All families'], ['unpaid', 'Outstanding'], ['due', 'Due now'], ['paid', 'Paid'], ['credit', 'Credit balance']];
const exceptionChoices = [['all', 'All exceptions'], ['Unmatched', 'Unmatched'], ['Possible duplicate', 'Possible duplicate'], ['Returned', 'Returned']];
const options = (choices: string[][], selected: string) => choices.map(([key, label]) => `<option value="${esc(key)}"${key === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
const balanceContent = (invoice: Invoice, action = false): string => `<h3>${financePersonLink('family', invoice.familyId, invoice.family)}</h3><p>${financePupilNames(invoice)} · ${esc(invoice.id)}</p>${summary([['Total', amount(invoice.total)], ['Tuition', amount(invoice.tuition)], ['Paid to date', amount(paid(invoice))], [owed(invoice) < 0 ? 'Credit balance' : 'Outstanding in total', amount(Math.abs(owed(invoice)))], ['Due now', amount(invoice.dueNow)], ['Unpaid\u00a0%', `${pct(invoice)}%`]])}${action && invoice.dueNow > 0 && invoice.dueNow <= owed(invoice) ? `<button class="notebtn sec cta-r" type="button" data-ar-open="${invoice.id}"><span>Open reminder${icon("mail")}</span></button>` : ''}`;
const row = (invoice: Invoice) => `<li class="card pr-card">${balanceContent(invoice)}</li>`;

function balanceRow(invoice: Invoice): string {
  const outstanding = owed(invoice);
  const money: [string, string][] = [];
  if (outstanding < 0) money.push(['Credit balance', amount(Math.abs(outstanding))]);
  else if (invoice.dueNow > 0) {
    money.push(['Due now', amount(invoice.dueNow)]);
    if (outstanding !== invoice.dueNow) money.push(['Outstanding in total', amount(outstanding)]);
  } else if (outstanding > 0) money.push(['Outstanding in total', amount(outstanding)]);
  const note = invoice.dueNow > 0 || outstanding < 0 ? '' : outstanding === 0 ? 'Paid' : 'Nothing due now';
  return financeListRow(invoice.family, invoice.id, money, balanceContent(invoice, true), note, { title: {kind:'family',id:invoice.familyId} });
}

export class Receivables {
  private account = '';
  private query = '';
  private filter = 'all';
  private exception = 'all';
  private preview = false;

  setAccount(account: string): void {
    if (account === this.account) return;
    this.account = account; this.query = ''; this.filter = this.exception = 'all'; this.preview = false;
  }
  selectFamilyInvoice(id: string): void { this.query = id; this.filter = 'all'; this.preview = false; }
  mount(target: HTMLElement, account: () => string, openReminder: (id: string) => void, mode: 'balances' | 'exceptions'): void {
    const allowed = () => !!this.account && this.account === account();
    if (!allowed()) return;
    if (mode === 'exceptions') {
      target.innerHTML = `<section aria-labelledby="pr-ex-heading"><h2 id="pr-ex-heading">Payment exceptions</h2><p>Review only. Exceptions do not change family balances.</p><div role="group" aria-label="Show exceptions" class="pr-tabs">${exceptionChoices.map(([id, label]) => `<button type="button" class="notebtn sec" aria-pressed="${this.exception === id}" data-ex-filter="${esc(id)}">${esc(label)}</button>`).join('')}</div><div id="pr-ex-results"></div></section>`;
      const results = target.querySelector<HTMLElement>('#pr-ex-results')!;
      const paint = () => {
        const rows = bankExceptions.filter(x => this.exception === 'all' || x.type === this.exception);
        results.innerHTML = `<p role="status">${rows.length} ${rows.length === 1 ? 'exception' : 'exceptions'}</p><ul class="pr-list">${rows.map(x => financeListRow(x.type, x.id, [['Amount', amount(x.amount)]], `<h3>${x.id}</h3><span class="chip NA">${x.type}</span>${summary([['Date', x.date], ['Bank reference', x.reference], ['Amount', amount(x.amount)]])}`)).join('')}</ul>`;
      };
      const filters = Array.from(target.querySelectorAll<HTMLButtonElement>('[data-ex-filter]'));
      for (const button of filters) button.onclick = () => {
        if (!allowed()) return;
        this.exception = button.dataset.exFilter!;
        for (const item of filters) item.setAttribute('aria-pressed', String(item === button));
        paint();
      };
      paint(); return;
    }
    target.innerHTML = `<section aria-labelledby="pr-ar-heading"><h2 id="pr-ar-heading">Family balances</h2><div class="pr-filters pr-balance-filters"><label class="pr-balance-search"><span class="pr-balance-filter-label">Find family or invoice</span><span class="sg-wrap"><svg class="pr-balance-search-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="8.5" cy="8.5" r="5.25" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m12.5 12.5 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input class="field" id="pr-ar-query" type="search" placeholder="Search for family" value="${esc(this.query)}" maxlength="60" autocomplete="off"><span class="sg-box" id="pr-ar-query-box" hidden></span></span></label><label class="pr-balance-status"><span class="pr-balance-filter-label">Show</span><select class="field" id="pr-ar-filter">${options(choices, this.filter)}</select></label><button class="dd-trigger pr-balance-totals-trigger" type="button" id="pr-ar-totals-trigger" aria-expanded="false" aria-controls="pr-ar-totals" hidden><span>Totals</span></button></div><div id="pr-ar-totals" class="pr-totals pr-balance-totals" data-collapsed hidden></div><div id="pr-ar-results"></div></section>`;
    const results = target.querySelector<HTMLElement>('#pr-ar-results')!;
    const totalsButton = target.querySelector<HTMLButtonElement>('#pr-ar-totals-trigger')!;
    const totalsPanel = target.querySelector<HTMLElement>('#pr-ar-totals')!;
    totalsButton.addEventListener('click', () => {
      if (!allowed()) return;
      const open = totalsButton.getAttribute('aria-expanded') !== 'true';
      totalsButton.setAttribute('aria-expanded', String(open));
      totalsPanel.toggleAttribute('data-collapsed', !open);
    });
    const visible = () => {
      const q = this.query.trim().toLowerCase();
      return invoices.filter(x => `${x.family} ${x.pupils} ${x.id}`.toLowerCase().includes(q) && (this.filter === 'all' || this.filter === 'unpaid' && owed(x) > 0 || this.filter === 'due' && x.dueNow > 0 || this.filter === 'paid' && owed(x) === 0 || this.filter === 'credit' && owed(x) < 0));
    };
    const paint = () => {
      const rows = visible();
      const total = (fn: (x: Invoice) => number) => amount(rows.reduce((sum, x) => sum + fn(x), 0));
      totalsButton.hidden = totalsPanel.hidden = rows.length === 0;
      totalsPanel.innerHTML = rows.length ? summary([['Total', total(x=>x.total)], ['Paid to date', total(paid)], ['Outstanding in total', total(x => Math.max(0, owed(x)))], ['Credit balances', total(x => Math.max(0, -owed(x)))], ['Due now', total(x=>x.dueNow)]]) : '';
      results.innerHTML = rows.length ? `<p role="status">${rows.length} ${rows.length === 1 ? 'invoice matches' : 'invoices match'}</p><ul class="pr-list">${rows.map(balanceRow).join('')}</ul><div class="pr-actions"><button class="bigbtn cta-r" type="button" id="pr-ar-preview" aria-expanded="${this.preview}" aria-controls="pr-ar-export"><span>Preview CSV${icon("table")}</span></button></div><section class="card pr-card" id="pr-ar-export" aria-labelledby="pr-csv-heading"${this.preview ? '' : ' hidden'}>${this.preview ? `<h3 tabindex="-1" id="pr-csv-heading">CSV preview</h3><p>${rows.length} ${rows.length === 1 ? 'row' : 'rows'} · 11 December 2026 · GBP</p><ul class="pr-list">${rows.map(x=>row(x)).join('')}</ul><div class="pr-actions"><a class="notebtn sec" download="colourstrings-receivables.csv" href="data:text/csv;charset=utf-8,${encodeURIComponent(csv(rows))}">Download CSV</a><button class="notebtn sec" type="button" id="pr-ar-close">Close preview</button></div>` : ''}</section>` : '<p role="status">No invoices match.</p>';
    };
    const queryInput = target.querySelector<HTMLInputElement>('#pr-ar-query')!;
    queryInput.addEventListener('input', e => { if (allowed()) { this.query = (e.currentTarget as HTMLInputElement).value; this.preview = false; paint(); } });
    const suggestions = target.querySelector<HTMLElement>('#pr-ar-query-box')!;
    installSuggest(queryInput, suggestions,
      () => invoices.map(x => ({ id: x.id, label: x.family, hint: `${x.pupils} · ${x.id}` })),
      item => { if (allowed()) { this.query = item.id; queryInput.value = item.id; this.preview = false; paint(); } }, {boundedOverlay: true});
    installFinanceSuggestionProfiles(suggestions);
    target.querySelector<HTMLSelectElement>('#pr-ar-filter')!.addEventListener('change', e => { if (allowed()) { this.filter = (e.currentTarget as HTMLSelectElement).value; this.preview = false; paint(); } });
    results.addEventListener('click', e => {
      if (!allowed() || !(e.target instanceof HTMLElement)) return;
      const button = e.target.closest('button');
      if (button?.id === 'pr-ar-preview' && visible().length) { this.preview = true; paint(); results.querySelector<HTMLElement>('#pr-csv-heading')?.focus(); }
      else if (button?.id === 'pr-ar-close') { this.preview = false; paint(); results.querySelector<HTMLElement>('#pr-ar-preview')?.focus(); }
      else if (button?.dataset.arOpen && visible().some(x=>x.id===button.dataset.arOpen && x.dueNow>0 && x.dueNow<=owed(x))) openReminder(button.dataset.arOpen);
    });
    paint();
  }
}
