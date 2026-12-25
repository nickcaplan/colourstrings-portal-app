import { esc } from '@cms/core';
import { financePersonLink } from './financeProfiles';
import { amount, bursaries } from './financeFixtures';

const years = Object.keys(bursaries).sort((a, b) => Number(b) - Number(a));

/** Read-only bursary report by year. */
export class BursaryReport {
  private account = '';
  private year = years[0];

  setAccount(account: string): void {
    if (account === this.account) return;
    this.account = account; this.year = years[0];
  }
  mount(target: HTMLElement, account: () => string): void {
    const allowed = () => !!this.account && this.account === account();
    if (!allowed()) return;
    target.innerHTML = `<section aria-labelledby="pr-bur-heading"><h2 id="pr-bur-heading">Bursary report</h2><p>Review only. Awards are approved by trustees outside this report.</p><div class="pr-filters"><label>Year<select class="field" id="pr-bur-year">${years.map(y => `<option value="${y}"${y === this.year ? ' selected' : ''}>${y}</option>`).join('')}</select></label></div><div id="pr-bur-rows"></div></section>`;
    const rows = target.querySelector<HTMLElement>('#pr-bur-rows')!;
    const paint = () => {
      const list = bursaries[this.year] ?? [];
      const total = list.reduce((sum, x) => sum + x.award, 0);
      rows.innerHTML = list.length ? `<p role="status">${list.length} ${list.length === 1 ? 'award' : 'awards'} · ${amount(total)} total</p><ul class="pr-list">${list.map(x => `<li class="card pr-card"><h3>${financePersonLink('student', x.pupilId, x.pupil)}</h3><p>${financePersonLink('family', x.familyId, x.family)}</p><dl><div><dt>Award</dt><dd>${amount(x.award)}</dd></div><div><dt>Note</dt><dd>${esc(x.note)}</dd></div></dl></li>`).join('')}</ul>` : '<p role="status">No awards recorded for this year.</p>';
    };
    target.querySelector<HTMLSelectElement>('#pr-bur-year')!.addEventListener('change', e => { if (allowed()) { this.year = (e.currentTarget as HTMLSelectElement).value; paint(); } });
    paint();
  }
}
