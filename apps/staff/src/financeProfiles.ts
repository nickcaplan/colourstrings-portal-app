import { esc } from '@cms/core';
import { closeRoleProfilePanel, openRoleProfilePanel } from './roleProfileNavigation';
import './roleProfiles.css';
import {
  amount,
  bursaries,
  depositOutstanding,
  deposits,
  depositTransactions,
  extrasItems,
  invoices,
  owed,
  paid,
  staffNames,
  type Invoice,
} from './financeFixtures';

export type FinancePersonKind = 'family' | 'student' | 'parent' | 'teacher';

export function financePersonLink(kind: FinancePersonKind, name: string): string {
  return `<a class="role-profile-link" href="#finance-profile" data-finance-person="${kind}" data-person-name="${esc(name)}">${esc(name)}</a>`;
}

export function financePupilNames(names: string): string {
  return names.split(' and ').map(name => financePersonLink('student', name)).join(' and ');
}

const profileItem = (label: string, value: string) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
const listNames = (values: string[]) => [...new Set(values)].join(', ');
const pupilNamesIn = (invoice: Invoice) => invoice.pupils.split(' and ');

function financeProfileFacts(kind: FinancePersonKind, name: string): { title: string; intro: string; facts: [string, string][] } {
  if (kind === 'family') {
    const related = invoices.filter(invoice => invoice.family === name);
    const kids = listNames(related.flatMap(pupilNamesIn));
    return {
      title: `${name} account`,
      intro: 'Family account details from Finance.',
      facts: [
        ['Pupils', kids ? financePupilNames(kids) : 'No pupils listed'],
        ['Invoices', related.map(invoice => esc(invoice.id)).join(', ') || 'No invoices listed'],
        ['Total invoiced', amount(related.reduce((sum, invoice) => sum + invoice.total, 0))],
        ['Paid to date', amount(related.reduce((sum, invoice) => sum + paid(invoice), 0))],
        ['Outstanding', amount(related.reduce((sum, invoice) => sum + Math.max(0, owed(invoice)), 0))],
        ['Credit balance', amount(related.reduce((sum, invoice) => sum + Math.max(0, -owed(invoice)), 0))],
        ['Due now', amount(related.reduce((sum, invoice) => sum + invoice.dueNow, 0))],
      ],
    };
  }

  if (kind === 'student') {
    const related = invoices.filter(invoice => pupilNamesIn(invoice).includes(name));
    const depositRows = deposits.filter(row => row.pupil === name);
    const extras = extrasItems.filter(row => row.pupil === name);
    const awards = Object.entries(bursaries).flatMap(([year, rows]) => rows.filter(row => row.pupil === name).map(row => ({ year, ...row })));
    const families = listNames([
      ...related.map(invoice => invoice.family),
      ...depositRows.map(row => row.family),
      ...extras.map(row => row.family),
      ...awards.map(row => row.family),
    ]);
    return {
      title: name,
      intro: 'Student details visible to Finance.',
      facts: [
        ['Family account', families ? families.split(', ').map(family => financePersonLink('family', family)).join(', ') : 'No family account listed'],
        ['Invoices', related.map(invoice => esc(invoice.id)).join(', ') || 'No invoices listed'],
        ['Deposit balance', amount(depositRows.reduce((sum, row) => sum + depositOutstanding(row), 0))],
        ['Extras', extras.map(row => `${esc(row.item)} (${amount(row.amount)})`).join('; ') || 'No extras listed'],
        ['Bursary awards', awards.map(row => `${esc(row.year)}: ${amount(row.award)}`).join('; ') || 'No awards listed'],
        ['Deposit transactions', depositTransactions.filter(row => row.pupil === name).map(row => `${esc(row.id)} (${amount(row.amount)})`).join(', ') || 'No transactions listed'],
      ],
    };
  }

  if (kind === 'parent') {
    const accounts = invoices.filter(invoice => invoice.contacts.some(contact => contact.name === name));
    return {
      title: name,
      intro: 'Finance account context for this contact.',
      facts: [
        ['Family accounts', listNames(accounts.map(invoice => invoice.family)).split(', ').filter(Boolean).map(family => financePersonLink('family', family)).join(', ') || 'No family account listed'],
        ['Invoices', accounts.map(invoice => esc(invoice.id)).join(', ') || 'No invoices listed'],
        ['Pupils', listNames(accounts.flatMap(pupilNamesIn)) ? financePupilNames(listNames(accounts.flatMap(pupilNamesIn))) : 'No pupils listed'],
      ],
    };
  }

  return {
    title: name,
    intro: 'Teacher details available from the Finance view.',
    facts: [
      ['Finance view', 'Staff invoices'],
      ['Submission choices', staffNames.some(teacher => teacher === name) ? 'Available in the Finance staff-invoice form' : 'No longer listed in the Finance staff-invoice form'],
    ],
  };
}

export function financeProfileMarkup(kind: FinancePersonKind, name: string): string {
  const profile = financeProfileFacts(kind, name);
  return `<div class="role-profile-content"><header class="role-profile-heading"><div><p class="role-profile-kicker">Finance profile</p><h2 id="role-profile-title" tabindex="-1">${esc(profile.title)}</h2></div><button type="button" class="notebtn sec" data-role-profile-back>Back</button></header><p>${esc(profile.intro)}</p><dl class="role-profile-facts">${profile.facts.map(([label, value]) => profileItem(label, value)).join('')}</dl></div>`;
}

export function installFinanceSuggestionProfiles(box: HTMLElement): void {
  const decorate = () => {
    for (const option of Array.from(box.querySelectorAll<HTMLButtonElement>('.sg-opt[data-sg]'))) {
      if (option.nextElementSibling?.matches('.sg-profile-link')) continue;
      const name = option.querySelector<HTMLElement>('.sg-label')?.textContent?.trim();
      if (!name) continue;
      const link = document.createElement('a');
      link.className = 'role-profile-link sg-profile-link';
      link.href = '#finance-profile';
      link.dataset.financePerson = 'family';
      link.dataset.personName = name;
      link.textContent = `View ${name} profile`;
      option.after(link);
    }
  };
  new MutationObserver(decorate).observe(box, { childList: true });
}

export function openFinanceProfile(container: HTMLElement, trigger: HTMLElement, kind: FinancePersonKind, name: string): void {
  const panel = container.querySelector<HTMLDialogElement>('#role-profile-panel');
  if (!panel) return;
  panel.innerHTML = financeProfileMarkup(kind, name);
  if (panel.open) { panel.querySelector<HTMLElement>('#role-profile-title')?.focus(); return; }
  const back = panel.querySelector<HTMLElement>('[data-role-profile-back]');
  openRoleProfilePanel(panel, trigger, back);
}

export function closeFinanceProfile(container: HTMLElement): void {
  const panel = container.querySelector<HTMLDialogElement>('#role-profile-panel');
  if (panel) void closeRoleProfilePanel(panel);
}

export const financeProfilePanel = '<dialog id="role-profile-panel" class="role-profile-panel" aria-labelledby="role-profile-title"></dialog>';
