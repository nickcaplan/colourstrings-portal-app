import { financeListRow } from './financeListDisclosure';
import { esc } from '@cms/core';
import { financePersonLink } from './financeProfiles';
import { amount, depositOutstanding, depositTransactions, deposits } from './financeFixtures';

const summary = (entries: [string, string, boolean?][]) => `<dl>${entries.map(([key, val, markup]) => `<div><dt>${esc(key)}</dt><dd>${markup ? val : esc(val)}</dd></div>`).join('')}</dl>`;

/** Read-only deposit overview and transactions. No refund or adjustment actions. */
export class Deposits {
  private account = '';
  private refundsOnly = false;

  setAccount(account: string): void {
    if (account === this.account) return;
    this.account = account; this.refundsOnly = false;
  }
  mount(target: HTMLElement, account: () => string): void {
    const allowed = () => !!this.account && this.account === account();
    if (!allowed()) return;
    target.innerHTML = `<section aria-labelledby="pr-dep-heading"><h2 id="pr-dep-heading">Deposits</h2><p>Review only. Held funds and refunds are decided outside this view.</p><div id="pr-dep-rows"></div><h3 class="pr-sub">Deposit transactions</h3><div role="group" aria-label="Show transactions" class="pr-tabs"><button type="button" class="notebtn sec" aria-pressed="${!this.refundsOnly}" data-dep-filter="all">All</button><button type="button" class="notebtn sec" aria-pressed="${this.refundsOnly}" data-dep-filter="refunds">Refunds only</button></div><div id="pr-dep-tx"></div></section>`;
    const rows = target.querySelector<HTMLElement>('#pr-dep-rows')!;
    const tx = target.querySelector<HTMLElement>('#pr-dep-tx')!;
    rows.innerHTML = `<ul class="pr-list">${deposits.map(d => {
      const outstanding = depositOutstanding(d);
      const money: [string, string][] = [];
      if (outstanding || !d.held) money.push(['Outstanding', amount(outstanding)]);
      if (d.held) money.push(['Held', amount(d.held)]);
      return financeListRow(d.pupil, d.family, money, `<h3>${financePersonLink('student', d.pupilId, d.pupil)}</h3><p>${financePersonLink('family', d.familyId, d.family)}</p>${summary([['Deposit total', amount(d.total)], ['Invoiced', amount(d.invoiced)], ['Bursary', amount(d.bursary)], ['Held', amount(d.held)], ['Outstanding', amount(depositOutstanding(d))]])}`, '', { title: {kind:'student',id:d.pupilId}, reference: {kind:'family',id:d.familyId} });
    }).join('')}</ul>`;
    const paintTx = () => {
      const list = depositTransactions.filter(t => !this.refundsOnly || t.refund);
      tx.innerHTML = `<p role="status">${list.length} ${list.length === 1 ? 'transaction' : 'transactions'}</p><ul class="pr-list">${list.map(t => `<li class="card pr-card"><h3>${t.id}</h3>${t.refund ? '<span class="chip NA">Refund</span>' : ''}${summary([['Date', t.date], ['Pupil', financePersonLink('student', t.pupilId, t.pupil), true], ['Detail', t.detail], ['Amount', amount(t.amount)]])}</li>`).join('')}</ul>`;
    };
    for (const button of Array.from(target.querySelectorAll<HTMLButtonElement>('[data-dep-filter]'))) button.onclick = () => {
      if (!allowed()) return;
      this.refundsOnly = button.dataset.depFilter === 'refunds';
      for (const item of Array.from(target.querySelectorAll<HTMLButtonElement>('[data-dep-filter]'))) item.setAttribute('aria-pressed', String(item === button));
      paintTx();
    };
    paintTx();
  }
}
