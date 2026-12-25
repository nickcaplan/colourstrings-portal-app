import { focusQuiet, type HeaderSearchItem } from '@cms/core';
import { Receivables } from './receivables';
import { PaymentReminders } from './paymentReminders';
import { Deposits } from './deposits';
import { ExtrasInvoices } from './extrasInvoices';
import { StaffInvoices } from './staffInvoices';
import { invoices, staffNames } from './financeFixtures';
import { BursaryReport } from './bursary';
import { closeFinanceProfile, financeProfilePanel, openFinanceProfile, type FinancePersonKind } from './financeProfiles';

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

  showView(view: string) {
    if (views.some(([id]) => id === view)) this.view = view as View;
  }
  searchItems(open: (view: View, invoice?: string) => void, openPerson: (kind: FinancePersonKind, name: string) => void): HeaderSearchItem[] {
    const people: { kind: FinancePersonKind; name: string }[] = [
      ...[...new Set(invoices.map(invoice => invoice.family))].map(name => ({ kind: 'family' as const, name })),
      ...[...new Set(invoices.flatMap(invoice => invoice.pupils.split(' and ')))].map(name => ({ kind: 'student' as const, name })),
      ...[...new Set(invoices.flatMap(invoice => invoice.contacts.map(contact => contact.name)))].map(name => ({ kind: 'parent' as const, name })),
      ...[...new Set(staffNames)].map(name => ({ kind: 'teacher' as const, name })),
    ];
    return [
      ...views.map(([id,label], index) => ({id: 'finance-' + id, label, suggest: index < 4, open: () => open(id)})),
      ...invoices.map(i => ({id: 'invoice-' + i.id, label: i.family, hint: `${i.pupils} · ${i.id}`, open: () => open('balances', i.id)})),
      ...people.map(person => ({ id: `finance-profile-${person.kind}-${encodeURIComponent(person.name)}`, label: person.name, hint: `${person.kind} profile`, open: () => openPerson(person.kind, person.name) })),
    ];
  }
  mount(container: HTMLElement, currentAccount: () => string, stagingLayout = false, navigate?: (view: View) => void) {
    const allowed = () => !!this.account && currentAccount() === this.account;
    const paint = () => {
      if (!allowed()) { container.replaceChildren(); return; }
      container.innerHTML = `<main class="pr-shell"><div class="pr-head"><h1 tabindex="-1">Finance</h1>${this.guest ? '<span class="chip NA">No emails sent</span>' : '<span class="chip NA">No emails sent</span>'}</div><div class="pr-section-picker"><select class="field" id="pr-section" aria-label="Finance section">${views.map(([id, label]) => `<option value="${id}"${this.view === id ? " selected" : ""}>${label}</option>`).join("")}</select></div><nav class="pr-tabs pr-finance-tabs" aria-label="Finance views">${views.map(([id, label]) => `<button class="notebtn sec" type="button" aria-pressed="${this.view === id}" data-finance-view="${id}">${label}</button>`).join('')}</nav><div class="pr-panel"></div></main>`;
      if (stagingLayout) {
        const main = container.querySelector('main')!;
        main.querySelector('.pr-section-picker')!.remove();
        main.querySelector('.pr-finance-tabs')!.remove();
      }
      const target = container.querySelector<HTMLElement>('.pr-panel')!;
      for (const button of Array.from(container.querySelectorAll<HTMLButtonElement>('[data-finance-view]'))) button.onclick = () => {
        const next = views.find(([id]) => id === button.dataset.financeView)?.[0];
        if (!allowed() || !next) return;
        this.view = next;
        paint();
        navigate?.(next);
        focusQuiet(container.querySelector<HTMLElement>(`[data-finance-view="${next}"]`));
      };
      const select = container.querySelector<HTMLSelectElement>('#pr-section');
      if (select) select.onchange = event => {
        const next = views.find(([id]) => id === (event.target as HTMLSelectElement).value)?.[0];
        if (!allowed() || !next) return;
        this.view = next;
        paint();
        navigate?.(next);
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
        navigate?.('reminders');
        focusQuiet(container.querySelector<HTMLElement>('#pr-reminder'));
      }, this.view);
      container.querySelector('main')?.insertAdjacentHTML('beforeend', financeProfilePanel);
    };
    container.addEventListener('click', event => {
      if (event.defaultPrevented || !allowed() || !(event.target instanceof Element)) return;
      const back = event.target.closest<HTMLElement>('[data-role-profile-back]');
      if (back) { event.preventDefault(); closeFinanceProfile(container); return; }
      const link = event.target.closest<HTMLAnchorElement>('a[data-finance-person]');
      if (!link) return;
      const kind = link.dataset.financePerson as FinancePersonKind;
      const name = link.dataset.personName;
      if (!['family','student','parent','teacher'].includes(kind) || !name) return;
      event.preventDefault(); event.stopPropagation();
      openFinanceProfile(container, link, kind, name);
    });
    const focusCurrent = () => { const title = container.querySelector<HTMLElement>('.pr-panel h2, .pr-panel h3') ?? container.querySelector<HTMLElement>('h1'); if (title) { title.tabIndex = -1; focusQuiet(title); } };
    paint();
    return (next: View, invoice?: string) => {
      if (!allowed()) return;
      if (invoice) this.receivables.selectFamilyInvoice(invoice);
      this.view = next;
      container.closest('.wrap')?.parentElement?.querySelector('.cms-head > .section-trigger')?.remove();
      paint();
      navigate?.(next);
      focusCurrent();
    };
  }
}
