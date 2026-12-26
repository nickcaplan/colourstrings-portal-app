import { esc, icon } from '@cms/core';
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
  financeStaff,
  type FinanceIdentity,
  type Invoice,
} from './financeFixtures';

export type FinancePersonKind = 'family' | 'student' | 'parent' | 'teacher';

export function financePersonLink(kind: FinancePersonKind, id: string | undefined, name: string): string {
  if (!id) return esc(name);
  return `<a class="role-profile-link" href="#finance-profile" data-finance-person="${kind}" data-person-id="${esc(id)}">${esc(name)}</a>`;
}

const pupilRefs = (invoice: Invoice): FinanceIdentity[] => invoice.children.map(child => ({id:child.pupilId,name:child.pupil}));
const familyRef = (row: {familyId:string;family:string}): FinanceIdentity => ({id:row.familyId,name:row.family});
const unique = (refs: FinanceIdentity[]) => [...new Map(refs.map(ref=>[ref.id,ref])).values()];
export function financePeople() {
  const people: Record<FinancePersonKind, FinanceIdentity[]> = {
    family:unique(invoices.map(familyRef)), student:unique(invoices.flatMap(pupilRefs)),
    parent:unique(invoices.flatMap(invoice=>invoice.contacts)), teacher:financeStaff,
  };
  return people;
}
export function financePupilNames(invoice: Invoice): string {
  return pupilRefs(invoice).map(({id,name}) => financePersonLink('student',id,name)).join(' and ');
}

const profileItem = (label: string, value: string) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
const profileLinks = (kind:FinancePersonKind, values:FinanceIdentity[]) => unique(values).map(({id,name}) => financePersonLink(kind,id,name)).join(', ');
type Facts = { title:string; intro?:string; facts:[string,string][]; pupils?:FinanceIdentity[]; layout?:'family' };

export function financeProfileFacts(kind: FinancePersonKind, id: string): Facts | undefined {
  const person = financePeople()[kind].find(item=>item.id===id);
  if (!person) return;
  const {name} = person;
  if (kind === 'family') {
    const related = invoices.filter(invoice => invoice.familyId === id);
    return {
      title: `${name} account`,
      layout: 'family',
      pupils: unique(related.flatMap(pupilRefs)),
      facts: [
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
    const related = invoices.filter(invoice => invoice.children.some(child=>child.pupilId===id));
    const depositRows = deposits.filter(row => row.pupilId === id);
    const extras = extrasItems.filter(row => row.pupilId === id);
    const awards = Object.entries(bursaries).flatMap(([year, rows]) => rows.filter(row => row.pupilId === id).map(row => ({ year, ...row })));
    const families = profileLinks('family', [
      ...related.map(familyRef),
      ...depositRows.map(familyRef),
      ...extras.map(familyRef),
      ...awards.map(familyRef),
    ]);
    return {
      title: name,
      intro: 'Student details visible to Finance.',
      facts: [
        ['Family account', families || 'No family account listed'],
        ['Invoices', related.map(invoice => esc(invoice.id)).join(', ') || 'No invoices listed'],
        ['Deposit balance', amount(depositRows.reduce((sum, row) => sum + depositOutstanding(row), 0))],
        ['Extras', extras.map(row => `${esc(row.item)} (${amount(row.amount)})`).join('; ') || 'No extras listed'],
        ['Bursary awards', awards.map(row => `${esc(row.year)}: ${amount(row.award)}`).join('; ') || 'No awards listed'],
        ['Deposit transactions', depositTransactions.filter(row => row.pupilId === id).map(row => `${esc(row.id)} (${amount(row.amount)})`).join(', ') || 'No transactions listed'],
      ],
    };
  }

  if (kind === 'parent') {
    const accounts = invoices.filter(invoice => invoice.contacts.some(contact => contact.id === id));
    return {
      title: name,
      intro: 'Finance account context for this contact.',
      facts: [
        ['Family accounts', profileLinks('family',accounts.map(familyRef)) || 'No family account listed'],
        ['Invoices', accounts.map(invoice => esc(invoice.id)).join(', ') || 'No invoices listed'],
      ],
      pupils: unique(accounts.flatMap(pupilRefs)),
    };
  }

  return {
    title: name,
    intro: 'Teacher details available from the Finance view.',
    facts: [
      ['Finance view', 'Staff invoices'],
      ['Submission choices', 'Available in the Finance staff-invoice form'],
    ],
  };
}

function financeProfileMarkup(profile: Facts): string {
  const pupils = profile.pupils?.length ? `<section class="finance-profile-pupils" aria-labelledby="finance-profile-pupils"><h3 id="finance-profile-pupils">Pupils</h3><ul role="list">${profile.pupils.map(({id,name})=>`<li>${financePersonLink('student',id,name)}</li>`).join('')}</ul></section>` : '';
  return `<div class="role-profile-content finance-profile"${profile.layout === 'family' ? ' data-finance-family' : ''}>
    <header class="role-profile-heading"><div><p class="role-profile-kicker">Finance profile</p><h2 id="role-profile-title" tabindex="-1">${esc(profile.title)}</h2></div><button type="button" class="notebtn sec finance-profile-back" data-role-profile-back>${icon('arrow')}Back</button></header>
    ${profile.intro ? `<p>${esc(profile.intro)}</p>` : ''}${pupils}
    ${profile.facts.length ? `<dl class="role-profile-facts">${profile.facts.map(([label, value]) => profileItem(label, value)).join('')}</dl>` : ''}</div>`;
}

export function installFinanceSuggestionProfiles(box: HTMLElement): void {
  const decorate = () => {
    for (const option of Array.from(box.querySelectorAll<HTMLButtonElement>('.sg-opt[data-sg]'))) {
      if (option.nextElementSibling?.matches('.sg-profile-link')) continue;
      const invoice = invoices.find(row=>row.id===option.dataset.sgId);
      if (!invoice) continue;
      const link = document.createElement('a');
      link.className = 'role-profile-link sg-profile-link';
      link.href = '#finance-profile';
      link.dataset.financePerson = 'family';
      link.dataset.personId = invoice.familyId;
      link.dataset.financeSuggestion = invoice.id;
      link.textContent = `View ${invoice.family} profile`;
      option.after(link);
    }
  };
  new MutationObserver(decorate).observe(box, { childList: true });
}

export function openFinanceProfile(container: HTMLElement, trigger: HTMLElement, kind: FinancePersonKind, id: string, search?: HTMLDialogElement): void {
  const profile = financeProfileFacts(kind,id);
  if (!profile) return;
  showFinanceProfile(container,trigger,profile,search);
}

export function openFinanceHouseholdProfile(container:HTMLElement, trigger:HTMLElement, household: {name:string; invoiceIds:string[]}):void {
  const invoiceText = household.invoiceIds.map(esc).join(', ');
  showFinanceProfile(container, trigger, {title:`${household.name} account`,intro:'Family context from Finance messages.',facts:invoiceText ? [['Invoice references in messages',invoiceText]] : []});
}

function showFinanceProfile(container:HTMLElement, trigger:HTMLElement, profile:Facts, search?:HTMLDialogElement):void {
  const panel = container.querySelector<HTMLDialogElement>('#role-profile-panel');
  if (!panel) return;
  if (search) trigger.focus({preventScroll:true});
  openRoleProfilePanel(panel, trigger, financeProfileMarkup(profile));
  if (search && panel.open) {
    // Browser Back can dismiss Search itself while a profile is open.
    const events = new AbortController();
    search.addEventListener('close', () => panel.close(), {once:true, signal:events.signal});
    panel.addEventListener('close', () => events.abort(), {once:true});
  }
}

export function closeFinanceProfile(container: HTMLElement): void {
  const panel = container.querySelector<HTMLDialogElement>('#role-profile-panel');
  if (panel) void closeRoleProfilePanel(panel);
}

export const financeProfilePanel = '<dialog id="role-profile-panel" class="role-profile-panel" aria-labelledby="role-profile-title"></dialog>';
