import { financeListRow } from './financeListDisclosure';
import { stagingDirectEntry } from '@cms/core';
import { esc, sampleInvoicePdf } from '@cms/core';
import { financePersonLink } from './financeProfiles';
import { amount, extrasItems } from './financeFixtures';

const summary = (entries: [string, string, boolean?][]) => `<dl>${entries.map(([key, val, markup]) => `<div><dt>${esc(key)}</dt><dd>${markup ? val : esc(val)}</dd></div>`).join('')}</dl>`;

function extrasPdf(item: typeof extrasItems[number]): string {
  return sampleInvoicePdf({ id: item.id, issued: '11-Dec-2026', recipient: item.family, lines: [{ student: item.pupil, item: `Extra - ${item.item}`, pence: item.amount }] });
}

/** Read-only extras invoice items marked for upcoming invoices, with an example PDF per item. */
export class ExtrasInvoices {
  private account = '';

  setAccount(account: string): void {
    if (account === this.account) return;
    this.account = account;
  }
  mount(target: HTMLElement, account: () => string): void {
    const allowed = () => !!this.account && this.account === account();
    if (!allowed()) return;
    target.innerHTML = `<section aria-labelledby="pr-extras-heading"><h2 id="pr-extras-heading">Extras invoices</h2><p>Items marked to be added to invoices. Adding or changing items is not part of this view.</p><ul class="pr-list">${extrasItems.map(x => financeListRow(x.id, x.status, [['Extra amount', amount(x.amount)]], `<h3>${x.id}</h3><span class="chip NA">${esc(x.status)}</span>${summary([['Family', financePersonLink('family', x.familyId, x.family), true], ['Pupil', financePersonLink('student', x.pupilId, x.pupil), true], ['Item', x.item], ['Amount', amount(x.amount)]])}<div class="pr-actions"><a class="notebtn sec"${stagingDirectEntry() ? ' data-finance-pdf' : ''} download="${x.id}-extras.pdf" href="${extrasPdf(x)}">${stagingDirectEntry() ? 'Preview invoice PDF' : 'Invoice PDF'} ${esc(x.id)}</a></div>`)).join('')}</ul></section>`;
  }
}
