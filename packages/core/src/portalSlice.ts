import './styles.css';
import { portalData } from './portalData';
import { esc, longDate, themeLabel, toggleTheme, applyTheme } from './index';
import logo from './logo.jpg';

type Role = 'teacher' | 'office' | 'parent';
type Client = ReturnType<typeof portalData>;
interface OfficeFinanceView {
  setAccount(account: string): void;
  mount(root: HTMLElement, currentAccount: () => string): void;
}
/** Incremental integration in the real Staff and Parent entry points, local build mode only. */
export function mountPortalSlice(root: HTMLElement, audience: 'staff' | 'parents', finance?: OfficeFinanceView) {
  applyTheme();
  const config = fetch('/portal-runtime.json', {cache:'no-store',redirect:'error'}).then(async r => r.ok ? await r.json() : null).catch(() => null);
  let api: Client | undefined;
  let user: { id: string; role: Role; full_name: string } | undefined;
  let generation = 0;
  const frame = (content: string) => `<main style="max-width:680px;margin:0 auto;padding:16px"><header style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:16px"><img width="140" src="${logo}" alt="Colourstrings Music School"><div class="hd-right"><button type="button" class="hd-icon" aria-label="${themeLabel()}" data-theme>◐</button></div></header>${content}</main>`;
  const show = (content: string) => { root.innerHTML = frame(content); root.querySelector('[data-theme]')?.addEventListener('click', () => { toggleTheme(); root.querySelector('[data-theme]')?.setAttribute('aria-label',themeLabel()); }); };
  const financeAccount = () => user?.role === 'office' && api && (api.environment === 'local' || api.environment === 'staging') ? `${api.environment}:office:${user.id}` : '';
  const signOut = async () => {
    const client = api;
    generation++; user = undefined; api = undefined; finance?.setAccount(''); signInView();
    try { await client?.signOut(); } catch { if (!api) signInView('Could not end the remote session'); }
  };
  const financeView = () => {
    const account = financeAccount();
    if (!account || !finance) return;
    generation++;
    show(`<nav aria-label="Office sections" style="display:flex;gap:8px;margin-bottom:12px"><button class="notebtn sec" type="button" id="portal-register">Register</button><button class="notebtn sec" type="button" id="portal-out">Sign out</button></nav><div id="portal-finance"></div>`);
    root.querySelector<HTMLButtonElement>('#portal-register')!.onclick = () => void lessonsView();
    root.querySelector<HTMLButtonElement>('#portal-out')!.onclick = () => void signOut();
    finance.setAccount(account);
    finance.mount(root.querySelector<HTMLElement>('#portal-finance')!, financeAccount);
    root.querySelector<HTMLElement>('#portal-finance h1')?.focus();
  };
  const signInView = (error = '') => {
    show(`<section class="card" style="padding:18px"><h1>${audience === 'staff' ? 'Staff sign in' : 'Parent sign in'}</h1><form style="display:grid;gap:12px"><label>Email address<input class="field" type="email" name="email" autocomplete="username" required></label><label>Password<input class="field" type="password" name="password" autocomplete="current-password" required></label><button class="bigbtn" type="submit">Sign in</button></form><p role="status">${esc(error)}</p></section>`);
    const form = root.querySelector('form')!;
    form.addEventListener('submit', async e => {
      e.preventDefault(); const seq = ++generation; const button = form.querySelector('button')!; button.disabled = true;
      const fields = new FormData(form);
      try {
        const client = portalData(await config, location.origin);
        try {
          const profile = await client.signIn(String(fields.get('email')), String(fields.get('password')));
          if ((audience === 'parents') !== (profile.role === 'parent')) throw new Error('This account is for the other portal');
          if (seq !== generation) { await client.signOut(); return; }
          api = client; user = profile; form.reset(); await lessonsView();
        } catch (exception) { await client.signOut().catch(() => {}); throw exception; }
      } catch (exception) {
        if (seq === generation) { api = undefined; user = undefined; signInView(exception instanceof Error ? exception.message : 'Sign-in failed'); }
      }
    });
  };
  const lessonsView = async () => {
    if (!api || !user) return;
    const client = api, current = user, seq = generation;
    const lessons = await client.visibleLessons(current.role);
    if (seq !== generation) return;
    show(`<section class="card" style="padding:18px"><h1>Register</h1><p>${esc(current.full_name)}</p><button type="button" class="notebtn" id="portal-out">Sign out</button>${finance && financeAccount() ? ' <button type="button" class="notebtn sec" id="portal-open-finance">Finance</button>' : ''}<ul style="padding-left:20px">${lessons.map(row => `<li style="margin:10px 0">${esc(longDate(row.lesson_date))} · ${'status' in row ? esc(String(row.status)) + (row.shared_note ? ` · ${esc(row.shared_note)}` : '') : `<button type="button" class="notebtn" data-slot="${esc(row.id)}">${esc(row.lesson_type)}</button>`}</li>`).join('')}</ul><div id="mark-panel"></div><p role="status"></p></section>`);
    const status = root.querySelector('[role=status]')!;
    root.querySelector<HTMLButtonElement>('#portal-out')!.onclick = () => void signOut();
    root.querySelector<HTMLButtonElement>('#portal-open-finance')?.addEventListener('click', financeView);
    for (const b of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-slot]'))) b.onclick = async () => {
      const selected = b.dataset.slot!; const panel = root.querySelector('#mark-panel')!; const request = ++generation;
      try {
        const marks = await client.registerMarks(selected);
        if (request !== generation) return;
        panel.innerHTML = marks.map((mark, index) => `<form data-mark="${index}" style="display:grid;gap:10px"><label>Status<select class="field" name="status">${!['present','late','absent'].includes(mark.status ?? '') ? '<option value="" selected disabled>Choose status</option>' : ''}${['present','late','absent'].map(value=>`<option${mark.status===value?' selected':''}>${value}</option>`).join('')}</select></label><label>Note<textarea class="field" name="note">${esc(mark.note ?? '')}</textarea></label><label><input type="checkbox" name="share"${mark.note_shared_with_parent?' checked':''}> Share with parent</label><button class="bigbtn">Save register</button></form>`).join('');
        for (const form of Array.from(panel.querySelectorAll('form'))) form.onsubmit = async event => {
          event.preventDefault(); const button = form.querySelector('button')!; button.disabled = true; const fields = new FormData(form);
          const saved = marks[Number(form.dataset.mark)]; const value = fields.get('status');
          if (value !== 'present' && value !== 'late' && value !== 'absent') { button.disabled = false; status.textContent = 'Choose a status'; return; }
          try { await client.updateMark(saved.slot_id,saved.pupil_id,value,String(fields.get('note')),fields.has('share')); if(request===generation) status.textContent='Register saved'; }
          catch { if(request===generation) status.textContent='Register change not saved'; }
          finally { button.disabled = false; }
        };
      } catch { if(request===generation) status.textContent='Register unavailable'; }
    };
  };
  signInView();
}
