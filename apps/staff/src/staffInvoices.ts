import { stagingDirectEntry } from '@cms/core';
import { tourReadOnly, esc, focusQuiet, icon, sampleInvoicePdf } from '@cms/core';
import { financePersonLink } from './financeProfiles';
import { amount, payPeriods, staffInvoiceSeed, financeStaff, type FinanceIdentity, useFictionalInvoiceTools } from './financeFixtures';

const summary = (entries: [string, string, boolean?][]) => `<dl>${entries.map(([key, val, markup]) => `<div><dt>${esc(key)}</dt><dd>${markup ? val : esc(val)}</dd></div>`).join('')}</dl>`;
const stageQueue = useFictionalInvoiceTools;
const storageKey = 'cms-portal-guest-v1:fictional-staff-invoices';
type StaffInvoice = { id: string; staffId?: string; staff: string; period: string; file: string; state: string; at: string; sample?: boolean; pence?: number };
const sampleName = 'teaching-invoice.pdf';
const statuses = ['Submitted','Under review','Reviewed','Returned for changes'];

function localInvoiceRows(): StaffInvoice[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(x) ? x.filter(r => typeof r.id === 'string' && typeof r.staff === 'string' && payPeriods.some(p => p.label === r.period) && typeof r.at === 'string' && statuses.includes(r.state)).map(r => ({id:r.id,staffId:typeof r.staffId==='string' ? r.staffId : undefined,staff:r.staff,period:r.period,at:r.at,file:sampleName,pence:8500,state:r.state,sample:true})) : [];
  } catch { return []; }
}
function addSampleInvoice(teacher: FinanceIdentity, period: string): StaffInvoice {
  const row = {id:`SI-${crypto.randomUUID().slice(0,8).toUpperCase()}`,staff:teacher.name,staffId:teacher.id,period,file:sampleName,state:'Submitted',at:'12 December 2026',pence:8500,sample:true};
  localStorage.setItem(storageKey, JSON.stringify([row, ...localInvoiceRows()]));
  return row;
}
const pdf = (row:StaffInvoice) => sampleInvoicePdf({id:row.id,issued:row.at,recipient:'Colourstrings Finance',staffPayPeriod:row.period,lines:[{student:row.staff,item:'Instrumental teaching',pence:row.pence ?? 8500}]});
export function teacherInvoiceCard(): string {
  if (!stageQueue) return '';
  return `<section class="card local-staff-invoice" aria-labelledby="teacherInvoiceTitle"><div class="sect-title" id="teacherInvoiceTitle">Staff invoice</div><form id="teacher-sample-invoice" class="local-person-form">
    <p class="ghost" id="teacherInvoiceScope">The sample invoice stays in this browser. Nothing is sent.</p>
    <label for="teacherInvoicePeriod">Pay period</label><select id="teacherInvoicePeriod" class="field" name="period" aria-describedby="teacherInvoicePeriodFull"><option value="" selected disabled>Select</option>${payPeriods.map(p=>`<option value="${esc(p.label)}">${esc(p.short)}</option>`).join('')}</select>
    <p class="teacher-period-full" id="teacherInvoicePeriodFull" hidden></p><button id="teacherInvoiceAction" class="bigbtn cta-r" type="submit" aria-describedby="teacherInvoiceScope" disabled><span>Add sample${icon('invoice')}</span></button><p id="teacherInvoiceStatus" class="ghost" role="status" hidden></p>
  </form></section>`;
}
export function submitTeacherSampleInvoice(teacher: FinanceIdentity, period: string): string {
  if (!stageQueue || tourReadOnly() || !payPeriods.some(p=>p.label === period)) throw new Error('Choose a pay period first.');
  const row = addSampleInvoice(teacher,period);
  return `${row.id} added to the review queue. Not sent.`;
}

/** Browser-only staff-invoice review. User files are not uploaded or stored. */
export class StaffInvoices {
  private account = '';
  private items: StaffInvoice[] = [];
  private next = 90;
  private filter = '';
  setAccount(account: string): void {
    if (account === this.account) return;
    this.account = account;
    this.items = staffInvoiceSeed.map(x => ({ ...x, ...(stageQueue ? {sample:true,pence:8500} : {}) }));
    this.filter = '';
  }
  mount(target: HTMLElement, account: () => string): void {
    const allowed = () => !!this.account && this.account === account();
    if (!allowed()) return;
    if (stageQueue) {
      const saved = localInvoiceRows();
      this.items = [...saved, ...this.items.filter(x=>!saved.some(row=>row.id===x.id) && (!x.sample || staffInvoiceSeed.some(seed=>seed.id===x.id)))];
    }
    target.innerHTML = `<section aria-labelledby="pr-si-heading"><h2 id="pr-si-heading">Staff invoices</h2><p>Review queue only. Marking an invoice reviewed does not approve it for payment.</p><div class="card pr-card"><h3>Submit for a teacher</h3><div class="pr-filters"><label>Teacher<select class="field" id="pr-si-staff">${financeStaff.map(n => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('')}</select><span class="pr-date" id="pr-si-teacher-profile"></span></label><label>Pay period<select class="field" id="pr-si-period" aria-describedby="pr-si-period-full">${payPeriods.map(p => `<option value="${esc(p.label)}">${esc(p.short)}</option>`).join('')}</select><span class="pr-date" id="pr-si-period-full"></span></label>${stageQueue ? '' : '<label>Invoice file (Word or PDF)<input class="field" id="pr-si-file" type="file" accept=".pdf,.doc,.docx"></label>'}</div><div class="pr-actions"><button class="bigbtn" type="button" id="pr-si-submit">${stageQueue?'Add invoice to review queue':'Add to review queue'}</button></div><p class="pr-date" id="pr-si-note" role="status"></p></div>${stageQueue ? `<label class="pr-si-filter">Show pay period<select class="field" id="pr-si-filter"><option value="">All periods</option>${payPeriods.map(p=>`<option value="${esc(p.label)}"${p.label===this.filter?' selected':''}>${esc(p.short)}</option>`).join('')}</select></label>` : ''}<div id="pr-si-queue"></div></section>`;
    const queue = target.querySelector<HTMLElement>('#pr-si-queue')!;
    const note = target.querySelector<HTMLElement>('#pr-si-note')!;
    const paint = () => {
      const shown = this.items.filter(x=>!this.filter || x.period===this.filter);
      queue.innerHTML = `<h3 class="pr-sub" tabindex="-1">Review queue</h3><p role="status">${shown.length} in the queue</p><ul class="pr-list">${shown.map(x => `<li class="card pr-card"><h3>${esc(x.id)}</h3><span class="chip NA">${esc(x.state)}</span>${summary([['Teacher', financePersonLink('teacher', financeStaff.find(teacher=>teacher.id===x.staffId)?.id, x.staff), true],['Pay period',x.period],['File',x.file],['Submitted',x.at],...(x.pence!==undefined ? [['Amount',amount(x.pence)] as [string,string]] : [])])}<div class="pr-actions">${x.sample?`<a class="notebtn sec"${stagingDirectEntry() ? ' data-finance-pdf' : ''} download="${esc(x.id)}.pdf" href="${pdf(x)}">${stagingDirectEntry() ? 'Preview invoice PDF' : 'Open invoice PDF'} ${esc(x.id)}</a>`:''}${x.state==='Submitted'||x.state==='Under review'?`<button class="notebtn sec" type="button" data-si-review="${esc(x.id)}">${x.state==='Submitted'?'Start review':'Mark reviewed'}</button><button class="notebtn sec warn" type="button" data-si-return="${esc(x.id)}">${stageQueue?'Mark for changes':'Return to teacher'}</button>`:''}</div></li>`).join('')}</ul>`;
      for (const button of Array.from(queue.querySelectorAll<HTMLButtonElement>('[data-si-review], [data-si-return]'))) button.onclick = () => {
        if (tourReadOnly() || !allowed()) return;
        const item = this.items.find(x=>x.id===(button.dataset.siReview??button.dataset.siReturn));
        if (!item) return;
        const state = button.dataset.siReturn ? stageQueue?'Returned for changes':'Returned to teacher' : item.state==='Submitted'?'Under review':'Reviewed';
        if (stageQueue) try { localStorage.setItem(storageKey,JSON.stringify([{...item,state}, ...localInvoiceRows().filter(r=>r.id!==item.id)])); }
        catch { note.textContent='This browser could not save the review.'; return; }
        item.state = state; paint(); focusQuiet(queue.querySelector<HTMLElement>('h3'));
      };
    };
    const teacherSelect = target.querySelector<HTMLSelectElement>('#pr-si-staff')!;
    const teacherProfile = target.querySelector<HTMLElement>('#pr-si-teacher-profile')!;
    const paintTeacherProfile = () => {
      const teacher = financeStaff.find(item=>item.id===teacherSelect.value);
      teacherProfile.innerHTML = teacher ? financePersonLink('teacher', teacher.id, teacher.name) : '';
    };
    teacherSelect.addEventListener('change', paintTeacherProfile);
    paintTeacherProfile();
    const periodSel = target.querySelector<HTMLSelectElement>('#pr-si-period')!;
    const periodFull = target.querySelector<HTMLElement>('#pr-si-period-full')!;
    const paintPeriod = () => { const period = payPeriods.find(p=>p.label===periodSel.value); periodFull.textContent=period?`${period.label}: ${period.start} to ${period.end}`:''; };
    periodSel.addEventListener('change',paintPeriod); paintPeriod();
    target.querySelector<HTMLSelectElement>('#pr-si-filter')?.addEventListener('change',e=>{this.filter=(e.currentTarget as HTMLSelectElement).value; paint();});
    target.querySelector<HTMLButtonElement>('#pr-si-submit')!.onclick = () => {
      if (tourReadOnly() || !allowed()) return;
      const file = target.querySelector<HTMLInputElement>('#pr-si-file');
      const name = file?.files?.[0]?.name ?? '';
      if (!stageQueue && !name) { note.textContent='Choose the invoice file first.'; return; }
      const teacher = financeStaff.find(item=>item.id===teacherSelect.value);
      if (!teacher) return;
      const period = periodSel.value;
      try {
        const item: StaffInvoice = stageQueue ? addSampleInvoice(teacher,period) : { id:`SI-${this.next++}`, staffId:teacher.id, staff:teacher.name, period, file:name, state:'Submitted', at:'11 December 2026' };
        this.items = [item,...this.items];
        note.textContent=`${item.id} added for ${teacher.name}. Nothing was sent.`;
      } catch { note.textContent='This browser could not save the invoice.'; return; }
      if(file) file.value=''; paint(); focusQuiet(queue.querySelector<HTMLElement>('h3'));
    };
    paint();
  }
}
