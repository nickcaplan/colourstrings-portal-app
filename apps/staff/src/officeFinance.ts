import { focusQuiet } from '@cms/core';
import { Receivables } from './receivables';
import { PaymentReminders } from './paymentReminders';
import { Deposits } from './deposits';
import { ExtrasInvoices } from './extrasInvoices';
import { StaffInvoices } from './staffInvoices';
import { BursaryReport } from './bursary';

const views = [['balances', 'Family balances'], ['exceptions', 'Payment exceptions'], ['reminders', 'Payment reminders'], ['deposits', 'Deposits'], ['extras', 'Extras invoices'], ['staff', 'Staff invoices'], ['bursary', 'Bursary report']] as const;
type View = typeof views[number][0];

/** Shared Office module. Its caller owns authenticated access and environment eligibility. */
export class OfficeFinance {
  private reminders: PaymentReminders;

  constructor(private guest = false) { this.reminders = new PaymentReminders(guest ? "cms-portal-guest-v1:reminder" : undefined); }
  private receivables = new Receivables();
  private deposits = new Deposits();
  private extras = new ExtrasInvoices();
  private staffInvoices = new StaffInvoices();
  private bursary = new BursaryReport();
  private account = '';
  private view: View = 'balances';

  setAccount(account: string) {
    if (this.account === account) return;
    this.account = account;
    this.view = 'balances';
    this.reminders.setAccount(account);
    this.receivables.setAccount(account);
    this.deposits.setAccount(account);
    this.extras.setAccount(account);
    this.staffInvoices.setAccount(account);
    this.bursary.setAccount(account);
  }

  mount(container: HTMLElement, currentAccount: () => string) {
    const allowed = () => !!this.account && currentAccount() === this.account;
    const paint = () => {
      if (!allowed()) { container.replaceChildren(); return; }
      container.innerHTML = `<main class="pr-shell"><div class="pr-head"><h1 tabindex="-1">Finance</h1>${this.guest ? '<span class="chip NA">No emails sent</span>' : '<span class="chip NA">Fictional data · no emails sent</span>'}</div><div class="pr-section-picker"><label for="pr-section">Finance section</label><select class="field" id="pr-section">${views.map(([id, label]) => `<option value="${id}"${this.view === id ? " selected" : ""}>${label}</option>`).join("")}</select></div><nav class="pr-tabs pr-finance-tabs" aria-label="Finance views">${views.map(([id, label]) => `<button class="notebtn sec" type="button" aria-pressed="${this.view === id}" data-finance-view="${id}">${label}</button>`).join('')}</nav><div class="pr-panel"></div></main>`;
      const target = container.querySelector<HTMLElement>('.pr-panel')!;
      for (const button of Array.from(container.querySelectorAll<HTMLButtonElement>('[data-finance-view]'))) button.onclick = () => {
        const next = views.find(([id]) => id === button.dataset.financeView)?.[0];
        if (!allowed() || !next) return;
        this.view = next;
        paint();
        focusQuiet(container.querySelector<HTMLElement>(`[data-finance-view="${next}"]`));
      };
      container.querySelector<HTMLSelectElement>('#pr-section')!.onchange = event => {
        const next = views.find(([id]) => id === (event.target as HTMLSelectElement).value)?.[0];
        if (!allowed() || !next) return;
        this.view = next;
        paint();
        focusQuiet(container.querySelector<HTMLElement>('#pr-section'));
      };
      if (this.view === 'reminders') this.reminders.mount(target, currentAccount);
      else if (this.view === 'deposits') this.deposits.mount(target, currentAccount);
      else if (this.view === 'extras') this.extras.mount(target, currentAccount);
      else if (this.view === 'staff') this.staffInvoices.mount(target, currentAccount);
      else if (this.view === 'bursary') this.bursary.mount(target, currentAccount);
      else this.receivables.mount(target, currentAccount, id => {
        if (!allowed()) return;
        this.reminders.selectInvoice(id);
        this.view = 'reminders';
        paint();
        focusQuiet(container.querySelector<HTMLElement>('#pr-reminder'));
      }, this.view);
    };
    paint();
  }
}
