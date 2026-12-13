import { installSuggest, type SuggestItem } from "./suggest";

export interface HeaderSearchItem extends SuggestItem { open: () => void }

/** The panel is scoped to the current signed-in header and discarded on app navigation. */
export function toggleHeaderSearch(trigger: HTMLElement, load: () => HeaderSearchItem[] | Promise<HeaderSearchItem[]>): void {
  const header = trigger.closest('.cms-head');
  if (!header) return;
  const existing = header.nextElementSibling;
  if (existing?.id === 'portal-search') {
    existing.remove();
    trigger.setAttribute('aria-expanded', 'false');
    return;
  }
  const panel = document.createElement('section');
  panel.id = 'portal-search';
  panel.className = 'portal-search';
  panel.setAttribute('role', 'search');
  panel.setAttribute('aria-label', 'Portal');
  panel.innerHTML = `<label for="portal-query" class="addlbl">Search the Portal</label><div class="portal-search-row"><input class="field" id="portal-query" type="search" autocomplete="off" maxlength="80"><button class="notebtn sec" type="button" data-act="searchclose">Close</button></div><div class="sg-box" id="portal-options" hidden></div><p class="portal-search-status" role="status" hidden></p>`;
  header.after(panel);
  trigger.setAttribute('aria-expanded', 'true');
  const input = panel.querySelector<HTMLInputElement>('input')!;
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  const close = () => { panel.remove(); trigger.setAttribute('aria-expanded', 'false'); trigger.focus(); };
  panel.querySelector('button')!.addEventListener('click', close);
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  let items: HeaderSearchItem[] = [];
  let settled = false;
  const paint = installSuggest(input, panel.querySelector<HTMLElement>('.sg-box')!, () => items, item => {
    const choice = items.find(x => x.id === item.id);
    if (!panel.isConnected || !choice) return;
    close(); choice.open();
  }, { onEscape: close, onMatch(count) { status.hidden = !settled || !input.value.trim() || count > 0; status.textContent = status.hidden ? '' : 'No results'; } });
  input.focus();
  void Promise.resolve().then(load).then(results => {
    if (!panel.isConnected) return;
    items = results; settled = true; paint();
  }, () => { if (panel.isConnected) { status.hidden = false; status.textContent = 'Search is unavailable'; } });
}
