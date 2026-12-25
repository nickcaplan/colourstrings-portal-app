import { esc } from '@cms/core';
import { financePersonLink, type FinancePersonKind } from './financeProfiles';

const compact = typeof window === 'undefined' ? undefined : window.matchMedia('(max-width: 43.6875rem)');
const openOnDesktop = () => compact?.matches ? '' : ' open';
compact?.addEventListener('change', () => {
  for (const disclosure of Array.from(document.querySelectorAll<HTMLDetailsElement>('.pr-list-disclosure'))) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && disclosure.contains(active) && active !== disclosure.querySelector('summary')) continue;
    disclosure.open = !compact.matches;
  }
});

export const labelledMoney = (entries: [label: string, value: string][]) => entries.map(([label, value]) => `<span class="pr-compact-money"><span>${esc(label)}</span> <strong>${esc(value)}</strong></span>`).join('');

/** On mobile the summary only opens details. On desktop the existing card stays visible. */
export function financeListRow(title: string, reference: string, money: [string, string][], content: string, note = '', people: Partial<Record<'title'|'reference',{kind:FinancePersonKind;id:string}>> = {}): string {
  const linkedTitle = people.title ? financePersonLink(people.title.kind,people.title.id,title) : esc(title);
  const linkedReference = people.reference ? financePersonLink(people.reference.kind,people.reference.id,reference) : esc(reference);
  return `<li class="card pr-card pr-compact-row"><details class="pr-list-disclosure"${openOnDesktop()}><summary class="pr-row-trigger"><span class="pr-compact-title"><strong>${linkedTitle}</strong>${reference ? `<span>${linkedReference}</span>` : ''}</span><span class="pr-compact-amounts">${labelledMoney(money)}${note ? `<span class="pr-compact-note">${esc(note)}</span>` : ''}</span></summary><div class="pr-row-detail">${content}</div></details></li>`;
}
